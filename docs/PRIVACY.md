# Privacy model

Worker conversions read only the files selected or dropped into the application. Text, image and PDF processing stays in memory. The worker is terminated on cancellation, timeout, error or success. Result and preview URLs are revoked when released. The browser manages downloads and any cached application assets; memory release is not secure erasure.

HTML is tokenized into text, never mounted as a document. Styles, scripts and linked resources are not rendered. PDF previews are local bitmaps, without clickable annotations or embedded scripts. The production preview limits network connections via CSP. There is no remote conversion service, account, analytics, or automatic document history.

PDF Studio opens selected PDFs in a local worker and creates separate downloadable results. Input and generated output are limited to 64 MiB, and the workspace accepts at most 16 files and 250 pages. Worker termination releases PDFium and document memory, although this is not secure erasure. Cropping only changes the visible page box: content outside it may still be recoverable. Raster compression removes selectable text, links, annotations and interactive features; page copying can lose document-level structures. Neither operation is a secure redaction tool.

LibreOffice detection is not isolation. Office conversion is unavailable in builds without a verified offline execution boundary. Do not treat headless mode as proof of macro or network containment. No app-level Windows firewall guarantee is made.

The Windows webview, OS, extensions, installed software and destination-folder sync are outside these protections. Use a local, non-synced destination for sensitive output.
