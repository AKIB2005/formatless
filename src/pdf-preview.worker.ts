import { PDFiumLibrary } from '@hyzyla/pdfium';
import wasmUrl from '@hyzyla/pdfium/pdfium.wasm?url';

let doc: Awaited<ReturnType<PDFiumLibrary['loadDocument']>> | undefined;
let chain = Promise.resolve();

self.onmessage = ({data}: MessageEvent<{file?: File; page?: number}>) => {
  chain = chain.then(async () => {
    if (data.file) {
      if (!data.file.size || data.file.size > 32 * 1024 * 1024) throw Error('Preview supports PDFs up to 32 MiB.');
      const engine = await PDFiumLibrary.init({wasmUrl});
      doc = await engine.loadDocument(new Uint8Array(await data.file.arrayBuffer()));
      const count = doc.getPageCount();
      if (!count) throw Error('This PDF has no pages.');
      self.postMessage({count});
      return;
    }
    if (!doc || !data.page || data.page < 1 || data.page > doc.getPageCount()) return;
    const page = doc.getPage(data.page - 1);
    try {
      const {originalWidth: w, originalHeight: h} = page.getOriginalSize();
      if (!(w > 0 && h > 0 && Number.isFinite(w + h))) throw Error('Invalid page dimensions.');
      const scale = Math.min(2, 1400 / Math.max(w, h));
      if (Math.min(w,h) * scale < 1) throw Error('This page is too narrow to preview.');
      const {width, height, data: rgba} = await page.render({scale, colorSpace:'RGBA'});
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error('Page rendering is unavailable.');
      ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
      self.postMessage({page: data.page, blob: await canvas.convertToBlob({type:'image/png'})});
    } finally { page.close(); }
  }).catch(() => self.postMessage({error:'Preview unavailable. This PDF may be encrypted, damaged or outside the size limit.'}));
};
