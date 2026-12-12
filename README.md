<div align="center">
  <img src="public/favicon.svg" width="80" alt="Formatless folded-ribbon logo">
  <h1>formatless.</h1>
  <p><strong>Your files. Your device. Your control.</strong></p>
  <p>Convert documents, work with PDFs, and keep processing on your device.</p>
  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ddf875?labelColor=101214" alt="License: MIT"></a>
    <img src="https://img.shields.io/badge/processing-on%20device-ddf875?labelColor=101214" alt="Processing: on device">
    <img src="https://img.shields.io/badge/status-pre--release-ddf875?labelColor=101214" alt="Status: pre-release">
  </p>
  <p><a href="#conversion-support">Conversions</a> · <a href="#privacy-by-design">Privacy</a> · <a href="#get-started">Get started</a> · <a href="docs/ROADMAP.md">Roadmap</a></p>
</div>

![Formatless conversion workspace in dark mode](docs/formatless-workspace.png)

## A local workspace for everyday documents

Formatless is a pre-release document workspace for the browser and Windows desktop. Convert supported files, arrange PDF pages, and process batches without sending your documents to a conversion service.

- **Convert** PDFs, images, plain text, and HTML using local browser workers.
- **Edit PDFs** by merging, splitting, reordering, rotating, cropping, and adding watermarks or page numbers.
- **Run batches** with a sequential queue, cancellation, retry, and ZIP export.
- **Explore experimental tools** for English OCR, PDF passwords, flattened redaction, and sanitization.

## Conversion support

| Input | Output | Availability | What to expect |
| --- | --- | --- | --- |
| PDF with selectable text | TXT, DOCX | Available | DOCX is a best-effort text reconstruction; layout, tables, images, and styles are not preserved. |
| PDF | PNG, JPG | Available | One page produces an image; multiple pages produce a ZIP. |
| PNG, JPG, JPEG, WebP | PDF | Available | One image per page; multiple images can be ordered before conversion. |
| TXT, HTML, HTM | PDF | Available | HTML becomes plain text; scripts, styles, and linked resources are not rendered. Some Unicode lines are rasterized and cannot be selected. |
| DOC, DOCX, ODT, RTF, XLS, XLSX, ODS, PPT, PPTX, ODP | PDF | Unavailable | Office conversion is disabled until native isolation is verified. |
| DOC | DOCX | Unavailable | The same native security restriction applies. |

**Available** means implemented and non-experimental in the current pre-release; no feature is yet designated as a stable release. **Experimental** tools are listed below; **unavailable** routes cannot be used. The [roadmap](docs/ROADMAP.md) tracks planned Office conversion research, improved Unicode support, and further validation.

### Experimental tools

OCR recognizes English in images and scanned PDFs, producing text or a searchable, image-only PDF. Recognition and text placement are approximate. Password protection and removal use local QPDF processing; unlocking creates an unencrypted copy.

Redaction and flattened sanitization make new image-only PDFs. They remove selectable text and interactive features from every page. Redaction covers only the regions you mark; sanitization does not hide visible content. Inspect the output before sharing. These tools require broader security and interoperability review and have not received an independent security audit.

## Privacy by design

Selected files are processed in local workers. Formatless has no remote conversion service, account system, or analytics. Downloads, browser extensions, the operating system, password managers, and synced folders remain outside the application's control.

```mermaid
flowchart LR
    A["Choose files"] --> B["Browser or desktop workspace"]
    B --> C["Local processing workers"]
    C --> D["Save a new result"]
```

**Browser.** The website and the tool assets you use must be loaded first. Processing then happens on your device; LibreOffice is not required. There is no service worker or guarantee that the site can be reopened offline.

**Desktop.** The Windows app uses Tauri and its webview for the same local worker-based tools. Office conversion remains disabled even if LibreOffice is installed. The desktop installer and offline desktop behavior have not yet been verified.

Read the [privacy model](docs/PRIVACY.md) and [architecture](docs/ARCHITECTURE.md) for limits and implementation details.

## Get started

### Browser development

With Node.js 22 or newer and npm installed:

```bash
npm ci
npm run dev
```

Open the local address printed by Vite. To build and preview the production site:

```bash
npm run build
npm run preview
```

The build is written to `dist/`. Dependencies must be installed before building; selected documents are processed locally.

### Windows desktop development

Install Rust with the MSVC toolchain, Visual Studio Build Tools with the **Desktop development with C++** workload, a Windows SDK, and WebView2. Then run:

```bash
npm run tauri:dev
```

`npm run tauri:build` builds the desktop release. NSIS packaging previously timed out while downloading its tooling; no verified installer is available. A previously built release executable can be packaged without recompiling Rust using `npm exec tauri bundle -- --bundles nsis`, provided it matches the current source and configuration. Unsigned installers can trigger Windows reputation or signature warnings.

### Deploy the static site to Vercel

Set the project root to the repository root (the directory containing `package.json`), select the **Vite** framework preset, and use:

| Setting | Value |
| --- | --- |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist` |

The included [Vercel configuration](vercel.json) supplies security headers. No environment variables, server functions, or Office engine are required. Verify the deployed headers and WASM delivery before release. No public website or installer link is published here until its destination is verified.

## Built with

React and TypeScript power the interface; Vite builds the web app. PDFium renders and extracts PDF content, pdf-lib creates and edits PDFs, and fflate handles ZIPs. Experimental OCR uses Tesseract.js; experimental PDF password tools use QPDF WASM. The desktop shell uses Tauri and Rust.

## Contributing

Issues and pull requests are welcome. Keep changes focused, describe the behavior and limitations, and use **synthetic documents only** for fixtures and bug reports.

```bash
npm ci
npm test
```

The browser-worker tests require a compatible local browser. See the [roadmap](docs/ROADMAP.md), [architecture](docs/ARCHITECTURE.md), and [release notes](RELEASE_NOTES.md) before proposing changes.

## License

Formatless is released under the [MIT License](LICENSE), copyright © 2026 Akib (AKIB2005). Third-party components retain their own licenses; see the [engine notices](THIRD_PARTY_ENGINE_NOTICES.txt). The production build also includes `THIRD_PARTY_NOTICES.txt`.
