# Architecture

The route registry maps a selected extension to compatible outputs, engine and settings. The studio handles selection, image ordering, cancellation and explicit result saving. Worker jobs receive File objects rather than unrestricted filesystem paths.

PDFium (bundled WebAssembly) extracts text and rasterizes pages. pdf-lib writes PDFs, and fflate packages editable DOCX text and multi-page image ZIPs. HTML is parsed as inert text. Worker conversion is bounded by input size, item count, image dimensions and a two-minute deadline. A separate lazy preview worker retains the selected PDF only while open and renders requested pages on demand.

The native capability check distinguishes an installed LibreOffice from an engine allowed to process documents. The UI must not infer availability from file extensions or installation alone.

The project-local Vite configuration serves development on loopback port 1420, builds both worker entries and emits dependency license texts.
