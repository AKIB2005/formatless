# formatless.

**Beyond file formats.** A privacy-first Windows desktop document conversion app. Files stay on the device.

## Phase 1

The current foundation includes:

- React + TypeScript + Vite interface with a dark graphite and warm light theme.
- Tauri 2 + Rust native boundary for local engine detection and DOCX/DOC/ODT/RTF → PDF conversion.
- Custom SVG icon system, drag-and-drop workspace, conversion state animation and reduced-motion support.
- Privacy documentation, restricted Tauri capabilities and per-job temporary workspace design.

The frontend preview is honest when LibreOffice is unavailable; it never silently falls back to an online service.

## Run the frontend

```powershell
npm install
npm run dev
```

## Run the Windows desktop app

Install Node.js, Rust/Cargo with the MSVC toolchain, Microsoft WebView2 and LibreOffice. Then:

```powershell
npm install
npm run tauri:dev
```

LibreOffice should be installed at one of the standard Windows paths detected by `src-tauri/src/conversion.rs`. The app preserves the original and writes only to an explicit output path.

## Verification

```powershell
npm run build
npm test
npm run tauri:build
```

See [DESIGN.md](./DESIGN.md), [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md), [docs/PRIVACY.md](./docs/PRIVACY.md), and [docs/ROADMAP.md](./docs/ROADMAP.md) for the implementation boundaries and remaining prerequisites.
