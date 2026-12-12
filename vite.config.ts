import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { bundledNotices } from './build/notices';

// align the browser preview with the desktop webview; dev HMR has separate needs.
const policy = [
  "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-src 'none'",
  "form-action 'none'", "script-src 'self' 'wasm-unsafe-eval'", "worker-src 'self' blob:",
  "img-src 'self' data: blob:", "style-src 'self' 'unsafe-inline'",
  "connect-src 'self'", "font-src 'self' blob: data:", "frame-ancestors 'none'",
].join('; ');

export default defineConfig({
  plugins: [react(), bundledNotices(true)],
  server: { host: '127.0.0.1', port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/target/**'] } },
  preview: { host: '127.0.0.1', headers: { 'Content-Security-Policy': policy } },
  worker: { format: 'es', plugins: () => [bundledNotices()] },
  build: { target: 'es2022' },
});
