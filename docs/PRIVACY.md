# Privacy model

Worker conversions read only the files selected or dropped into the application. Text, image and PDF processing stays in memory. The worker is terminated on cancellation, timeout, error or success. Result and preview URLs are revoked when released. The browser manages downloads and any cached application assets; memory release is not secure erasure.

The static website has no service worker or application-managed offline document cache. The initial site and lazily loaded tool assets may require a network connection, even though document processing does not send selected files to a server. A browser, extension, password manager, operating system or destination sync service may have its own storage or network behavior.

HTML is tokenized into text, never mounted as a document. Styles, scripts and linked resources are not rendered. PDF previews are local bitmaps, without clickable annotations or embedded scripts. The production preview limits network connections via CSP. There is no remote conversion service, account, analytics, or automatic document history.

PDF Studio opens selected PDFs in a local worker and creates separate downloadable results. Input and generated output are limited to 64 MiB, and the workspace accepts at most 16 files and 250 pages. Worker termination releases PDFium and document memory, although this is not secure erasure. Cropping only changes the visible page box: content outside it may still be recoverable. Raster compression removes selectable text, links, annotations and interactive features; page copying can lose document-level structures. Neither operation is a secure redaction tool.

Metadata inspection covers document Info, catalog and page XMP, and indicators of embedded files, forms, annotations and catalog JavaScript; it is not exhaustive. Basic removal deletes document Info and catalog XMP from one original. Flattened sanitization creates a fresh image-only PDF of the arranged pages without copying source objects, but visible sensitive content remains. Local reports contain file names and metadata. Redaction burns marked rectangles into rendered pixels and creates a fresh image-only PDF. Check every sensitive region and inspect the output before sharing; the operation needs broader security validation.

OCR uses locally bundled English data and does not fetch models from external services. Searchable OCR output contains page images and an approximate invisible text layer. Password operations use a local QPDF worker; passwords are not written to storage or intentionally logged, and the worker is terminated after each job. The browser and operating system may retain data in memory until reclaimed. Unlocking creates an unencrypted copy; direct editing of encrypted PDFs is not supported.

Batch conversion retains selected files and completed outputs in memory while the workspace is open. Closing it aborts the current conversion; clearing it discards queue references and revokes download URLs. A reusable preset contains only format choices and filename pattern and is stored in local storage, not document contents.

LibreOffice detection is not isolation. Office conversion is unavailable in builds without a verified offline execution boundary. Do not treat headless mode as proof of macro or network containment. No app-level Windows firewall guarantee is made.

The Windows webview, OS, extensions, installed software and destination-folder sync are outside these protections. Use a local, non-synced destination for sensitive output.
