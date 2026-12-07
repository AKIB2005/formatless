# Privacy model

Worker conversions read only the files selected or dropped into the application. Text, image and PDF processing stays in memory. The worker is terminated on cancellation, timeout, error or success. Result and preview URLs are revoked when released. The browser manages downloads and any cached application assets; memory release is not secure erasure.

HTML is tokenized into text, never mounted as a document. Styles, scripts and linked resources are not rendered. PDF previews are local bitmaps, without clickable annotations or embedded scripts. The production preview limits network connections via CSP. There is no remote conversion service, account, analytics, or automatic document history.

LibreOffice detection is not isolation. Office conversion is unavailable in builds without a verified offline execution boundary. Do not treat headless mode as proof of macro or network containment. No app-level Windows firewall guarantee is made.

The Windows webview, OS, extensions, installed software and destination-folder sync are outside these protections. Use a local, non-synced destination for sensitive output.
