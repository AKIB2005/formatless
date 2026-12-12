import { useEffect, useRef, useState } from 'react'
import './pdf-studio.css'

export default function Ocr() {
  const worker=useRef<Worker|null>(null)
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const [file,setFile]=useState<File|null>(null)
  const [format,setFormat]=useState<'txt'|'pdf'>('txt')
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [error,setError]=useState('')
  const [result,setResult]=useState<{url:string;name:string}|null>(null)
  useEffect(()=>()=>{worker.current?.terminate();if(timer.current)clearTimeout(timer.current)},[])
  useEffect(()=>()=>{if(result)URL.revokeObjectURL(result.url)},[result])
  function cancel() {worker.current?.terminate();worker.current=null;if(timer.current)clearTimeout(timer.current);timer.current=null;setBusy(false);setStatus('Recognition cancelled.')}
  function start() {
    if(!file || busy)return
    setResult(null);setError('');setStatus('Loading the local English recognition engine…');setBusy(true)
    const instance=new Worker(new URL('./ocr.worker.ts',import.meta.url),{type:'module'})
    worker.current=instance
    timer.current=setTimeout(()=>{instance.terminate();worker.current=null;timer.current=null;setBusy(false);setError('Recognition timed out. Try a smaller document.')},300000)
    instance.onmessage=({data})=>{
      if(data.error) {setError(data.error);setBusy(false);instance.terminate();worker.current=null;if(timer.current)clearTimeout(timer.current);timer.current=null}
      else if(data.blob instanceof Blob) {
        setResult({url:URL.createObjectURL(data.blob),name:file.name.replace(/\.[^.]+$/,'')+'-ocr.'+format})
        setStatus(data.skipped ? `Finished. ${data.skipped} words could not be added to the searchable layer.` : 'Recognition complete.')
        setBusy(false);instance.terminate();worker.current=null;if(timer.current)clearTimeout(timer.current);timer.current=null
      } else if(data.page) setStatus(`Page ${data.page} of ${data.count}: ${data.status}${data.progress===1?'':'…'}`)
    }
    instance.onerror=()=>{setError('The OCR worker stopped unexpectedly.');setBusy(false);instance.terminate();worker.current=null;if(timer.current)clearTimeout(timer.current);timer.current=null}
    instance.postMessage({file,output:format})
  }
  return <section className="pdf-workspace"><header className="pdf-heading"><div><h1>Local OCR</h1><p>Experimental · Recognize English text in an image or scanned PDF on this device.</p></div></header>
    <section className="pdf-panel"><div className="pdf-controls"><label>Image or PDF <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);setResult(null);setError('');setStatus('')}}/></label><label>Output <select value={format} disabled={busy} onChange={e=>{setFormat(e.target.value as 'txt'|'pdf');setResult(null)}}><option value="txt">Text</option><option value="pdf">Searchable PDF</option></select></label><button className="primary-button" disabled={!file||busy} onClick={start}>Recognize text</button>{busy&&<button onClick={cancel}>Cancel recognition</button>}</div>
    <p>English only · up to 32 MiB and 50 PDF pages. Searchable PDF output rasterizes the source and adds an invisible approximate text layer; links, forms, selectable source text and document metadata are not preserved. Check recognition and placement before relying on the result.</p>
    {status&&<p role="status">{status}</p>}{error&&<p role="alert" className="message error-message">{error}</p>}{result&&<div className="pdf-result"><a href={result.url} download={result.name}>Save {result.name}</a></div>}</section>
  </section>
}
