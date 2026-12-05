import { useEffect, useRef, useState } from 'react';
import './pdf-preview.css';

export default function PdfPreview({file}: {file: File}) {
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [scale, setScale] = useState('page');
  const [error, setError] = useState('');
  const worker = useRef<Worker | null>(null);
  useEffect(() => {
    const w = new Worker(new URL('./pdf-preview.worker.ts', import.meta.url), {type: 'module'});
    worker.current = w;
    const urls = new Map<number, string>();
    setThumbs({}); setPage(1); setCount(0); setError('');
    const fail = () => { w.terminate(); setError('Preview unavailable. This PDF may be encrypted, damaged or too large.'); };
    let timeout = setTimeout(fail, 30_000);
    w.onerror = fail;
    w.onmessage = ({data}) => {
      clearTimeout(timeout);
      if (data.error) return fail();
      if (data.count) { setCount(data.count); return; }
      if (!(data.blob instanceof Blob)) return fail();
      const old = urls.get(data.page);
      if (old) URL.revokeObjectURL(old);
      urls.set(data.page, URL.createObjectURL(data.blob));
      if (urls.size > 4) {
        const oldest = urls.keys().next().value!;
        URL.revokeObjectURL(urls.get(oldest)!);
        urls.delete(oldest);
      }
      setThumbs(Object.fromEntries(urls));
    };
    w.postMessage({file});
    return () => {
      clearTimeout(timeout); w.terminate(); worker.current = null;
      for (const url of urls.values()) URL.revokeObjectURL(url);
    };
  }, [file]);
  const ready = Boolean(thumbs[page]);
  useEffect(() => {
    if (!count || ready || error) return;
    worker.current?.postMessage({page});
    const timeout = setTimeout(() => {worker.current?.terminate(); setError('Preview timed out.');}, 30_000);
    return () => clearTimeout(timeout);
  }, [page, count, ready, error]);
  if (error) return <p role="status">{error}</p>;
  if (!count) return <p role="status">Reading PDF locally…</p>;
  return <section className="pdf-proof" aria-label="PDF preview">
    <div className="pdf-proof-tools">
      <button type="button" disabled={page === 1 || !ready} onClick={() => setPage(page-1)}>Previous</button>
      <span aria-live="polite">Page {page} of {count}</span>
      <button type="button" disabled={page === count || !ready} onClick={() => setPage(page+1)}>Next</button>
      <select aria-label="Preview zoom" value={scale} onChange={e => setScale(e.target.value)}>
        <option value="page">Fit page</option><option value="width">Fit width</option>
        <option value="1">100%</option><option value="1.5">150%</option>
      </select>
    </div>
    <div className={'pdf-proof-sheet mode-' + scale}>
      {ready ? <img src={thumbs[page]} style={scale === '1.5' ? {width:'150%'} : undefined} alt={'Preview of page ' + page} /> : <span role="status">Rendering page…</span>}
    </div>
    {Object.keys(thumbs).length > 1 && <nav aria-label="Recently previewed pages">{Object.entries(thumbs).map(([n,url]) =>
      <button type="button" key={n} aria-label={'Show page ' + n} aria-current={Number(n) === page ? 'page' : undefined} onClick={() => setPage(Number(n))}><img src={url} alt="" />{n}</button>)}</nav>}
  </section>;
}
