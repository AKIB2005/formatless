# Roadmap

## Phase 2 — partially complete

Browser-supported local conversions include PDF text extraction, reconstruction and rasterization, text/HTML-to-PDF, ordered image-to-PDF, and a paginated PDF proof. The native Tauri application has launched with permanent generated icons. The logo was reconstructed from raster artwork, so exact vector geometry remains subject to comparison with an original vector master if available.

Office routes are desktop-only and disabled until a native engine has verified fail-closed isolation. Native Office conversion is deferred to Phase 5; the browser does not currently provide Office conversion.

## Phase 3 — PDF Studio

Available locally: merge, range/individual split, page selection and ordering, rotation, extraction, deletion, crop box selection, lossless optimization, lossy raster compression, text/image watermarks, numbering, and rendered-page comparison. Limits and structural fidelity caveats are documented in the README. Remaining fidelity work includes rotated-page crop, semantic comparison, richer watermark placement and preservation of document-level structures.

## Phase 4 — Privacy and productivity tools

## Phase 5 — Native engine isolation, browser-compatible Office conversion research and conversion fidelity

Milestone B: research and validate Office engines and fail-closed native isolation. Office processing remains disabled without that boundary.

## Phase 6 — Self-contained desktop installer, final optimization, security audit and Vercel deployment

Milestone C: installer, broader security and performance review, and deployment readiness; not started here.
