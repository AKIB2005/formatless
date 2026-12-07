use serde::Serialize;
use std::path::Path;

#[derive(Serialize)]
pub struct Route {
    pub id: &'static str,
    pub inputs: &'static [&'static str],
    pub output: &'static str,
}

pub const ROUTES: &[Route] = &[
    Route { id: "office-pdf", inputs: &["doc", "docx", "odt", "rtf", "xls", "xlsx", "ods", "ppt", "pptx", "odp"], output: "pdf" },
    Route { id: "doc-docx", inputs: &["doc"], output: "docx" },
];

pub fn matches(path: &Path, extensions: &[&str]) -> bool {
    path.extension().and_then(|ext| ext.to_str())
        .is_some_and(|ext| extensions.iter().any(|allowed| ext.eq_ignore_ascii_case(allowed)))
}

pub fn detected() -> bool {
    cfg!(windows) && [
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    ].iter().any(|path| Path::new(path).is_file())
}

pub const OFFLINE_ERROR: &str = "This build cannot enforce offline isolation for LibreOffice. Conversion is disabled.";

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn route_filters_are_not_interchangeable() {
        assert!(matches(Path::new("a.DOC"), ROUTES[1].inputs));
        assert!(!matches(Path::new("a.docx"), ROUTES[1].inputs));
        assert!(!matches(Path::new("a.doc.exe"), ROUTES[0].inputs));
    }
}
