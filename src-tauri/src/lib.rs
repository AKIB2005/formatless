#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;
use std::{path::PathBuf, process::Command};

mod conversion;

#[derive(Serialize)]
struct EngineStatus { available: bool, executable: Option<String> }

#[tauri::command]
fn detect_engine() -> EngineStatus {
    match conversion::find_libreoffice() { Some(path) => EngineStatus { available: true, executable: Some(path.to_string_lossy().to_string()) }, None => EngineStatus { available: false, executable: None } }
}

#[tauri::command]
fn convert_docx_to_pdf(input: String, output: String) -> Result<String, String> { conversion::convert_docx_to_pdf(PathBuf::from(input), PathBuf::from(output)) }

#[tauri::command]
fn open_output(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    { Command::new("explorer").arg("/select,").arg(path).spawn().map_err(|e| e.to_string())?; }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() { tauri::Builder::default().plugin(tauri_plugin_dialog::init()).invoke_handler(tauri::generate_handler![detect_engine, convert_docx_to_pdf, open_output]).run(tauri::generate_context!()).expect("error while running formatless"); }
