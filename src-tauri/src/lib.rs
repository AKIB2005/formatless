use serde::Serialize;
use std::{fs, path::{Path, PathBuf}, sync::Mutex};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;
use uuid::Uuid;

mod conversion;
use conversion::{Route, ROUTES, OFFLINE_ERROR};

#[derive(Serialize)]
struct EngineStatus {
    detected: bool,
    available: bool,
    reason: &'static str,
    routes: &'static [Route],
}

#[tauri::command]
fn detect_engine() -> EngineStatus {
    let detected = conversion::detected();
    EngineStatus { detected, available: false, routes: ROUTES,
        reason: if detected { OFFLINE_ERROR } else { "LibreOffice not detected; offline execution is also unavailable in this build." } }
}

struct Selection {
    token: String,
    route: &'static Route,
    input: PathBuf,
    output: Option<PathBuf>,
}

type Session = Mutex<Option<Selection>>;

#[derive(Serialize)]
struct Input { token: String, name: String, size: u64 }

#[derive(Serialize)]
struct Output { name: String }

fn name(path: &Path) -> Result<String, String> {
    path.file_name().map(|s| s.to_string_lossy().into_owned()).ok_or_else(|| "Invalid filename.".into())
}

fn selected<'a>(slot: &'a mut Option<Selection>, token: &str) -> Result<&'a mut Selection, String> {
    slot.as_mut().filter(|s| s.token == token).ok_or_else(|| "Selection expired.".into())
}

#[tauri::command]
async fn select_input(app: AppHandle, state: State<'_, Session>, route: String) -> Result<Option<Input>, String> {
    let route = ROUTES.iter().find(|r| r.id == route).ok_or("Unknown route.")?;
    let file = tauri::async_runtime::spawn_blocking(move || app.dialog().file()
        .add_filter("Office document", route.inputs).blocking_pick_file()).await.map_err(|_| "Dialog failed.")?;
    let Some(file) = file else { return Ok(None) };
    let input = file.into_path().map_err(|_| "Choose a filesystem document.")?;
    if !conversion::matches(&input, route.inputs) { return Err("Unsupported input extension.".into()); }
    let metadata = fs::symlink_metadata(&input).map_err(|_| "Cannot inspect document.")?;
    if !metadata.is_file() || !(1..=100 * 1024 * 1024).contains(&metadata.len()) {
        return Err("Choose a nonempty regular file up to 100 MiB.".into());
    }
    let token = Uuid::new_v4().to_string();
    let result = Input { token: token.clone(), name: name(&input)?, size: metadata.len() };
    *state.lock().map_err(|_| "Session unavailable.")? = Some(Selection { token, route, input, output: None });
    Ok(Some(result))
}

#[tauri::command]
async fn select_output(app: AppHandle, state: State<'_, Session>, token: String) -> Result<Option<Output>, String> {
    let (extension, suggested) = {
        let mut slot = state.lock().map_err(|_| "Session unavailable.")?;
        let selection = selected(&mut slot, &token)?;
        selection.output = None;
        (selection.route.output, name(&selection.input.with_extension(selection.route.output))?)
    };
    let file = tauri::async_runtime::spawn_blocking(move || app.dialog().file()
        .add_filter("Converted document", &[extension]).set_file_name(suggested).blocking_save_file())
        .await.map_err(|_| "Dialog failed.")?;
    let Some(file) = file else { return Ok(None) };
    let path = file.into_path().map_err(|_| "Choose a filesystem destination.")?;
    if !conversion::matches(&path, &[extension]) || path.try_exists().unwrap_or(true) {
        return Err("Choose a new filename with the requested extension.".into());
    }
    let result = Output { name: name(&path)? };
    let mut slot = state.lock().map_err(|_| "Session unavailable.")?;
    selected(&mut slot, &token)?.output = Some(path);
    Ok(Some(result))
}

#[tauri::command]
fn cancel_conversion(state: State<'_, Session>, token: String) -> Result<(), String> {
    let mut slot = state.lock().map_err(|_| "Session unavailable.")?;
    if slot.as_ref().is_some_and(|s| s.token == token) { slot.take(); }
    Ok(())
}

#[tauri::command]
fn convert_office(state: State<'_, Session>, token: String) -> Result<Output, String> {
    let mut slot = state.lock().map_err(|_| "Session unavailable.")?;
    if selected(&mut slot, &token)?.output.is_none() { return Err("Choose a destination first.".into()); }
    slot.take();
    Err(OFFLINE_ERROR.into())
}

pub fn run() {
    tauri::Builder::default().manage(Session::default()).plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![detect_engine, select_input, select_output, convert_office, cancel_conversion])
        .run(tauri::generate_context!()).expect("error while running formatless");
}
