import { useEffect, useRef, useState } from 'react'
import { convertLocal } from './local'
import { compatible, routes, selectEngine, workerSupported } from './studio-routes'
import './batch.css'

type Status = 'queued'|'processing'|'complete'|'failed'|'cancelled'
type Job = {id:number;file:File;status:Status;name?:string;blob?:Blob;error?:string}
type Preset = {first:string;second:string;pattern:string}
const key='formatless-batch-preset'
const formats=['pdf','txt','docx','png','jpg']
function Link({blob,name}:{blob:Blob;name:string}) {
  const [url,setUrl]=useState('')
  useEffect(()=>{const value=URL.createObjectURL(blob);setUrl(value);return()=>URL.revokeObjectURL(value)},[blob])
  return <a href={url} download={name}>Save {name}</a>
}
export default function BatchConvert() {
  const [jobs,setJobs]=useState<Job[]>([])
  const [first,setFirst]=useState('pdf')
  const [second,setSecond]=useState('')
  const [pattern,setPattern]=useState('{name}-converted')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [presetNotice,setPresetNotice]=useState('')
  const [archive,setArchive]=useState<Blob|null>(null)
  const active=useRef<AbortController|null>(null)
  const cancelArchive=useRef<(() => void)|null>(null)
  const cancelled=useRef(new Set<number>())
  const mounted=useRef(true)
  const nextId=useRef(0)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;active.current?.abort();cancelArchive.current?.()}},[])
  function add(files:File[]) {
    if(!files.length||busy)return
    if(!workerSupported()) {setError('This browser does not support the local conversion worker.');return}
    if(files.length>64 || files.some(f=>!f.size) || files.reduce((n,f)=>n+f.size,0)>64*1048576) {setError('Choose 1–64 nonempty files totaling at most 64 MiB.');return}
    if(files.some(f=>!compatible(f.name).some(r=>r.engine==='worker'))) {setError('Every file must have a locally supported non-Office route.');return}
    cancelled.current.clear();setArchive(null);setError('');setJobs(files.map(file=>({id:++nextId.current,file,status:'queued'})))
  }
  function update(id:number,change:Partial<Job>) {if(mounted.current)setJobs(current=>current.map(j=>j.id===id?{...j,...change}:j))}
  async function process(list:Job[]) {
    if(busy || !list.length)return
    if (!pattern.trim() || /[<>:"/\\|?*]/.test(pattern)) {setError('Use a filename pattern without reserved filename characters.');return}
    setBusy(true);setError('');setArchive(null)
    let outputBytes=jobs.filter(j=>j.status==='complete' && !list.some(item=>item.id===j.id)).reduce((n,j)=>n+(j.blob?.size||0),0)
    for(const job of list) {
      if(!mounted.current)break
      if(cancelled.current.has(job.id)) {update(job.id,{status:'cancelled'});continue}
      const controller=new AbortController();active.current=controller
      update(job.id,{status:'processing',blob:undefined,error:undefined})
      try {
        let file=job.file, blob:Blob|undefined
        for(const output of [first,second].filter(Boolean)) {
          if (selectEngine(file.name,output,workerSupported(),{available:false,routes:[]})!=='worker') throw Error(`No local ${file.name.split('.').pop()?.toUpperCase()} to ${output.toUpperCase()} route.`)
          blob=await convertLocal([file],output,{},controller.signal)
          controller.signal.throwIfAborted()
          if (blob.type==='application/zip' && output===first && second) throw Error('A multi-page image ZIP cannot be used as a pipeline input.')
          const ext=blob.type==='application/zip'?'zip':output
          file=new File([blob],`intermediate.${ext}`,{type:blob.type})
        }
        if(!blob)throw Error('No output was generated.')
        if(outputBytes+blob.size>64*1048576) throw Error('Batch output limit of 64 MiB reached. Save or clear results before processing more.')
        const ext=blob.type==='application/zip'?'zip':second || first
        const stem=job.file.name.replace(/\.[^.]+$/,'')
        const base=pattern.replaceAll('{name}',stem).replaceAll('{index}',String(job.id)).replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().replace(/^\.+|[. ]+$/g,'')
        if(!base)throw Error('The filename pattern produced an empty name.')
        outputBytes+=blob.size
        update(job.id,{status:'complete',blob,name:`${base}.${ext}`})
      } catch(e) {update(job.id,{status:controller.signal.aborted?'cancelled':'failed',error:controller.signal.aborted?undefined:e instanceof Error?e.message:String(e)})}
      finally {active.current=null}
    }
    if(mounted.current)setBusy(false)
  }
  function cancel(job:Job) {cancelled.current.add(job.id);if(job.status==='processing')active.current?.abort();else update(job.id,{status:'cancelled'});setArchive(null)}
  function cancelQueue() {
    for (const job of jobs) if (job.status==='queued' || job.status==='processing') cancelled.current.add(job.id)
    active.current?.abort()
    setJobs(current=>current.map(job=>job.status==='queued'?{...job,status:'cancelled'}:job))
    setArchive(null)
  }
  function retry(job:Job) {cancelled.current.delete(job.id);void process([job])}
  async function zip() {
    const done=jobs.filter(j=>j.status==='complete' && j.blob && j.name)
    if(!done.length)return
    setBusy(true);setError('')
    try {
      if(done.reduce((n,j)=>n+j.blob!.size,0)>64*1048576) throw Error('Batch outputs exceed the 64 MiB ZIP limit.')
      const {zip:makeZip}=await import('fflate')
      const entries:Record<string,Uint8Array>={}
      const names=new Set<string>()
      for(const j of done) {
        let name=j.name!, n=2
        while(names.has(name.toLowerCase())) {const dot=j.name!.lastIndexOf('.');name=`${j.name!.slice(0,dot)}-${n++}${j.name!.slice(dot)}`}
        names.add(name.toLowerCase())
        entries[name]=new Uint8Array(await j.blob!.arrayBuffer())
      }
      if (!mounted.current) return
      const bytes=await new Promise<Uint8Array>((resolve,reject)=>{
        cancelArchive.current=makeZip(entries,{level:0},(error,data)=>error?reject(error):resolve(data))
      })
      if (mounted.current) setArchive(new Blob([new Uint8Array(bytes)],{type:'application/zip'}))
    } catch(e){if(mounted.current)setError(e instanceof Error?e.message:String(e))}finally{cancelArchive.current=null;if(mounted.current)setBusy(false)}
  }
  function savePreset(){try{localStorage.setItem(key,JSON.stringify({first,second,pattern}));setPresetNotice('Preset saved on this device; no documents are saved.')}catch{setError('Could not save the preset on this device.')}}
  function loadPreset(){try{const p=JSON.parse(localStorage.getItem(key)||'null') as Preset|null;if(!p || !formats.includes(p.first) || (p.second!==''&&!formats.includes(p.second)) || typeof p.pattern!=='string')throw Error();setFirst(p.first);setSecond(p.second);setPattern(p.pattern);setPresetNotice('Preset loaded.')}catch{setError('No valid preset is saved.')}}
  return <section className="batch-workspace"><header><h1>Batch conversion</h1><p>Run local conversions one file at a time. Originals are never changed.</p></header>
    <label className="secondary batch-picker">Choose files<input type="file" hidden multiple accept={[...new Set(routes.filter(route=>route.engine==='worker').flatMap(route=>route.inputs))].map(x=>'.'+x).join(',')} onChange={e=>{add(Array.from(e.target.files||[]));e.target.value=''}}/></label>
    <div className="batch-settings"><label>Convert to <select value={first} disabled={busy} onChange={e=>setFirst(e.target.value)}>{formats.map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label><label>Then convert to <select value={second} disabled={busy} onChange={e=>setSecond(e.target.value)}><option value="">No second step</option>{formats.map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label><label>Filename pattern <input value={pattern} disabled={busy} maxLength={120} onChange={e=>setPattern(e.target.value)}/></label><button disabled={busy} onClick={savePreset}>Save preset</button><button disabled={busy} onClick={loadPreset}>Load preset</button></div>
    <p>Use {'{name}'} for the original name and {'{index}'} for a unique number. Unsupported steps fail individually. Multiple image pages may produce ZIPs and cannot feed another step. Office routes remain unavailable.</p>
    {presetNotice&&<p role="status">{presetNotice}</p>}{error&&<p className="message error-message" role="alert">{error}</p>}
    <div className="batch-actions"><button className="primary-button" disabled={busy||!jobs.some(j=>j.status==='queued')} onClick={()=>void process(jobs.filter(j=>j.status==='queued'))}>Start queue</button><button disabled={!busy||!jobs.some(j=>j.status==='queued'||j.status==='processing')} onClick={cancelQueue}>Cancel queue</button><button disabled={busy||!jobs.some(j=>j.status==='complete')} onClick={()=>void zip()}>Prepare ZIP</button><button disabled={busy||!jobs.length} onClick={()=>{setJobs([]);setArchive(null)}}>Clear queue</button>{archive&&<Link blob={archive} name="formatless-batch.zip"/>}</div>
    <ol className="batch-list">{jobs.map(j=><li key={j.id}><div><strong>{j.file.name}</strong><span aria-live="polite">{j.status}{j.error?`: ${j.error}`:''}</span></div>{(j.status==='queued'||j.status==='processing')&&<button onClick={()=>cancel(j)}>Cancel</button>}{(j.status==='failed'||j.status==='cancelled')&&<button disabled={busy} onClick={()=>retry(j)}>Retry</button>}{j.blob&&j.name&&<Link blob={j.blob} name={j.name}/>}</li>)}</ol>
  </section>
}
