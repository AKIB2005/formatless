# formatless.

<img src="public/favicon.svg" alt="Formatless folded-ribbon logo" width="80" />

**Beyond file formats.** A local conversion studio for Windows. The browser workspace can also perform the worker-based conversions below without Tauri or LibreOffice.

| Input | Output | Engine and fidelity |
| --- | --- | --- |
| PDF with selectable text | TXT, DOCX | Bundled PDFium extracts text. DOCX reconstructs paragraphs and page breaks, not columns, tables, images, styles or reading order. No OCR. |
| PDF | PNG, JPG | Local PDFium rasterization. One page produces an image; multiple pages produce a ZIP of numbered images. |
| JPG, PNG, WebP, ordered image selection | PDF | Local PDF generation, one image per page. Raster content stays raster. |
| TXT, HTML | PDF | Local typesetting. HTML is converted as text; external resources, scripts, CSS and linked images are not rendered. Lines containing characters outside the built-in font are rasterized and are not selectable. |
| DOCX, DOC, XLSX, XLS, PPTX, PPT, ODT, ODS, ODP | PDF | Desktop LibreOffice route, subject to native availability and security checks. Fonts, page breaks, print areas and spreadsheet pagination can differ from Microsoft Office. |
| DOC | DOCX | Desktop LibreOffice migration, subject to the same checks. Legacy Office documents are not safe to process merely because their extension matches. |

Availability in the running application takes precedence over this route matrix. The browser does not emulate Office conversion or invoke an online fallback. See the [privacy model](docs/PRIVACY.md) for the native boundary and limitations.

## PDF Studio

Open up to 16 PDFs (64 MiB and 250 pages total) to merge and arrange their pages. Select multiple pages, drag them or use move buttons, rotate, delete or extract; undo and redo restore page arrangements. Split the current arrangement into individual pages or comma-separated ranges. Cropping uses a visible page box and can be selected by pointer or numeric percentages. It is available on uncropped, unrotated pages; it does **not** remove hidden content and is not redaction.

Optional text and PNG/JPEG watermarks and page numbers are applied on save. The built-in text font has limited character coverage, and watermark/number placement on rotated pages may differ. Page copying preserves page content where pdf-lib supports it, but can lose document-level bookmarks, forms, signatures and other structures; inspect important outputs. Digital signatures are invalidated by editing.

Lossless optimization rewrites a single original without recompressing images; lossy compression instead rasterizes pages at selectable resolution and JPEG quality, losing selectable text, links, annotations, forms and other interactive content. Both operate on the original, not workspace edits, and only offer a download when the result is smaller. Comparison manually aligns original pages side by side and highlights rendered pixel differences only for matching page dimensions; it is not a semantic comparison. Encrypted PDFs, OCR, secure redaction and edits to existing text are unavailable.

The workspace is lazy-loaded; preview pages are rendered on demand in a local worker. It uses a 64 MiB output limit, sequential processing, and a two-minute job timeout. Closing the workspace terminates the worker and releases its in-memory documents.

## Setup and launch

From this repository in Windows PowerShell:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the loopback address printed by Vite. For a production preview use `npm.cmd run build` followed by `npm.cmd run preview`. Conversion libraries and the PDF renderer's WebAssembly binary are served from the build itself. Installing dependencies initially requires network access or a populated package cache; converting does not require an internet service.

For desktop development install the MSVC **Desktop development with C++** workload, a Windows SDK, the stable Rust MSVC toolchain and WebView2. LibreOffice is a separate local executable, not part of the frontend bundle. From a fresh terminal run:

```powershell
npm.cmd run tauri:dev
# Build the installer:
npm.cmd run tauri:build
```

If a non-Microsoft `link.exe` (for example Git's) appears first on PATH, start the commands from the **x64 Native Tools Command Prompt for VS 2022**, or initialize the installed Build Tools environment with `VsDevCmd.bat -arch=x64 -host_arch=x64`. Verify `where link` lists the MSVC linker first.

Air-gapped builds require staging the npm cache, Cargo crates, toolchains and packaging tools in advance. A browser preview is not a Windows installer or a test of native process isolation.

## Distribution

The JavaScript PDFium wrapper, pdf-lib, htmlparser2, image-size and fflate packages use MIT licenses. PDFium includes separate upstream and third-party notices. The Vite build collects license texts from bundled modules, including the PDFium package's third-party notices. Keep these files with redistributed builds. Tauri has MIT/Apache-2.0 licensing; separately installed LibreOffice is not relicensed by this application. Review native/transitive notices before publishing an installer. No final project distribution license is selected here.

[Architecture](docs/ARCHITECTURE.md) · [Design](DESIGN.md) · [Roadmap](docs/ROADMAP.md)
