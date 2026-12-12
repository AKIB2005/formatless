import createQpdf from '@neslinesli93/qpdf-wasm'
import wasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url'

type Qpdf = {FS:{writeFile:(path:string,data:Uint8Array)=>void;readFile:(path:string)=>Uint8Array};callMain:(args:string[])=>number}
self.onmessage=async ({data}:MessageEvent<{file:File;action:'encrypt'|'decrypt';password:string;owner:string}>)=>{
  try {
    const {file,action,password,owner}=data
    if(!file.size || file.size>64*1024*1024 || !/\.pdf$/i.test(file.name)) throw Error('Choose a PDF up to 64 MiB.')
    if(!password || password.length>127 || password.includes('\0') || (action==='encrypt' && (!owner || owner.length>127 || owner.includes('\0')))) throw Error('Enter nonempty passwords of at most 127 characters.')
    let messages:string[]=[]
    // This QPDF build binds directly to console rather than Emscripten's print hooks.
    // In particular, --show-encryption can print the supplied password.
    console.log=(message:unknown)=>{messages.push(String(message))}
    console.error=()=>{}
    const create=createQpdf as unknown as (options:Record<string,unknown>)=>Promise<Qpdf>
    const qpdf=await create({locateFile:()=>new URL(wasmUrl,self.location.href).href,print:(s:string)=>messages.push(s),printErr:()=>{}})
    qpdf.FS.writeFile('/input.pdf',new Uint8Array(await file.arrayBuffer()))
    const args=action==='encrypt' ? ['/input.pdf','--encrypt',password,owner,'256','--','/output.pdf'] : [`--password=${password}`,'--decrypt','/input.pdf','/output.pdf']
    const status=qpdf.callMain(args)
    if(status!==0) throw Error(action==='decrypt'?'Could not unlock the PDF. Check the password and file.':'Could not protect the PDF. It may already be encrypted or damaged.')
    messages=[]
    const verify=qpdf.callMain(action==='encrypt' ? [`--password=${password}`,'--show-encryption','/output.pdf'] : ['--check','/output.pdf'])
    if(verify!==0 || (action==='encrypt' && !messages.some(line=>line.includes('AESv3')))) throw Error('The generated PDF failed verification.')
    const bytes=qpdf.FS.readFile('/output.pdf')
    if(!bytes.length || bytes.length>64*1024*1024) throw Error('PDF output exceeds the 64 MiB limit.')
    self.postMessage({blob:new Blob([new Uint8Array(bytes)],{type:'application/pdf'})})
  } catch(error) {self.postMessage({error:error instanceof Error?error.message:String(error)})}
}
