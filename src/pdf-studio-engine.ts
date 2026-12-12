import { PDFArray, PDFDict, PDFDocument, PDFName, PDFObject, PDFRef, PDFStream, StandardFonts, degrees, rgb } from 'pdf-lib'
import { zipSync } from 'fflate'

export type PageEdit = { source: number; page: number; rotation: number; crop?: { x: number; y: number; width: number; height: number } }
export type Decoration = { text?: string; image?: Uint8Array; imageType?: 'png' | 'jpg'; opacity?: number; numbering?: boolean; start?: number; position?: 'bottom' | 'top' }
const MAX_BYTES = 64 * 1024 * 1024
const MAX_PAGES = 250

export function inspectMetadata(doc: PDFDocument) {
  const value=(fn:()=>unknown) => {try {const v=fn();return v instanceof Date ? v.toISOString() : typeof v==='string' ? v : ''}catch{return ''}}
  const names=doc.catalog.lookupMaybe(PDFName.of('Names'),PDFDict)
  const embeddedFiles=!!names?.has(PDFName.of('EmbeddedFiles')) || doc.catalog.has(PDFName.of('AF')) || doc.context.enumerateIndirectObjects().some(([,object])=>object instanceof PDFStream && object.dict.get(PDFName.of('Type'))===PDFName.of('EmbeddedFile'))
  return {title:value(()=>doc.getTitle()),author:value(()=>doc.getAuthor()),subject:value(()=>doc.getSubject()),keywords:value(()=>doc.getKeywords()),creator:value(()=>doc.getCreator()),producer:value(()=>doc.getProducer()),created:value(()=>doc.getCreationDate()),modified:value(()=>doc.getModificationDate()),catalogXmp:doc.catalog.has(PDFName.of('Metadata')),embeddedFiles,forms:doc.catalog.has(PDFName.of('AcroForm')),javascript:!!names?.has(PDFName.of('JavaScript')),annotations:doc.getPages().some(page=>(page.node.lookupMaybe(PDFName.of('Annots'),PDFArray)?.size() || 0)>0),pageMetadata:doc.getPages().some(page=>page.node.has(PDFName.of('Metadata')))}
}

/** Removes only the document Info dictionary and catalog-level XMP, not all possible metadata. */
export async function removeDocumentMetadata(bytes: Uint8Array) {
  const [doc]=await loadSources([bytes])
  const info=doc.context.trailerInfo.Info
  const metadata=doc.catalog.get(PDFName.of('Metadata'))
  // Deleting a shared indirect object could corrupt unrelated content. Fail closed.
  function references(target:PDFRef) {
    let count=0
    const seen=new Set<PDFObject>()
    const visit=(object:PDFObject) => {
      if(object instanceof PDFRef) {if(object.toString()===target.toString())count++;return}
      if(seen.has(object))return
      seen.add(object)
      if(object instanceof PDFStream)visit(object.dict)
      else if(object instanceof PDFDict)object.values().forEach(visit)
      else if(object instanceof PDFArray)for(let i=0;i<object.size();i++)visit(object.get(i))
    }
    doc.context.enumerateIndirectObjects().forEach(([,object])=>visit(object))
    return count
  }
  if(info instanceof PDFRef && references(info)>0) throw Error('Document info is shared with other objects and cannot be safely removed.')
  if(metadata instanceof PDFRef && references(metadata)>1) throw Error('Catalog XMP is shared with other objects and cannot be safely removed.')
  if (info instanceof PDFRef) doc.context.delete(info)
  doc.context.trailerInfo.Info=undefined
  doc.catalog.delete(PDFName.of('Metadata'))
  if (metadata instanceof PDFRef) doc.context.delete(metadata)
  const output=await doc.save({useObjectStreams:true,updateFieldAppearances:false})
  const [check]=await loadSources([output])
  const result=inspectMetadata(check)
  if ([result.title,result.author,result.subject,result.keywords,result.creator,result.producer,result.created,result.modified,result.catalogXmp].some(Boolean) || check.getPageCount()!==doc.getPageCount()) throw Error('Metadata removal could not be verified.')
  return output
}


export async function loadSources(inputs: Uint8Array[]) {
  if (!inputs.length || inputs.length > 16 || inputs.reduce((n, b) => n + b.length, 0) > MAX_BYTES) throw Error('Choose up to 16 PDFs totaling at most 64 MiB.')
  const docs: PDFDocument[] = []
  let count = 0
  for (const bytes of inputs) {
    if (bytes.length < 5 || new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw Error('A selected file is not a valid PDF.')
    let doc: PDFDocument
    try { doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true }) }
    catch { throw Error('Could not open a PDF. It may be damaged or encrypted.') }
    count += doc.getPageCount()
    if (!doc.getPageCount() || count > MAX_PAGES) throw Error('PDFs must contain 1–250 pages in total.')
    docs.push(doc)
  }
  return docs
}

export async function createEditedPdf(sources: PDFDocument[], edits: PageEdit[], decoration: Decoration = {}) {
  if (!edits.length || edits.length > MAX_PAGES) throw Error('Select at least one page.')
  // Keep the original catalog and page references when the complete document stays in order.
  // Reordering, splitting and merging still require page copying and may lose document structures.
  const preserve = sources.length === 1 && edits.length === sources[0].getPageCount() && edits.every((edit,i)=>edit.source===0 && edit.page===i)
  const pdf = preserve ? await PDFDocument.load(await sources[0].save({useObjectStreams:true,updateFieldAppearances:false}),{updateMetadata:false}) : await PDFDocument.create()
  const font = decoration.text || decoration.numbering ? await pdf.embedFont(StandardFonts.Helvetica) : undefined
  if (decoration.text && !Array.from(decoration.text).every(c => font!.getCharacterSet().includes(c.codePointAt(0)!))) throw Error('Watermark text must use characters supported by the built-in font.')
  const image = decoration.image ? await (decoration.imageType === 'jpg' ? pdf.embedJpg(decoration.image) : pdf.embedPng(decoration.image)) : undefined
  for (let index=0;index<edits.length;index++) {
    const edit=edits[index]
    const source = sources[edit.source]
    if (!source || !Number.isInteger(edit.page) || edit.page < 0 || edit.page >= source.getPageCount() || ![0,90,180,270].includes(edit.rotation)) throw Error('Invalid page selection.')
    const page = preserve ? pdf.getPage(index) : (await pdf.copyPages(source, [edit.page]))[0]
    if (!preserve) pdf.addPage(page)
    if (edit.crop) {
      const c = edit.crop
      if (![c.x,c.y,c.width,c.height].every(Number.isFinite) || c.x < 0 || c.y < 0 || c.width <= 0 || c.height <= 0 || c.x + c.width > 1.000001 || c.y + c.height > 1.000001) throw Error('Invalid crop selection.')
      const box = page.getCropBox()
      page.setCropBox(box.x + c.x * box.width, box.y + (1 - c.y - c.height) * box.height, c.width * box.width, c.height * box.height)
    }
    page.setRotation(degrees((page.getRotation().angle + edit.rotation) % 360))
    const box = page.getCropBox()
    if (decoration.text && font) {
      const size = Math.min(36, box.width / Math.max(1, decoration.text.length) * 1.6)
      const textWidth = font.widthOfTextAtSize(decoration.text, size)
      page.drawText(decoration.text, { x: box.x + (box.width-textWidth)/2, y: box.y + box.height/2, size, font, color: rgb(.35,.35,.35), opacity: decoration.opacity ?? .3 })
    }
    if (image) {
      const scale = Math.min(box.width * .45 / image.width, box.height * .3 / image.height)
      page.drawImage(image, { x: box.x + (box.width-image.width*scale)/2, y: box.y + (box.height-image.height*scale)/2, width: image.width*scale, height: image.height*scale, opacity: decoration.opacity ?? .3 })
    }
    if (decoration.numbering && font) {
      const label = String((decoration.start ?? 1) + index)
      page.drawText(label, { x: box.x + (box.width-font.widthOfTextAtSize(label, 10))/2, y: box.y + (decoration.position === 'top' ? box.height - 22 : 12), size: 10, font })
    }
  }
  const bytes = await pdf.save({ useObjectStreams: true })
  if (bytes.length > MAX_BYTES) throw Error('Generated PDF exceeds the 64 MiB output limit.')
  const verified = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true })
  if (verified.getPageCount() !== edits.length) throw Error('Generated PDF failed validation.')
  return bytes
}

export function parseRanges(input: string, count: number): number[][] {
  if (!input.trim()) throw Error('Enter page ranges, for example 1-3, 4-6.')
  return input.split(',').map(part => {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
    if (!match) throw Error('Use comma-separated pages or ranges, such as 1-3, 4-6.')
    const first = Number(match[1]), last = Number(match[2] || match[1])
    if (first < 1 || last < first || last > count) throw Error('Page ranges must be within the document.')
    return Array.from({length:last-first+1}, (_, i) => first+i-1)
  })
}

export async function splitPdf(sources: PDFDocument[], edits: PageEdit[], ranges: number[][]) {
  if (!ranges.length || ranges.length > MAX_PAGES || ranges.reduce((n, r) => n + r.length, 0) > MAX_PAGES) throw Error('Split output is limited to 250 pages in total.')
  const entries: Record<string, Uint8Array> = {}
  let total = 0
  for (let i = 0; i < ranges.length; i++) {
    if (!ranges[i].length || ranges[i].some(n => !Number.isInteger(n) || n < 0 || n >= edits.length)) throw Error('Invalid split range.')
    entries[`part-${String(i+1).padStart(3,'0')}.pdf`] = await createEditedPdf(sources, ranges[i].map(n => edits[n]))
    total += entries[`part-${String(i+1).padStart(3,'0')}.pdf`].length
    if (total > MAX_BYTES) throw Error('Split output exceeds the 64 MiB limit.')
  }
  return zipSync(entries, {level:0})
}
