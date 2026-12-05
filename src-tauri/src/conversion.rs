use std::{fs, path::{Path, PathBuf}, process::{Command, Stdio}, thread, time::{Duration, SystemTime, UNIX_EPOCH}};

const MAX_BYTES: u64 = 100 * 1024 * 1024;

pub fn find_libreoffice() -> Option<PathBuf> {
    let candidates = [
        PathBuf::from(r"C:\Program Files\LibreOffice\program\soffice.exe"),
        PathBuf::from(r"C:\Program Files (x86)\LibreOffice\program\soffice.exe"),
    ];
    candidates.into_iter().find(|p| p.is_file())
}

pub fn convert_docx_to_pdf(input: PathBuf, output: PathBuf) -> Result<String, String> {
    validate_input(&input)?;
    if output.extension().and_then(|e| e.to_str()).map(|e| e.eq_ignore_ascii_case("pdf")) != Some(true) { return Err("Output must be a PDF path.".into()); }
    if output == input { return Err("Choose a different output path so the original stays untouched.".into()); }
    let executable = find_libreoffice().ok_or_else(|| "LibreOffice was not found. Install LibreOffice, then restart Formatless.".to_string())?;
    let job = std::env::temp_dir().join(format!("formatless-job-{}", SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_nanos()));
    let profile = job.join("profile");
    let render = job.join("render");
    fs::create_dir_all(&profile).map_err(|e| e.to_string())?;
    fs::create_dir_all(&render).map_err(|e| e.to_string())?;
    let result = run_conversion(&executable, &input, &profile, &render).and_then(|_| {
        let generated = render.join(input.file_stem().ok_or("Input has no filename")?).with_extension("pdf");
        verify_pdf(&generated)?;
        if let Some(parent) = output.parent() { fs::create_dir_all(parent).map_err(|e| e.to_string())?; }
        fs::copy(&generated, &output).map_err(|e| e.to_string())?;
        verify_pdf(&output)?;
        Ok(output.to_string_lossy().to_string())
    });
    let _ = fs::remove_dir_all(&job);
    result
}

fn validate_input(path: &Path) -> Result<(), String> {
    if !path.is_file() { return Err("The selected input file does not exist.".into()); }
    let metadata = fs::metadata(path).map_err(|e| e.to_string())?;
    if metadata.len() == 0 || metadata.len() > MAX_BYTES { return Err("The input file is empty or exceeds the 100 MB safety limit.".into()); }
    let valid = ["docx", "doc", "odt", "rtf"];
    if !valid.iter().any(|ext| path.extension().and_then(|e| e.to_str()).map(|actual| actual.eq_ignore_ascii_case(ext)).unwrap_or(false)) { return Err("Unsupported document format.".into()); }
    Ok(())
}

fn run_conversion(executable: &Path, input: &Path, profile: &Path, render: &Path) -> Result<(), String> {
    let profile_url = format!("file:///{}", profile.to_string_lossy().replace('\\', "/"));
    let mut child = Command::new(executable)
        .args(["--headless", "--nologo", "--nodefault", "--nofirststartwizard", "--norestore", "--nolockcheck", "--convert-to", "pdf", "--outdir"])
        .arg(render)
        .arg(format!("--env:UserInstallation={profile_url}"))
        .arg(input)
        .env("SAL_USE_VCLPLUGIN", "svp")
        .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|e| format!("Could not start LibreOffice: {e}"))?;
    let deadline = std::time::Instant::now() + Duration::from_secs(120);
    loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? { if status.success() { return Ok(()); } return Err("LibreOffice could not convert this document.".into()); }
        if std::time::Instant::now() > deadline { let _ = child.kill(); return Err("Conversion timed out after 120 seconds.".into()); }
        thread::sleep(Duration::from_millis(120));
    }
}

fn verify_pdf(path: &Path) -> Result<(), String> {
    let bytes = fs::read(path).map_err(|_| "LibreOffice did not produce a PDF output.".to_string())?;
    if bytes.len() < 5 || &bytes[..5] != b"%PDF-" { return Err("The generated file is not a valid PDF.".into()); }
    Ok(())
}
