import { createWorker, OEM } from 'tesseract.js'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import coreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import { PDFiumLibrary } from '@hyzyla/pdfium'
import wasmUrl from '@hyzyla/pdfium/pdfium.wasm?url'
import { PDFDocument, StandardFonts } from 'pdf-lib'

self.onmessage = async ({data}: MessageEvent<{file:File; output:'txt'|'pdf'}>) => {
  let recognizer: Awaited<ReturnType<typeof createWorker>> | undefined
  let library: Awaited<ReturnType<typeof PDFiumLibrary.init>> | undefined
  let document: Awaited<ReturnType<PDFiumLibrary['loadDocument']>> | undefined
  try {
    const {file,output} = data
    if (!file.size || file.size > 32*1024*1024 || !/\.(pdf|png|jpe?g|webp)$/i.test(file.name)) throw Error('Choose a PDF or image up to 32 MiB.')
    recognizer = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: new URL(workerUrl,self.location.href).href,
      corePath: new URL(coreUrl,self.location.href).href,
      langPath: new URL(import.meta.env.BASE_URL,self.location.origin).href.replace(/\/$/,''),
      workerBlobURL:false, cacheMethod:'none',
      logger: message => self.postMessage({status:message.status, progress:message.progress}),
    })
    const isPdf = /\.pdf$/i.test(file.name)
    if (isPdf) {
      library = await PDFiumLibrary.init({wasmUrl})
      document = await library.loadDocument(new Uint8Array(await file.arrayBuffer()))
    }
    const count = document?.getPageCount() ?? 1
    if (!count || count > 50) throw Error('OCR supports 1–50 pages per job.')
    const pdf = output === 'pdf' ? await PDFDocument.create() : undefined
    const font = pdf && await pdf.embedFont(StandardFonts.Helvetica)
    const glyphs = new Set(font?.getCharacterSet() ?? [])
    const text: string[] = []
    let outputSize = 0, skipped = 0
    for (let i=0; i<count; i++) {
      self.postMessage({status:'Recognizing',page:i+1,count,progress:0})
      let canvas: OffscreenCanvas
      let width: number, height: number
      if (document) {
        const page = document.getPage(i)
        try {
          const size = page.getOriginalSize()
          if (!(size.originalWidth>0 && size.originalHeight>0) || size.originalWidth*size.originalHeight*4 > 16_000_000) throw Error('A page exceeds the OCR rendering limit.')
          const image = await page.render({scale:2,colorSpace:'RGBA'})
          width=image.width; height=image.height
          canvas=new OffscreenCanvas(width,height)
          const ctx=canvas.getContext('2d')
          if (!ctx) throw Error('Image rendering is unavailable.')
          ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data),width,height),0,0)
        } finally {page.close()}
      } else {
        const image = await createImageBitmap(file)
        try {
          width=image.width; height=image.height
          if (!width || !height || width*height>16_000_000 || width>16384 || height>16384) throw Error('Image exceeds the OCR rendering limit.')
          canvas=new OffscreenCanvas(width,height)
          const ctx=canvas.getContext('2d')
          if (!ctx) throw Error('Image rendering is unavailable.')
          ctx.drawImage(image,0,0)
        } finally {image.close()}
      }
      const png=await canvas.convertToBlob({type:'image/png'})
      const result=await recognizer.recognize(png,{}, {text:true,tsv:true})
      text.push(result.data.text)
      if (pdf && font) {
        outputSize += png.size
        if (outputSize > 64*1024*1024) throw Error('OCR output exceeds 64 MiB.')
        const image=await pdf.embedPng(await png.arrayBuffer())
        const scale=isPdf ? 2 : 1
        const page=pdf.addPage([width/scale,height/scale])
        page.drawImage(image,{x:0,y:0,width:width/scale,height:height/scale})
        for (const line of (result.data.tsv || '').split('\n').slice(1)) {
          const fields=line.split('\t')
          if (fields.length<12 || fields[0]!=='5') continue
          const word=fields.slice(11).join('\t').trim()
          const [x,y,w,h]=fields.slice(6,10).map(Number)
          if (!word || ![x,y,w,h].every(Number.isFinite) || w<=0 || h<=0) continue
          if (!Array.from(word).every(c=>glyphs.has(c.codePointAt(0)!))) {skipped++;continue}
          const size=Math.min(h/scale, (w/scale)*1000/font.widthOfTextAtSize(word,1000))
          if (size>0 && Number.isFinite(size)) page.drawText(word,{x:x/scale,y:(height-y-h)/scale,size,font,opacity:0})
        }
      }
      self.postMessage({status:'Page complete',page:i+1,count,progress:1})
    }
    const bytes=pdf ? await pdf.save() : new TextEncoder().encode(text.join('\n\f\n'))
    if (bytes.length>64*1024*1024) throw Error('OCR output exceeds 64 MiB.')
    self.postMessage({blob:new Blob([new Uint8Array(bytes)],{type:pdf?'application/pdf':'text/plain;charset=utf-8'}),skipped})
  } catch (error) {self.postMessage({error:error instanceof Error ? error.message : String(error)})}
  finally {await recognizer?.terminate();document?.destroy();library?.destroy()}
}
