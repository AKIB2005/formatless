import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { convertLocal } from './local';
import { accepted, compatible, extension, images, selectEngine, workerSupported } from './studio-routes';
import { Preview } from './studio-preview';
import { ArrowRight, ArrowUp, Check, DocumentIcon, Folder, Mark, Shield, X } from './icons';

export const desktop = '__TAURI_INTERNALS__' in window;
type NativeRoute = { id: string; inputs: string[]; output: string };
export type Engine = { available: boolean; reason?: string; routes: NativeRoute[] };
type Selection = { token: string; name: string; size: number };
type Result = { name: string; blob?: Blob; url?: string };
const bytes = (n: number) => n >= 1048576 ? (n/1048576).toFixed(1) + ' MB' : Math.ceil(n/1024) + ' KB';
const stem = (name: string) => name.replace(/\.[^.]+$/, '');
const explain = (e: unknown) => e instanceof Error ? e.message : String(e);

export function Studio({engine,onSettings}:{engine:Engine;onSettings:()=>void}) {
  const [files,setFiles] = useState<File[]>([]);
  const [selection,setSelection] = useState<Selection | null>(null);
  const [output,setOutput] = useState('pdf');
  const [name,setName] = useState('');
  const [values,setValues] = useState<Record<string,string>>({});
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const [dragging,setDragging] = useState(false);
  const [result,setResult] = useState<Result | null>(null);
  const [previewIndex,setPreviewIndex] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController | null>(null);
  const availableExtensions = accepted.filter(ext => compatible('file.'+ext).some(route => selectEngine('file.'+ext,route.output,workerSupported(),engine)));
  const first = selection || files[0];
  const routes = first ? compatible(first.name) : [];
  const selectedEngine = first ? selectEngine(first.name, output, workerSupported(), engine) : null;
  const route = routes.find(r => r.output === output && r.engine === selectedEngine) || routes.find(r => r.output === output);
  const office = route?.engine === 'office';
  const nativeRoute = (engine.routes || []).find(r => r.output === output && r.inputs.some(i => i.toLowerCase().replace(/^\./,'') === extension(first?.name || '')));
  const multiImage = files.length > 0 && images.includes(extension(files[0].name));
  useEffect(() => () => { if (result?.url) URL.revokeObjectURL(result.url); },[result]);
  useEffect(() => () => { job.current?.abort(); },[]);
  function release() {
    if (selection) void invoke('cancel_conversion',{token:selection.token}).catch(() => {});
    setSelection(null);
  }
  function configure(next: string) { setOutput(next); setValues({}); setResult(null); setError(''); setNotice(''); }
  function choose(next: File[]) {
    if (!next.length || job.current) return;
    setError(''); setNotice('');
    if (next.some(f => !compatible(f.name).length)) {setError('Unsupported file type. Choose one of the listed formats.'); return;}
    if (next.length > 1 && !next.every(f => images.includes(extension(f.name)))) {setError('Choose one document, or multiple images for a single PDF.'); return;}
    const limit = compatible(next[0].name)[0].engine === 'worker' ? 64 : 100;
    if (next.length > 64 || next.reduce((n,f)=>n+f.size,0) > limit * 1048576) {setError('Selection exceeds the ' + limit + ' MB or 64-file limit.'); return;}
    release(); setFiles(next); setName(stem(next[0].name)); setPreviewIndex(0); configure(compatible(next[0].name)[0].output);
  }
  function reset() {release(); setFiles([]); setResult(null); setError(''); setNotice(''); setPreviewIndex(0);}
  function move(index:number,delta:number) {
    const next = files.slice();
    [next[index],next[index+delta]] = [next[index+delta],next[index]];
    setFiles(next); setPreviewIndex(index+delta);
  }
  function cancel() {job.current?.abort(); if (selection) void invoke('cancel_conversion',{token:selection.token}).catch(e=>setError(explain(e)));}
  async function convert() {
    if (!first || !route || job.current) return;
    const controller = new AbortController();
    job.current = controller; setBusy(true); setError(''); setNotice(''); setResult(null);
    let token: string | undefined;
    try {
      if (!selectedEngine) throw new Error(office ? engine.reason || 'This Office route is unavailable.' : 'This browser does not support the local conversion worker.');
      if (office) {
        if (!engine.available || !nativeRoute) throw new Error(engine.reason || 'This Office route is unavailable.');
        const picked = await invoke<Selection | null>('select_input',{route:nativeRoute.id});
        if (!picked) return;
        token = picked.token; setSelection(picked); controller.signal.throwIfAborted();
        const destination = await invoke<{name:string} | null>('select_output',{token});
        if (!destination) return;
        controller.signal.throwIfAborted();
        const saved = await invoke<{name:string}>('convert_office',{token});
        controller.signal.throwIfAborted(); setResult({name:saved.name}); token = undefined;
      } else {
        const settings: Record<string,string | number> = {};
        for (const field of route.fields) {
          const value = values[field.key] ?? field.initial;
          if (value !== '') settings[field.key] = field.key === 'quality' ? Number(value)/100 : field.min !== undefined ? Number(value) : value;
        }
        const blob = await convertLocal(files,output,settings,controller.signal);
        controller.signal.throwIfAborted();
        const suffix = blob.type === 'application/zip' ? 'zip' : output;
        setResult({name: name.trim() + '.' + suffix, blob, url: URL.createObjectURL(blob)});
      }
    } catch (e) {
      if (controller.signal.aborted) setNotice('Conversion cancelled. Your original files are unchanged.');
      else setError(explain(e));
    } finally {
      if (token) {await invoke('cancel_conversion',{token}).catch(()=>{}); setSelection(null);}
      job.current = null; setBusy(false);
    }
  }
  const currentFile = files[previewIndex] || files[0];
  return <section className="workspace-view">
    <div className="workspace-heading"><div><p className="eyebrow">Document conversion</p><h1>Make the format<br/><em>disappear.</em></h1><p className="intro">Turn documents and images into the format you need, right here on your device.</p></div><div className="heading-mark"><Mark size={74}/></div></div>
    <div className={'drop-zone studio-zone ' + (dragging ? 'dragging ' : '') + (busy ? 'processing' : '')} onDragOver={e=>{e.preventDefault(); if (!busy) setDragging(true);}} onDragLeave={e=>{if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);}} onDrop={e=>{e.preventDefault(); setDragging(false); choose(Array.from(e.dataTransfer.files));}}>
      <input type="file" ref={input} hidden multiple accept={availableExtensions.map(x=>'.'+x).join(',')} onChange={e=>{choose(Array.from(e.target.files || [])); e.target.value='';}}/>
      {!first ? <><div className="upload-symbol"><ArrowUp size={23}/></div><h2>Drop a document here</h2><p>or <button className="inline-action" onClick={()=>input.current?.click()}>browse your files</button></p><span className="format-hint">PDF · Text · HTML · Images</span><details className="formats"><summary>Supported formats</summary>{availableExtensions.join(' · ').toUpperCase()}<p>Office conversion is unavailable unless a verified desktop engine is enabled.</p></details></> :
      busy ? <><div className={'conversion-visual motion-' + extension(first.name)}><div className="sheet sheet-word"><DocumentIcon format={extension(first.name)} size={30}/></div><ArrowRight/><div className="sheet sheet-pdf"><DocumentIcon format={output} size={30}/></div></div><h2 role="status">Converting locally</h2><p>{office ? 'Complete any desktop file dialogs to continue.' : 'Processing your selection on this device.'}</p><div className="indeterminate"><span/></div><button className="secondary" onClick={cancel}>Cancel conversion</button></> :
      result ? <><div className="upload-symbol"><Check/></div><h2 role="status">Conversion complete</h2><p className="result-name">{result.name}{result.blob && ' · ' + bytes(result.blob.size)}</p>
      <div className="result-actions">{result.url ? <a className="primary-button" href={result.url} download={result.name}>Save result <Folder size={16}/></a> : <span>Saved to your selected destination.</span>}</div><button className="ghost-button" onClick={reset}>Convert another document <ArrowRight size={16}/></button></> :
      <form className="studio-form" onSubmit={e=>{e.preventDefault(); void convert();}}>
        <div className="selected-file"><div className="file-icon"><DocumentIcon format={extension(first.name)} size={28}/></div><div className="file-meta"><strong>{files.length > 1 ? files.length + ' images' : first.name}</strong><span>{bytes(files.reduce((n,f)=>n+f.size,0))} · {extension(first.name).toUpperCase()}</span></div><button type="button" className="remove-file" aria-label="Remove selection" onClick={reset}><X size={17}/></button></div>
        {multiImage && files.length > 1 && <ol className="image-order">{files.map((f,i)=><li key={i}><button type="button" aria-pressed={previewIndex===i} onClick={()=>setPreviewIndex(i)}>{f.name}</button><button type="button" aria-label={'Move '+f.name+' earlier'} disabled={!i} onClick={()=>move(i,-1)}>↑</button><button type="button" aria-label={'Move '+f.name+' later'} disabled={i===files.length-1} onClick={()=>move(i,1)}>↓</button></li>)}</ol>}
        {!office && currentFile && <Preview key={currentFile.name+currentFile.lastModified+previewIndex} file={currentFile} encoding={values.encoding}/>}
        <div className="studio-fields"><label>Output format<select value={output} onChange={e=>configure(e.target.value)}>{routes.map(r=><option key={r.output} value={r.output}>{r.output.toUpperCase()}</option>)}</select></label>
        {!office && <label>Output filename<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)} /></label>}
        {route?.fields.map(field=><label key={field.key}>{field.label}{field.options ? <select value={values[field.key] ?? field.initial} onChange={e=>setValues({...values,[field.key]:e.target.value})}>{field.options.map(s=><option key={s}>{s}</option>)}</select> : <input type={field.min !== undefined ? 'number' : 'text'} min={field.min} max={field.max} value={values[field.key] ?? field.initial} required={field.initial !== ''} onChange={e=>setValues({...values,[field.key]:e.target.value})}/>}</label>)}</div>
        {route?.note && <p>{route.note}</p>}{office && <p>{selectedEngine === 'office' ? 'Confirm the source file and choose a destination in the desktop dialogs.' : engine.reason || 'This Office route is unavailable.'}</p>}{!office && !selectedEngine && <p role="alert">This browser does not support the local conversion worker.</p>}
        <button className="primary-button" disabled={!selectedEngine || (!office && (!name.trim() || /[<>:"/\\|?*]/.test(name)))}>Convert to {output.toUpperCase()} <ArrowRight size={16}/></button>
      </form>}
    </div>
    {error && <div className="message error-message" role="alert"><X size={16}/><span>{error}</span><button onClick={()=>setError('')}>Dismiss</button></div>}
    {notice && <div className="message" role="status">{notice}</div>}
    <div className="workspace-footer"><div className="footer-note"><Shield size={15}/>Local processing. No uploads, no tracking.</div><button className="ghost-button" onClick={onSettings}>Privacy &amp; settings <ArrowRight size={15}/></button></div>
  </section>;
}

