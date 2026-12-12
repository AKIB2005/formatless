# Roadmap

## Phase 2 — partially complete

Browser-supported local conversions include PDF text extraction, reconstruction and rasterization, text/HTML-to-PDF, ordered image-to-PDF, and a paginated PDF proof. The native Tauri application has launched with permanent generated icons. The logo was reconstructed from raster artwork, so exact vector geometry remains subject to comparison with an original vector master if available.

Office routes are desktop-only and disabled until a native engine has verified fail-closed isolation. Native Office conversion is deferred to Phase 5; the browser does not currently provide Office conversion.

## Phase 3 — PDF Studio

Available locally: merge, range/individual split, page selection and ordering, rotation, extraction, deletion, crop box selection including rotated and previously cropped pages, lossless optimization, lossy raster compression of original or arranged pages, text/image watermarks, numbering, and rendered-page comparison. Limits and structural fidelity caveats are documented in the README. Remaining fidelity work includes semantic comparison, richer watermark placement and preservation of document-level structures for rearranged files.

## Phase 4 — Privacy and productivity tools

Partially complete: sequential local batch queue, cancellation, retry, two-step pipelines, filename patterns, a local preset and asynchronous ZIP output. Metadata inspection covers document Info, catalog/page metadata and indicators of attachments, forms, annotations and JavaScript. Basic removal is scoped to Info and catalog XMP; flattened sanitization creates new image-only pages. Redaction supports multiple rectangles across pages, preview and mark undo/redo, with invalidation when marked page geometry changes. It is raster-only, removes text and interactive structures, and requires broader security validation. English OCR can produce text or an approximate searchable image-only PDF. QPDF WASM provides AES-256 password protection and password removal into a separate unencrypted copy; direct encrypted editing is unavailable. These new features need broader interoperability, accessibility, performance and security review.

## Phase 5 — Native engine isolation, browser-compatible Office conversion research and conversion fidelity

Milestone B remains incomplete: Unicode font embedding, comprehensive metadata inspection, secure redaction validation, direct encrypted-document editing, Office conversion fidelity evaluation and verified native isolation remain outstanding. The UI selects the browser worker when its required browser capabilities are present; an Office route additionally requires the native engine to be available and to advertise that exact route. The native fail-closed guard remains in place. [docxjs](https://github.com/VolodymyrBaydalka/docxjs) is a possible best-effort DOCX-to-HTML renderer, but its page breaking is limited and it does not establish PPTX/XLSX conversion fidelity. Microsoft documents [AppContainer isolation](https://learn.microsoft.com/en-us/windows/win32/secauthz/appcontainer-isolation) as a candidate process boundary; no implementation or process-tree test has verified it here. Office conversion is a future release feature and remains disabled without that boundary. No Office engine was installed or fidelity-certified.

OCR bundles Tesseract.js 7.0.0 and a local English LSTM model; its word coordinates and built-in PDF font give approximate searchable placement and may omit unsupported characters. No licensed embeddable Unicode font and compatible fontkit runtime are bundled. QPDF WASM 0.3.1 reports QPDF 12.2.0; focused password and offline tests are not a substitute for independent security and interoperability review. The npm metadata declares ISC for the QPDF wrapper and MIT for the English data package, but their published packages do not include license texts; verify distribution notices before release. Tesseract.js/core and QPDF itself use Apache-2.0. Release also requires redaction validation across varied PDFs, rotations and crops, OCR accuracy testing, and accessibility and memory testing.

## Phase 6 — Self-contained desktop installer, final optimization, security audit and Vercel deployment

Milestone C: installer, broader security and performance review, and deployment readiness; not started here.
