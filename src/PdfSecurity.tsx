import { useEffect, useRef, useState } from 'react'
import './pdf-studio.css'

export default function PdfSecurity() {
  const [file,setFile]=useState<File|null>(null)
  const [action,setAction]=useState<'encrypt'|'decrypt'>('encrypt')
  const [password,setPassword]=useState('')
  const [owner,setOwner]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [result,setResult]=useState<{url:string;name:string}|null>(null)
  const worker=useRef<Worker|null>(null)
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  useEffect(()=>()=>{worker.current?.terminate();if(timer.current)clearTimeout(timer.current)},[])
  useEffect(()=>()=>{if(result)URL.revokeObjectURL(result.url)},[result])
  function cancel(){worker.current?.terminate();worker.current=null;if(timer.current)clearTimeout(timer.current);timer.current=null;setBusy(false);setPassword('');setOwner('')}
  function start(){
    if(!file || busy)return
    setError('');setResult(null);setBusy(true)
    const instance=new Worker(new URL('./pdf-security.worker.ts',import.meta.url),{type:'module'})
    worker.current=instance
    timer.current=setTimeout(()=>{cancel();setError('PDF processing timed out.')},120000)
    instance.onmessage=({data})=>{if(data.error)setError(data.error);else if(data.blob instanceof Blob)setResult({url:URL.createObjectURL(data.blob),name:file.name.replace(/\.pdf$/i,'')+(action==='encrypt'?'-protected.pdf':'-unlocked.pdf')});setBusy(false);setPassword('');setOwner('');instance.terminate();worker.current=null;if(timer.current)clearTimeout(timer.current);timer.current=null}
    instance.onerror=()=>{setError('The PDF security worker stopped unexpectedly.');cancel()}
    instance.postMessage({file,action,password,owner})
  }
  return <section className="pdf-workspace"><header className="pdf-heading"><div><h1>Protect PDF</h1><p>Add or remove PDF password encryption locally.</p></div></header><section className="pdf-panel"><div className="pdf-controls">
    <label>PDF <input type="file" accept=".pdf,application/pdf" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);setResult(null);setError('')}}/></label>
    <label>Action <select value={action} disabled={busy} onChange={e=>{setAction(e.target.value as 'encrypt'|'decrypt');setResult(null);setError('')}}><option value="encrypt">Add password</option><option value="decrypt">Remove password</option></select></label>
    <label>{action==='encrypt'?'Open password':'PDF password'} <input type="password" autoComplete="new-password" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
    {action==='encrypt' && <label>Owner password <input type="password" autoComplete="new-password" value={owner} disabled={busy} onChange={e=>setOwner(e.target.value)}/></label>}
    <button className="primary-button" disabled={!file||!password||(action==='encrypt'&&!owner)||busy} onClick={start}>{action==='encrypt'?'Protect PDF':'Unlock PDF'}</button>{busy&&<button onClick={cancel}>Cancel</button>}
    </div><p>Protection uses AES-256. Keep both passwords safe: Formatless cannot recover them. Unlocking creates an unencrypted copy, which can then be opened in PDF Studio. Processing can invalidate digital signatures. Files are limited to 64 MiB.</p>
    {busy&&<p role="status">Processing locally…</p>}{error&&<p role="alert" className="message error-message">{error}</p>}{result&&<div className="pdf-result"><a href={result.url} download={result.name}>Save {result.name}</a></div>}</section></section>
}
