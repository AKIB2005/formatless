import { PDFiumLibrary } from '@hyzyla/pdfium'
import wasmUrl from '@hyzyla/pdfium/pdfium.wasm?url'
import { createEditedPdf, inspectMetadata, removeDocumentMetadata, loadSources, parseRanges, splitPdf, type PageEdit, type Decoration } from './pdf-studio-engine'
import { PDFDocument } from 'pdf-lib'

let sources: Awaited<ReturnType<typeof loadSources>> = []
let originals: Uint8Array[] = []
let engine: Awaited<ReturnType<typeof PDFiumLibrary.init>> | undefined
let renderDocs: Awaited<ReturnType<PDFiumLibrary['loadDocument']>>[] = []
let chain = Promise.resolve()
async function render(edit: PageEdit, max = 320) {
  let doc = renderDocs[edit.source], temporary = false
  if (!doc || edit.page < 0 || edit.page >= doc.getPageCount()) throw Error('Invalid preview page.')
  if (edit.rotation || edit.crop) {doc = await engine!.loadDocument(await createEditedPdf(sources,[edit])); temporary = true}
  const page = doc.getPage(temporary ? 0 : edit.page)
  try {
    const {originalWidth:w, originalHeight:h} = page.getOriginalSize()
    if (!(w > 0 && h > 0 && Number.isFinite(w+h))) throw Error('Invalid page dimensions.')
    const scale = Math.min(1, max / Math.max(w,h))
    if (Math.min(w,h)*scale < 1) throw Error('Page is too narrow to preview.')
    return {...await page.render({scale, colorSpace:'RGBA'}), originalWidth:w, originalHeight:h}
  } finally { page.close(); if (temporary) doc.destroy() }
}
self.onmessage = ({data}: MessageEvent) => {
  chain = chain.then(async () => {
    const {id, action} = data
    try {
      if (action === 'open') {
        const files: File[] = data.files
        if (!files.length || files.length > 16 || files.some(f => !f.size) || files.reduce((n,f) => n+f.size,0) > 64*1024*1024) throw Error('Choose up to 16 nonempty PDFs totaling at most 64 MiB.')
        originals = await Promise.all(files.map(async f => new Uint8Array(await f.arrayBuffer())))
        sources = await loadSources(originals)
        engine = await PDFiumLibrary.init({wasmUrl})
        for (const bytes of originals) renderDocs.push(await engine.loadDocument(bytes))
        self.postMessage({id, counts:sources.map(d => d.getPageCount()), rotations:sources.map(d => d.getPages().map(p => p.getRotation().angle)), metadata:sources.map(inspectMetadata)})
      } else if (action === 'thumbnail') {
        const rendered = await render(data.item, data.max || 320)
        const canvas = new OffscreenCanvas(rendered.width, rendered.height)
        const ctx = canvas.getContext('2d')
        if (!ctx) throw Error('Preview is unavailable.')
        ctx.putImageData(new ImageData(new Uint8ClampedArray(rendered.data), rendered.width, rendered.height), 0, 0)
        self.postMessage({id, blob:await canvas.convertToBlob({type:'image/png'})})
      } else if (action === 'compare') {
        const a = await render(data.a, 600), b = await render(data.b, 600)
        if (a.width !== b.width || a.height !== b.height || Math.abs(a.originalWidth-b.originalWidth)>.5 || Math.abs(a.originalHeight-b.originalHeight)>.5) throw Error('Visual difference requires pages with matching dimensions and orientation.')
        let different = 0
        const pixels = a.width*a.height
        const diff = new Uint8ClampedArray(a.data.length)
        for (let i=0; i<a.data.length; i+=4) {
          const changed = Math.max(Math.abs(a.data[i]-b.data[i]),Math.abs(a.data[i+1]-b.data[i+1]),Math.abs(a.data[i+2]-b.data[i+2])) > 16
          if (changed) different++
          diff[i]=changed?220:240;diff[i+1]=changed?45:240;diff[i+2]=changed?30:240;diff[i+3]=255
        }
        const canvas=new OffscreenCanvas(a.width,a.height), ctx=canvas.getContext('2d')
        if (!ctx) throw Error('Difference preview is unavailable.')
        ctx.putImageData(new ImageData(diff,a.width,a.height),0,0)
        self.postMessage({id, difference:different/pixels, blob:await canvas.convertToBlob({type:'image/png'})})
      } else if (action === 'save') {
        const bytes = await createEditedPdf(sources, data.pages as PageEdit[], data.decoration as Decoration)
        self.postMessage({id, blob:new Blob([new Uint8Array(bytes)],{type:'application/pdf'})})
      } else if (action === 'remove-metadata') {
        if(sources.length!==1)throw Error('Choose a single original PDF to remove document metadata.')
        const bytes=await removeDocumentMetadata(originals[0])
        self.postMessage({id,blob:new Blob([new Uint8Array(bytes)],{type:'application/pdf'})})
      } else if (action === 'split') {
        const pages = data.pages as PageEdit[]
        const ranges = data.individual ? pages.map((_, i) => [i]) : parseRanges(data.ranges, pages.length)
        const bytes = await splitPdf(sources,pages,ranges)
        self.postMessage({id, blob:new Blob([new Uint8Array(bytes)],{type:'application/zip'})})
      } else if (action === 'compress') {
        if (sources.length !== 1) throw Error('Lossless optimization accepts one original PDF at a time.')
        const bytes = await sources[0].save({useObjectStreams:true, updateFieldAppearances:false})
        const checked = await loadSources([bytes])
        if (checked[0].getPageCount() !== sources[0].getPageCount()) throw Error('Optimized PDF failed validation.')
        if (bytes.length >= originals[0].length) throw Error('Lossless optimization did not reduce this PDF. No output was created.')
        self.postMessage({id, blob:new Blob([new Uint8Array(bytes)],{type:'application/pdf'}), before:originals[0].length})
      } else if (action === 'redact-raster' || action === 'sanitize-raster') {
        const edits = data.pages as PageEdit[]
        const regions = (action === 'sanitize-raster' ? [] : data.regions) as {index:number; x:number; y:number; width:number; height:number}[]
        if (!Array.isArray(regions) || (action === 'redact-raster' && !regions.length) || regions.length > 500 || regions.some(rect =>
          !Number.isInteger(rect.index) || rect.index < 0 || rect.index >= edits.length ||
          ![rect.x,rect.y,rect.width,rect.height].every(Number.isFinite) || rect.x < 0 || rect.y < 0 ||
          rect.width < .02 || rect.height < .02 || rect.x + rect.width > 1 || rect.y + rect.height > 1))
          throw Error('Choose valid redaction rectangles within the pages.')
        const working = await createEditedPdf(sources, edits)
        const doc = await engine!.loadDocument(working)
        const pdf = await PDFDocument.create()
        let total = 0
        try {
          for (let n = 0; n < doc.getPageCount(); n++) {
            const page = doc.getPage(n)
            try {
              const {originalWidth:w, originalHeight:h} = page.getOriginalSize()
              const scale = 2
              if (!(w > 0 && h > 0 && Number.isFinite(w+h)) || w*h*scale*scale > 16_000_000)
                throw Error('A page exceeds redaction rendering limits.')
              const rendered = await page.render({scale,colorSpace:'RGBA'})
              const canvas = new OffscreenCanvas(rendered.width, rendered.height)
              const ctx = canvas.getContext('2d')
              if (!ctx) throw Error('Redaction rendering is unavailable.')
              ctx.putImageData(new ImageData(new Uint8ClampedArray(rendered.data),rendered.width,rendered.height),0,0)
              for (const rect of regions.filter(region => region.index === n)) {
                const x = Math.max(0, Math.floor(rect.x * rendered.width) - 2)
                const y = Math.max(0, Math.floor(rect.y * rendered.height) - 2)
                const right = Math.min(rendered.width, Math.ceil((rect.x + rect.width) * rendered.width) + 2)
                const bottom = Math.min(rendered.height, Math.ceil((rect.y + rect.height) * rendered.height) + 2)
                ctx.fillStyle = '#000'
                ctx.fillRect(x,y,right-x,bottom-y)
              }
              const png = await canvas.convertToBlob({type:'image/png'})
              total += png.size
              if (total > 64 * 1024 * 1024) throw Error('Redacted images exceed the 64 MiB output limit.')
              const image = await pdf.embedPng(await png.arrayBuffer())
              const output = pdf.addPage([rendered.width/scale, rendered.height/scale])
              output.drawImage(image,{x:0,y:0,width:output.getWidth(),height:output.getHeight()})
            } finally { page.close() }
          }
          const bytes = await pdf.save({useObjectStreams:true})
          if (bytes.length > 64 * 1024 * 1024) throw Error('Redacted PDF exceeds the 64 MiB output limit.')
          const checked = await loadSources([bytes])
          if (checked[0].getPageCount() !== edits.length) throw Error('Redacted PDF failed validation.')
          const inspected=inspectMetadata(checked[0])
          if (inspected.embeddedFiles || inspected.javascript || inspected.forms || inspected.catalogXmp || inspected.pageMetadata || inspected.annotations) throw Error('Flattened PDF failed sanitization validation.')
          self.postMessage({id,blob:new Blob([new Uint8Array(bytes)],{type:'application/pdf'})})
        } finally { doc.destroy() }
      } else if (action === 'compress-raster') {
        if (!data.edited && sources.length !== 1) throw Error('Raster compression of the original accepts one PDF at a time.')
        const quality = Number(data.quality)
        if (![.5,.7,.85].includes(quality)) throw Error('Invalid compression quality.')
        const working = data.edited ? await createEditedPdf(sources,data.pages as PageEdit[],data.decoration as Decoration) : originals[0]
        const pdf=await PDFDocument.create(), doc=data.edited ? await engine!.loadDocument(working) : renderDocs[0], scale=quality===.5?1:quality===.7?1.5:2
        try {
        for(let n=0;n<doc.getPageCount();n++) {
          const page=doc.getPage(n)
          try {
            const {originalWidth:w,originalHeight:h}=page.getOriginalSize()
            if (!(w>0 && h>0 && Number.isFinite(w+h)) || w*h*scale*scale>16_000_000) throw Error('A page exceeds raster compression limits.')
            const result=await page.render({scale,colorSpace:'RGBA'})
            const canvas=new OffscreenCanvas(result.width,result.height), ctx=canvas.getContext('2d')
            if (!ctx) throw Error('Image encoding is unavailable.')
            const rgba=new Uint8ClampedArray(result.data)
            for(let i=0;i<rgba.length;i+=4) {const alpha=rgba[i+3]/255;rgba[i]=rgba[i]*alpha+255*(1-alpha);rgba[i+1]=rgba[i+1]*alpha+255*(1-alpha);rgba[i+2]=rgba[i+2]*alpha+255*(1-alpha);rgba[i+3]=255}
            ctx.putImageData(new ImageData(rgba,result.width,result.height),0,0)
            const image=await pdf.embedJpg(await (await canvas.convertToBlob({type:'image/jpeg',quality})).arrayBuffer())
            const output=pdf.addPage([result.width/scale,result.height/scale]);output.drawImage(image,{x:0,y:0,width:output.getWidth(),height:output.getHeight()})
          } finally {page.close()}
        }
        const bytes=await pdf.save({useObjectStreams:true})
        const checked=await loadSources([bytes])
        if (checked[0].getPageCount()!==doc.getPageCount()) throw Error('Compressed PDF failed validation.')
        if (bytes.length>=working.length) throw Error('Raster compression did not reduce this PDF. No output was created.')
        self.postMessage({id,blob:new Blob([new Uint8Array(bytes)],{type:'application/pdf'}),before:working.length})
        } finally {if(data.edited) doc.destroy()}
      }
    } catch (error) { self.postMessage({id, error:error instanceof Error ? error.message : String(error)}) }
  })
}
