import { lazy, Suspense, useEffect, useState } from 'react';
import { extension, images } from './studio-routes';
import { Eye } from './icons';
const PdfPreview = lazy(() => import('./PdfPreview'));

export function Preview({ file, encoding }: { file: File; encoding?: string }) {
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState('page');
  const [preview, setPreview] = useState<{ url?: string; text?: string; error?: string }>({});
  const ext = extension(file.name);
  useEffect(() => {
    if (!open || ext === 'pdf') return;
    setPreview({});
    let active = true;
    if (images.includes(ext)) {
      const url = URL.createObjectURL(file);
      setPreview({ url });
      return () => URL.revokeObjectURL(url);
    }
    file.slice(0, 16384).arrayBuffer().then(buffer => {
      if (active) setPreview({ text: new TextDecoder(encoding || 'utf-8').decode(buffer) });
    }).catch(() => { if (active) setPreview({error:'Preview unavailable.'}); });
    return () => { active = false; };
  }, [open, file, ext, encoding]);
  return <div className="studio-preview"><button type="button" className="ghost-button" aria-expanded={open} onClick={() => setOpen(!open)}><Eye size={16}/>{open ? 'Close preview' : 'Preview document'}</button>
    {open && (ext === 'pdf' ? <Suspense fallback={<small>Loading preview…</small>}><PdfPreview file={file}/></Suspense> : <>
    {preview.url && <select aria-label="Preview zoom" value={zoom} onChange={e => setZoom(e.target.value)}><option value="page">Fit to page</option><option value="width">Fit to width</option><option value="actual">Actual size</option></select>}
    <div className={'preview-frame ' + zoom}>{preview.error ? <small>{preview.error}</small> : preview.url ? <img src={preview.url} alt={'Preview of ' + file.name} onError={() => setPreview({error:'Image could not be decoded.'})}/> : preview.text !== undefined ? <pre>{preview.text}</pre> : <small>Loading preview…</small>}</div></>)}
  </div>;
}
