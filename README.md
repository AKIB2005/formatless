# formatless.

<img src="public/favicon.svg" alt="Formatless folded-ribbon logo" width="80" />

**Beyond file formats.** A local conversion studio for Windows. The browser workspace can also perform the worker-based conversions below without Tauri or LibreOffice.

| Input | Output | Engine and fidelity |
| --- | --- | --- |
| PDF with selectable text | TXT, DOCX | Bundled PDFium extracts text. DOCX reconstructs paragraphs and page breaks, not columns, tables, images, styles or reading order. |
| PDF | PNG, JPG | Local PDFium rasterization. One page produces an image; multiple pages produce a ZIP of numbered images. |
| JPG, PNG, WebP, ordered image selection | PDF | Local PDF generation, one image per page. Raster content stays raster. |
| TXT, HTML | PDF | Local typesetting. HTML is converted as text; external resources, scripts, CSS and linked images are not rendered. Lines containing characters outside the built-in font are rasterized and are not selectable. |
| DOCX, DOC, XLSX, XLS, PPTX, PPT, ODT, ODS, ODP | PDF | **Unavailable.** Native Office conversion is disabled until offline isolation is verified; LibreOffice is optional. |
| DOC | DOCX | **Unavailable.** The same native security guard applies. |

Availability in the running application takes precedence over this route matrix. The browser does not emulate Office conversion or invoke an online fallback. See the [privacy model](docs/PRIVACY.md) for the native boundary and limitations.

## PDF Studio

Open up to 16 PDFs (64 MiB and 250 pages total) to merge and arrange their pages. Select multiple pages, drag them or use move buttons, rotate, delete or extract; undo and redo restore page arrangements. Split the current arrangement into individual pages or comma-separated ranges. Cropping uses a visible page box and can be selected by pointer or numeric percentages, including on rotated and previously cropped pages. It does **not** remove hidden content and is not redaction.

Optional text and PNG/JPEG watermarks and page numbers are applied on save. The built-in text font has limited character coverage, and watermark/number placement on rotated pages may differ. Page copying preserves page content where pdf-lib supports it, but can lose document-level bookmarks, forms, signatures and other structures; inspect important outputs. Digital signatures are invalidated by editing.

Lossless optimization rewrites a single original without recompressing images; lossy compression instead rasterizes pages at selectable resolution and JPEG quality, losing selectable text, links, annotations, forms and other interactive content. Raster compression can use the original or the arranged PDF, including watermarks and numbering. Results are offered only when smaller than the corresponding input. Comparison manually aligns pages side by side and highlights rendered pixel differences only for matching page dimensions; page rotation and cropping are included but watermarks and numbering are not. It is not a semantic comparison. Editing existing text is unavailable.

The metadata panel inspects document Info, catalog and page metadata, and indicators of embedded files, forms, annotations and catalog JavaScript. Basic removal deletes document Info and catalog XMP in a separate copy of one original; other hidden data can remain. The experimental flattened sanitization copy renders the current page arrangement into new images without copying source objects, but visible sensitive content remains, and selectable text and interactive features are lost. Inspection does not cover every possible hidden object. Reports contain file names and metadata.

Experimental redaction exports the current page arrangement as a new image-only PDF at 144 DPI and paints the marked rectangles black in the page pixels. Mark multiple regions across pages, preview them, and undo or redo marks. A changed crop or rotation invalidates marks on that page until the page edit or marks are undone. Original text and document structures are not copied. Select the complete sensitive areas with margins and inspect the output: anything outside the marks remains visible. All pages lose selectable text, links, annotations, forms and signatures. Watermarks and page numbers are not applied. Redaction needs broader security validation before production use.

## Local OCR and PDF passwords

The experimental OCR workspace recognizes English from PNG, JPEG, WebP or PDF inputs (32 MiB, at most 50 PDF pages). It can export text or an image-only PDF with an approximate invisible searchable text layer. Recognition may be inaccurate; unsupported characters can be omitted from the PDF text layer. Searchable output rasterizes all pages and does not preserve source links, forms or metadata. Recognition runs in local workers with bundled English data, progress and cancellation; no model is fetched from a CDN.

The experimental Protect workspace uses locally bundled QPDF to create AES-256 password-protected PDFs or remove encryption with a valid password. Unlocking creates a separate unencrypted copy that can be opened in PDF Studio; encrypted PDFs are not opened directly there. Keep the open and owner passwords safe. Rewriting may invalidate signatures, and the password tools need broader interoperability and security review before release.

When the entire original PDF remains in order, page edits preserve its existing document catalog where pdf-lib supports it. Merging, extraction, splitting and reordering use page copies and may lose document-level structures. Any rewrite can invalidate signatures.

## Batch conversion

The Batch workspace processes up to 64 files and 64 MiB sequentially using the existing local routes. Each file has its own status, cancellation, retry and download, and the whole queue can be cancelled. A two-step pipeline is available when both routes support the intermediate format; multi-page image ZIPs cannot feed another step. Set a filename pattern with `{name}` and `{index}`, save one reusable local preset, and package successful outputs into a ZIP. Output retained in the queue is limited to 64 MiB. Only the preset settings are stored in browser local storage; files and results remain in memory until the queue is cleared or closed.

The workspace is lazy-loaded; preview pages are rendered on demand in a local worker. It uses a 64 MiB output limit, sequential processing, and a two-minute job timeout. Closing the workspace terminates the worker and releases its in-memory documents.

## Setup and launch

From this repository in Windows PowerShell:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the loopback address printed by Vite. For a production preview use `npm.cmd run build` followed by `npm.cmd run preview`. Conversion libraries and the PDF renderer's WebAssembly binary are served from the build itself. Installing dependencies initially requires network access or a populated package cache; converting does not require an internet service.

For desktop development install the MSVC **Desktop development with C++** workload, a Windows SDK, the stable Rust MSVC toolchain and WebView2. LibreOffice is optional and Office conversion remains disabled. From a fresh terminal run:

```powershell
npm.cmd run tauri:dev
# Build the installer:
npm.cmd run tauri:build
```

If a non-Microsoft `link.exe` (for example Git's) appears first on PATH, start the commands from the **x64 Native Tools Command Prompt for VS 2022**, or initialize the installed Build Tools environment with `VsDevCmd.bat -arch=x64 -host_arch=x64`. Verify `where link` lists the MSVC linker first.

To retry NSIS packaging without recompiling Rust, after a successful release build from the same current source and configuration, run `npm.cmd exec tauri bundle -- --bundles nsis` from the project root. Tauri may need to download its NSIS tooling on the first successful packaging attempt; the previous attempts timed out. This command packages the existing release executable and does not run the complete `tauri build` again. Verify and test the resulting unsigned installer before distribution.

Air-gapped builds require staging the npm cache, Cargo crates, toolchains and packaging tools in advance. A browser preview is not a Windows installer or a test of native process isolation.

## Static web hosting on Vercel

Set the project root to `formatless`, framework preset to **Vite**, install command to `npm ci`, build command to `npm run build`, and output directory to `dist`. No server functions, environment variables or LibreOffice are required. Navigation uses URL fragments, so no SPA rewrite is needed. The included Vercel configuration sets a same-origin CSP and other security headers; verify the deployed response headers and WASM MIME types before release. Do not add a server-side upload endpoint.

Processing is local after the application and the selected tool's lazy-loaded assets have arrived. The site has no service worker or supported offline-reopen guarantee: a network connection may be needed to load the website or a tool for the first time. User documents are not cached by the application. Browser extensions, the operating system, password managers and destination-folder sync are outside this guarantee.

## Distribution

Formatless is licensed under the [MIT License](LICENSE), copyright (c) 2026 Akib (AKIB2005). Third-party components retain their respective licenses and notices. The Vite build creates `dist/THIRD_PARTY_NOTICES.txt` from bundled module licenses and the checked-in [engine notices](THIRD_PARTY_ENGINE_NOTICES.txt), including PDFium, Tesseract, QPDF and the latter's linked libraries. The shipped English model matches the Apache-2.0 upstream model by SHA-256. Keep the notices with redistributed builds. Tauri has MIT/Apache-2.0 licensing; separately installed LibreOffice is not relicensed by this application. Review native/transitive notices before publishing an installer.

[Architecture](docs/ARCHITECTURE.md) · [Design](DESIGN.md) · [Roadmap](docs/ROADMAP.md)
