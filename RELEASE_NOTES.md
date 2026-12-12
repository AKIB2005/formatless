# Formatless 0.1.0 — release candidate, not approved

Formatless processes supported PDFs, text, HTML and images locally. The web build is a static Vite application; it has no document upload service. Office conversion is unavailable, and LibreOffice is not required for browser tools.

OCR, password protection, flattened sanitization and redaction are experimental. OCR is English-only and produces approximate text. Flattening removes selectable text and interactive PDF structures. Inspect output before use; no independent security audit has been performed. Password removal creates an unencrypted copy. See the README and privacy model for limitations.

Web deployment settings and commands are in the README. Website reopening without a network connection is not supported as a guarantee. The project is MIT-licensed; third-party licenses and notices continue to apply. Web release requires security and target-host checks; it does not depend on the Windows installer. The Windows release executable compiled and passed a hidden process launch check, but installer packaging timed out while downloading NSIS; no installer was produced. Desktop UI and offline tool operation remain unverified. Desktop release additionally requires successful packaging and verification. Windows builds require WebView2; unsigned installers can trigger Windows reputation or signature warnings.
