import { useCallback, useEffect, useRef, useState } from 'react'
import type { Decoration, PageEdit } from './pdf-studio-engine'
import { composeCrop } from './pdf-crop'
import './pdf-studio.css'

type Item = PageEdit & { key: string; originalRotation: number }
type Rect = {x:number;y:number;width:number;height:number}
type Redaction = {key:string; rect:Rect; rotation:number; crop:string}
type Metadata = {title:string;author:string;subject:string;keywords:string;creator:string;producer:string;created:string;modified:string;catalogXmp:boolean;embeddedFiles:boolean;forms:boolean;javascript:boolean;annotations:boolean;pageMetadata:boolean}
type Reply = { blob?: Blob; counts?: number[]; rotations?: number[][]; metadata?:Metadata[]; difference?: number; before?: number; error?: string }
type Send = (action: string, data?: Record<string,unknown>) => Promise<Reply>
const size = (n:number) => n >= 1048576 ? (n/1048576).toFixed(2)+' MB' : Math.ceil(n/1024)+' KB'

function Thumbnail({item, send, large=false, onReady}: {item:Item; send:Send; large?:boolean; onReady?:()=>void}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible,setVisible] = useState(false)
  const [url,setUrl] = useState('')
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(entries => setVisible(entries[0].isIntersecting), {rootMargin:'100px'})
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!visible) { setUrl(''); return }
    setUrl('')
    let active = true, objectUrl = ''
    send('thumbnail',{item,max:large ? 800 : 240}).then(result => {
      if (active && result.blob) { objectUrl=URL.createObjectURL(result.blob); setUrl(objectUrl) }
    }).catch(() => {})
    return () => {active=false; if (objectUrl) URL.revokeObjectURL(objectUrl)}
  }, [visible,item.source,item.page,item.rotation,item.crop,send,large])
  return <div className={'pdf-thumb '+(large?'large':'')} ref={ref}>{url ? <img src={url} alt="" onLoad={onReady}/> : <span>Preview</span>}</div>
}

export default function PdfStudio() {
  const worker = useRef<Worker | null>(null)
  const pending = useRef(new Map<number,{resolve:(value:Reply)=>void; reject:(e:Error)=>void; timer:ReturnType<typeof setTimeout>}>())
  const counter = useRef(0)
  const [files,setFiles] = useState<File[]>([])
  const [pages,setPages] = useState<Item[]>([])
  const [selected,setSelected] = useState<string[]>([])
  const [history,setHistory] = useState<Item[][]>([])
  const [future,setFuture] = useState<Item[][]>([])
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [result,setResult] = useState<{url:string; name:string; text:string} | null>(null)
  const [ranges,setRanges] = useState('')
  const [text,setText] = useState('')
  const [watermark,setWatermark] = useState<File | null>(null)
  const [opacity,setOpacity] = useState('30')
  const [numbering,setNumbering] = useState(false)
  const [numberStart,setNumberStart] = useState('1')
  const [numberPosition,setNumberPosition] = useState<'bottom'|'top'>('bottom')
  const [crop,setCrop] = useState<'crop'|'redact'|null>(null)
  const [previewReady,setPreviewReady] = useState(false)
  const [cropRect,setCropRect] = useState<{x:number;y:number;width:number;height:number} | null>(null)
  const [redactions,setRedactions] = useState<Redaction[]>([])
  const [redactionHistory,setRedactionHistory] = useState<Redaction[][]>([])
  const [redactionFuture,setRedactionFuture] = useState<Redaction[][]>([])
  const start = useRef<{x:number;y:number}|null>(null)
  const [compareA,setCompareA] = useState(0)
  const [compareB,setCompareB] = useState(1)
  const [comparison,setComparison] = useState('')
  const [diffUrl,setDiffUrl] = useState('')
  const [quality,setQuality] = useState('0.7')
  const [metadata,setMetadata] = useState<Metadata[]>([])
  const drag = useRef<string | null>(null)
  const stop = useCallback(() => {
    worker.current?.terminate(); worker.current=null
    pending.current.forEach(p => {clearTimeout(p.timer);p.reject(new Error('PDF workspace closed.'))}); pending.current.clear()
  },[])
  useEffect(() => () => stop(),[stop])
  useEffect(() => () => {if (result) URL.revokeObjectURL(result.url)},[result])
  useEffect(() => () => {if (diffUrl) URL.revokeObjectURL(diffUrl)},[diffUrl])
  const send: Send = useCallback((action,data={}) => new Promise((resolve,reject) => {
    if (!worker.current) return reject(Error('Open a PDF first.'))
    const id=++counter.current
    const timer=setTimeout(()=>{stop();setError('PDF processing timed out. Reopen the files to try again.');setFiles([]);setPages([]);setBusy(false)},120000)
    pending.current.set(id,{resolve,reject,timer})
    try {worker.current.postMessage({id,action,...data})}
    catch (error) {clearTimeout(timer);pending.current.delete(id);reject(error instanceof Error ? error : Error(String(error)))}
  }),[stop])
  function edit(next:Item[]) {setHistory(h=>[...h.slice(-29),pages]);setFuture([]);setPages(next);setResult(null);setComparison('');setDiffUrl('');setCompareA(0);setCompareB(Math.min(1,next.length-1))}
  function undo() {if (!history.length) return; setFuture(f=>[...f,pages]);setPages(history[history.length-1]);setHistory(h=>h.slice(0,-1));setSelected([]);setResult(null)}
  function redo() {if (!future.length) return;setHistory(h=>[...h,pages]);setPages(future[future.length-1]);setFuture(f=>f.slice(0,-1));setSelected([]);setResult(null)}
  async function open(next:File[]) {
    if (!next.length || busy) return
    stop(); setFiles([]);setPages([]);setMetadata([]);setSelected([]);setHistory([]);setFuture([]);setRedactions([]);setRedactionHistory([]);setRedactionFuture([]);setCrop(null);setResult(null);setError('');setNotice('');setComparison('');setDiffUrl('')
    const w = new Worker(new URL('./pdf-studio.worker.ts',import.meta.url),{type:'module'})
    worker.current=w
    w.onmessage=({data})=>{const p=pending.current.get(data.id);if (!p) return;clearTimeout(p.timer);pending.current.delete(data.id);data.error ? p.reject(Error(data.error)) : p.resolve(data)}
    w.onerror=()=>{setError('The PDF worker stopped. Reopen your files.');stop();setBusy(false)}
    setBusy(true)
    try {
      const reply=await send('open',{files:next})
      const list:Item[]=[]
      reply.counts!.forEach((count,source)=>{for(let page=0;page<count;page++) list.push({source,page,key:`${source}-${page}`,rotation:0,originalRotation:reply.rotations![source][page]})})
      setFiles(next);setPages(list);setMetadata(reply.metadata||[]);setCompareA(0);setCompareB(Math.min(1,list.length-1))
    } catch(e) {setError(e instanceof Error ? e.message : String(e));stop()} finally {setBusy(false)}
  }
  function move(from:number,to:number) {
    if (from<0 || to<0 || from>=pages.length || to>=pages.length || from===to) return
    const next=pages.slice(), [item]=next.splice(from,1);next.splice(to,0,item);edit(next)
  }
  async function run(action:string, options:Record<string,unknown>={}, name='formatless.pdf') {
    if (busy) return
    setBusy(true);setError('');setNotice('');setResult(null)
    try {
      const reply=await send(action,{pages,...options})
      if (!reply.blob || !reply.blob.size) throw Error('No valid output was produced.')
      setResult({url:URL.createObjectURL(reply.blob),name,text:reply.before ? `${size(reply.before)} → ${size(reply.blob.size)} · ${action==='compress'?'lossless optimization':'lossy raster compression'}` : size(reply.blob.size)})
    } catch(e) {setError(e instanceof Error ? e.message : String(e))} finally {setBusy(false)}
  }
  async function outputEdited(action:'save'|'compress-raster' = 'save') {
    const startNumber=Number(numberStart)
    if (numbering && (!Number.isInteger(startNumber) || startNumber<1 || startNumber>100000)) {setError('Page numbering must start between 1 and 100000.');return}
    if (watermark && (watermark.size > 8*1048576 || !/\.(png|jpe?g)$/i.test(watermark.name))) {setError('Choose a PNG or JPEG watermark up to 8 MB.');return}
    const alpha=Number(opacity)
    if (!Number.isFinite(alpha) || alpha<0 || alpha>100) {setError('Opacity must be between 0 and 100.');return}
    const decoration:Decoration={text:text.trim() || undefined,opacity:alpha/100,numbering,start:startNumber,position:numberPosition}
    try {if (watermark) {decoration.image=new Uint8Array(await watermark.arrayBuffer());decoration.imageType=/\.png$/i.test(watermark.name)?'png':'jpg'}
      await run(action,{decoration,edited:true,quality:Number(quality)},action==='save'?'formatless.pdf':'compressed-edits.pdf')
    } catch(e) {setError(e instanceof Error?e.message:String(e))}
  }
  const chosen = pages.filter(p=>selected.includes(p.key))
  function report() {
    const sections=metadata.map((m,i)=>[`${files[i].name} (${files[i].size} bytes)`,...Object.entries(m).map(([key,value])=>`  ${key}: ${typeof value==='boolean'?(value?'present':'not found'):value||'not found'}`)].join('\n'))
    const body=['Formatless local privacy report','This report contains file names and document metadata. It is not a complete privacy or security audit.','Document operations were requested locally; OS, extensions and destination sync are outside this report.','The report checks document Info, catalog and page XMP, embedded files, forms, annotations and catalog JavaScript. Other hidden data can exist in uninspected objects.','Cropping is not redaction. The separate redaction export flattens pages to images. Password protection and unlocking are available separately; direct encrypted editing is unavailable.','',...sections].join('\n\n')
    const blob=new Blob([body],{type:'text/plain;charset=utf-8'})
    setResult({url:URL.createObjectURL(blob),name:'privacy-report.txt',text:size(blob.size)})
    setNotice('Privacy report prepared. Its download is in Save or optimize below.')
  }
  const cropPage=chosen.length===1 ? chosen[0] : undefined
  const invalidRedactions=redactions.some(mark=>{const page=pages.find(item=>item.key===mark.key);return !page || page.rotation!==mark.rotation || JSON.stringify(page.crop || null)!==mark.crop})
  function addRedaction() {
    if (!cropPage || !cropRect || !Object.values(cropRect).every(Number.isFinite) || cropRect.x<0 || cropRect.y<0 || cropRect.width<.02 || cropRect.height<.02 || cropRect.x+cropRect.width>1 || cropRect.y+cropRect.height>1) {setError('Choose a rectangle within the page, at least 2% wide and high.');return}
    if (redactions.length>=500) {setError('Redaction is limited to 500 rectangles.');return}
    setRedactionHistory(history=>[...history.slice(-29),redactions]);setRedactionFuture([])
    setRedactions([...redactions,{key:cropPage.key,rect:cropRect,rotation:cropPage.rotation,crop:JSON.stringify(cropPage.crop || null)}]);setCropRect(null);setResult(null)
  }
  useEffect(()=>{setPreviewReady(false);setCropRect(null)},[crop,cropPage?.key,cropPage?.rotation,cropPage?.crop])
  function point(e:React.PointerEvent<HTMLDivElement>) {const r=e.currentTarget.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))}}
  function applyCrop() {if (!cropPage || !cropRect || !Object.values(cropRect).every(Number.isFinite) || cropRect.x<0 || cropRect.y<0 || cropRect.width<.02 || cropRect.height<.02 || cropRect.x+cropRect.width>1 || cropRect.y+cropRect.height>1) {setError('Choose a crop rectangle within the page, at least 2% wide and high.');return} try {const next=composeCrop(cropPage.crop,cropRect,cropPage.originalRotation+cropPage.rotation);edit(pages.map(p=>p.key===cropPage.key?{...p,crop:next}:p));setCrop(null);setCropRect(null)}catch(e){setError(e instanceof Error?e.message:String(e))}}
  async function compare() {if (!pages[compareA] || !pages[compareB]) return;setBusy(true);setError('');setDiffUrl('');try {const r=await send('compare',{a:pages[compareA],b:pages[compareB]});if(r.blob)setDiffUrl(URL.createObjectURL(r.blob));setComparison(`${((r.difference ?? 0)*100).toFixed(1)}% of rendered pixels differ (threshold 16/255). Page crop and rotation are included; watermarks and numbering are not.`)}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}}
  return <section className="pdf-workspace">
    <header className="pdf-heading"><div><h1>PDF Studio</h1><p>Arrange pages and make a new document. Your originals stay untouched.</p></div><label className="secondary pdf-open">{files.length?'Open other PDFs':'Choose PDFs'}<input type="file" accept=".pdf,application/pdf" multiple hidden onChange={e=>{void open(Array.from(e.target.files || []));e.target.value=''}}/></label></header>
    {!files.length && <div className="pdf-empty" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void open(Array.from(e.dataTransfer.files))}}><h2>Start with your PDFs</h2><p>Drop up to 16 files here, or choose files above. Pages are added in file order.</p><p>Local processing · 64 MB and 250 pages maximum</p></div>}
    {busy && <p role="status" className="pdf-status">Processing locally… <button onClick={()=>{stop();setFiles([]);setPages([]);setBusy(false);setNotice('Processing cancelled. Reopen your originals to continue.')}}>Cancel and close files</button></p>}
    {error && <div className="message error-message" role="alert">{error}<button onClick={()=>setError('')}>Dismiss</button></div>}
    {notice && <p role="status">{notice}</p>}
    {files.length>0 && <>
      <div className="pdf-summary"><div><strong>{pages.length} {pages.length===1?'page':'pages'}</strong><span> from {files.map(f=>f.name).join(', ')}</span></div><div><button onClick={undo} disabled={!history.length||busy}>Undo</button><button onClick={redo} disabled={!future.length||busy}>Redo</button><button onClick={()=>setSelected(selected.length===pages.length?[]:pages.map(p=>p.key))}>{selected.length===pages.length?'Clear selection':'Select all'}</button></div></div>
      <div className="pdf-toolbar"><strong>{selected.length} selected</strong><button disabled={!selected.length||busy} onClick={()=>edit(pages.map(p=>selected.includes(p.key)?{...p,rotation:(p.rotation+90)%360}:p))}>Rotate 90°</button><button disabled={!selected.length||selected.length===pages.length||busy} onClick={()=>{edit(pages.filter(p=>!selected.includes(p.key)));setSelected([])}}>Delete</button><button disabled={!selected.length||busy} onClick={()=>void run('save',{pages:chosen},'extracted.pdf')}>Extract selected</button><button disabled={!cropPage||busy} onClick={()=>{setCrop('crop');setCropRect(null)}}>Crop page</button><button disabled={!cropPage||busy} onClick={()=>{setCrop('redact');setCropRect(null)}}>Redact page</button></div>
      <p className="pdf-hint">Drag pages to reorder, or use each page’s move buttons. Thumbnails include page rotation and crop; watermarks and page numbers are added on save.</p>
      <div className="pdf-pages">{pages.map((p,i)=><article className={'pdf-page '+(selected.includes(p.key)?'selected':'')} key={p.key} draggable={!busy} onDragStart={()=>{drag.current=p.key}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();move(pages.findIndex(q=>q.key===drag.current),i);drag.current=null}}>
        <button className="pdf-select" aria-pressed={selected.includes(p.key)} aria-label={`Select page ${i+1}, ${files[p.source].name} page ${p.page+1}`} onClick={()=>setSelected(s=>s.includes(p.key)?s.filter(k=>k!==p.key):[...s,p.key])}><Thumbnail item={p} send={send}/><span>Page {i+1}{p.crop?' · cropped':''}</span></button>
        <div className="pdf-page-actions"><small title={files[p.source].name}>{files[p.source].name} · {p.page+1}</small><button aria-label={`Move page ${i+1} earlier`} disabled={i===0||busy} onClick={()=>move(i,i-1)}>←</button><button aria-label={`Move page ${i+1} later`} disabled={i===pages.length-1||busy} onClick={()=>move(i,i+1)}>→</button></div>
      </article>)}</div>
      {crop && cropPage && <section className="pdf-panel"><h2>{crop === 'crop' ? 'Crop selected page' : 'Redact selected page'}</h2><p>{crop === 'crop' ? 'Drag a rectangle over the preview or enter percentages from the top-left corner. Cropping changes the visible page box, not the underlying content.' : 'Experimental: select the entire sensitive region, including surrounding margins. The export permanently burns the black rectangle into a 144 DPI image of this page and flattens every page. Check the exported PDF before sharing.'}</p><div className="crop-target" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);start.current=point(e);setCropRect(null)}} onPointerMove={e=>{if(!start.current)return;const b=point(e),a=start.current;setCropRect({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y)})}} onPointerUp={()=>{start.current=null}}><Thumbnail key={crop + cropPage.key} item={cropPage} send={send} large onReady={()=>setPreviewReady(true)}/>{crop === 'redact' && redactions.filter(mark=>mark.key===cropPage.key && mark.rotation===cropPage.rotation && mark.crop===JSON.stringify(cropPage.crop || null)).map((mark,i)=><div key={i} className="crop-rect" style={{left:`${mark.rect.x*100}%`,top:`${mark.rect.y*100}%`,width:`${mark.rect.width*100}%`,height:`${mark.rect.height*100}%`,background:'black'}}/>)}{cropRect&&<div className="crop-rect" style={{left:`${cropRect.x*100}%`,top:`${cropRect.y*100}%`,width:`${cropRect.width*100}%`,height:`${cropRect.height*100}%`}}/>}</div><div className="pdf-controls">{(['x','y','width','height'] as const).map(key=><label key={key}>{key} % <input type="number" min="0" max="100" value={Math.round((cropRect?.[key] ?? (key==='width'||key==='height'?1:0))*100)} onChange={e=>setCropRect({...{x:0,y:0,width:1,height:1},...cropRect,[key]:Number(e.target.value)/100})}/></label>)}<button disabled={busy || !previewReady} onClick={()=>crop === 'crop' ? applyCrop() : addRedaction()}>{crop === 'crop' ? 'Apply crop' : 'Add redaction'}</button><button onClick={()=>setCrop(null)}>Close</button>{crop === 'redact' && <><button disabled={!redactionHistory.length || busy} onClick={()=>{setRedactionFuture([...redactionFuture,redactions]);setRedactions(redactionHistory[redactionHistory.length-1]);setRedactionHistory(redactionHistory.slice(0,-1));setResult(null)}}>Undo redaction</button><button disabled={!redactionFuture.length || busy} onClick={()=>{setRedactionHistory([...redactionHistory,redactions]);setRedactions(redactionFuture[redactionFuture.length-1]);setRedactionFuture(redactionFuture.slice(0,-1));setResult(null)}}>Redo redaction</button><button disabled={!redactions.length || invalidRedactions || busy} onClick={()=>void run('redact-raster',{regions:redactions.map(mark=>({index:pages.findIndex(page=>page.key===mark.key),...mark.rect}))},'redacted.pdf')}>Prepare redacted PDF</button></>}</div><p>{crop === 'crop' ? 'Undo removes the crop.' : 'The new PDF contains only page images: selectable text, links, forms, annotations, bookmarks, and signatures are removed. Watermarks and page numbering are not applied.'}</p>{crop === 'redact' && <p>{redactions.length} regions marked.</p>}{crop === 'redact' && invalidRedactions && <p role="alert">A marked page was changed or deleted. Undo that page edit or undo its redaction before exporting.</p>}</section>}
      <section className="pdf-panel"><h2>Split document</h2><p>Ranges refer to the current page order. Each comma-separated range becomes a PDF in a ZIP.</p><div className="pdf-controls"><label>Page ranges <input value={ranges} onChange={e=>setRanges(e.target.value)} placeholder="1-3, 4-6"/></label><button disabled={busy} onClick={()=>void run('split',{ranges},'split-pages.zip')}>Split ranges</button><button disabled={busy} onClick={()=>void run('split',{individual:true},'individual-pages.zip')}>Split into individual pages</button></div></section>
      <section className="pdf-panel"><h2>Watermarks &amp; page numbers</h2><p>Applied when saving the arranged document. Built-in font supports Latin characters; rotated pages may need different placement.</p><div className="pdf-controls"><label>Text watermark <input value={text} maxLength={100} onChange={e=>setText(e.target.value)}/></label><label>Image watermark <input type="file" accept="image/png,image/jpeg" onChange={e=>setWatermark(e.target.files?.[0] || null)}/></label><label>Opacity <input type="number" min="0" max="100" value={opacity} onChange={e=>setOpacity(e.target.value)}/>%</label><label><input type="checkbox" checked={numbering} onChange={e=>setNumbering(e.target.checked)}/> Add page numbers</label><label>Start <input type="number" min="1" max="100000" value={numberStart} onChange={e=>setNumberStart(e.target.value)}/></label><label>Position <select value={numberPosition} onChange={e=>setNumberPosition(e.target.value as 'top'|'bottom')}><option value="bottom">Bottom</option><option value="top">Top</option></select></label></div></section>
      <section className="pdf-panel"><h2>Document metadata</h2><p>Known document information and indicators of attachments, forms, annotations, JavaScript and page metadata. Other hidden data may exist.</p>{metadata.map((m,i)=><details key={i}><summary>{files[i]?.name}</summary><dl>{Object.entries(m).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{typeof value==='boolean'?(value?'Present':'Not found'):value||'Not found'}</dd></div>)}</dl></details>)}<div className="pdf-controls"><button disabled={busy||files.length!==1} onClick={()=>void run('remove-metadata',{},'document-info-removed.pdf')}>Remove document info and catalog XMP</button><button disabled={busy} onClick={report}>Prepare local privacy report</button><button disabled={busy||!pages.length} onClick={()=>void run('sanitize-raster',{},'flattened-sanitized.pdf')}>Prepare flattened copy</button></div><p>This creates a copy of the original, without workspace edits. It removes only the document Info dictionary and catalog-level XMP; it is not complete metadata sanitization, and may invalidate signatures. Inspect the result before sharing. Reports contain file names and metadata.</p><p>Experimental flattened sanitization: the flattened copy renders the current arrangement to new page images without copying source document objects. It loses selectable text, links, forms, annotations and signatures; visual sensitive content remains. Password protection and unlocking are available in Protect; direct encrypted PDF editing is unavailable.</p></section>
      <section className="pdf-panel"><h2>Compare pages</h2><p>Align pages manually. The difference measure compares rendered pixels only, not document structure or text.</p><div className="pdf-controls"><label>Left page <select value={compareA} onChange={e=>{setCompareA(Number(e.target.value));setComparison('');setDiffUrl('')}}>{pages.map((_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label><label>Right page <select value={compareB} onChange={e=>{setCompareB(Number(e.target.value));setComparison('');setDiffUrl('')}}>{pages.map((_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label><button onClick={()=>void compare()} disabled={busy}>Measure visual difference</button></div><div className="pdf-compare">{pages[compareA]&&<Thumbnail item={pages[compareA]} send={send} large/>}{pages[compareB]&&<Thumbnail item={pages[compareB]} send={send} large/>}</div>{comparison&&<p role="status">{comparison}</p>}{diffUrl&&<div className="pdf-diff"><img src={diffUrl} alt="Visual differences highlighted in red"/><p>Differences highlighted in red</p></div>}</section>
      <section className="pdf-panel"><h2>Save or optimize</h2><p>Saving copies pages; document-level bookmarks, forms, signatures and other structures may not be preserved. Cropping does not securely remove content.</p><div className="pdf-controls"><button className="primary-button" disabled={busy||!pages.length} onClick={()=>void outputEdited()}>Save arranged PDF</button><button disabled={busy||files.length!==1} onClick={()=>void run('compress',{},'optimized.pdf')}>Optimize original losslessly</button></div><p>Lossless optimization rewrites the original without rasterization or image recompression and is offered only when the result is smaller. It does not include workspace edits and can invalidate signatures.</p><div className="pdf-controls"><label>Raster quality <select value={quality} onChange={e=>setQuality(e.target.value)}><option value="0.5">Small · 72 DPI</option><option value="0.7">Balanced · 108 DPI</option><option value="0.85">High · 144 DPI</option></select></label><button disabled={busy||files.length!==1} onClick={()=>void run('compress-raster',{quality:Number(quality)},'compressed.pdf')}>Compress original as images</button><button disabled={busy||!pages.length} onClick={()=>void outputEdited('compress-raster')}>Compress arranged PDF as images</button></div><p><strong>Lossy:</strong> rasterization removes selectable text, links, annotations, forms and other interactive features. Arranged compression includes page edits, watermark and numbering; it is offered only when smaller than the arranged PDF.</p>{result&&<div className="pdf-result" role="status"><span>Ready · {result.text}</span><a href={result.url} download={result.name}>Save {result.name}</a></div>}</section>
    </>}
  </section>
}
