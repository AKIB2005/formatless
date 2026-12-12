import { PDFiumLibrary } from '@hyzyla/pdfium'
import wasmUrl from '@hyzyla/pdfium/pdfium.wasm?url'
import { PDFDocument, PageSizes, StandardFonts, pushGraphicsState, popGraphicsState, rectangle, clip, endPath } from 'pdf-lib'
import { strToU8, zipSync } from 'fflate'
import { Parser } from 'htmlparser2'
import { imageSize } from 'image-size'

type Settings = Record<string, unknown>
const MiB = 1024 * 1024
const maxPages = 250
const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const extension = (file: File) => file.name.split('.').pop()?.toLowerCase() ?? ''

function numberSetting(settings: Settings, key: string, fallback: number, min: number, max: number) {
  const value = Number(settings[key] ?? fallback)
  if (!Number.isFinite(value) || value < min || value > max) throw new Error('Invalid setting: ' + key)
  return value
}

function checkPixels(w: number, h: number) {
  if (!(w >= 1 && h >= 1 && w <= 16384 && h <= 16384 && w * h <= 16_000_000))
    throw new Error('Image exceeds local rendering limits')
}

function zip(entries: Record<string, Uint8Array>, type: string) {
  return new Blob([new Uint8Array(zipSync(entries, { level: 0 }))], { type })
}

function docx(pages: string[]) {
  const escape = (s: string) => s.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const body = pages.map(page => page.split(/\r\n?|\n/).map(line =>
    '<w:p><w:r><w:t xml:space="preserve">' + escape(line) + '</w:t></w:r></w:p>').join('')
  ).join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
  return zip({
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '</w:body></w:document>'),
  }, docxMime)
}

async function fromPdf(file: File, output: string, settings: Settings) {
  const lib = await PDFiumLibrary.init({ wasmUrl })
  try {
    const doc = await lib.loadDocument(new Uint8Array(await file.arrayBuffer()))
    try {
      const count = doc.getPageCount()
      const first = numberSetting(settings, 'page', 1, 1, count)
      const last = settings.page == null ? count : first
      if (!Number.isInteger(first) || last - first + 1 > maxPages) throw new Error('Invalid or excessive page selection')
      const pages: string[] = []
      const images: Record<string, Uint8Array> = {}
      let total = 0
      for (let n = first; n <= last; n++) {
        const page = doc.getPage(n - 1)
        try {
          if (output === 'txt' || output === 'docx') {
            const text = page.getText()
            total += text.length
            if (total > MiB) throw new Error('Too much extracted text')
            pages.push(text)
          } else {
            const scale = numberSetting(settings, 'dpi', 144, 36, 300) / 72
            const size = page.getOriginalSize()
            checkPixels(Math.ceil(size.originalWidth * scale), Math.ceil(size.originalHeight * scale))
            const { width, height, data } = await page.render({ scale, colorSpace: 'RGBA' })
            const canvas = new OffscreenCanvas(width, height)
            const ctx = canvas.getContext('2d')
            if (!ctx) throw new Error('Canvas rendering unavailable')
            ctx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0)
            if (output === 'jpg') {
              ctx.globalCompositeOperation = 'destination-over'
              ctx.fillStyle = '#fff'
              ctx.fillRect(0, 0, width, height)
              ctx.globalCompositeOperation = 'source-over'
            }
            const blob = await canvas.convertToBlob({ type: output === 'png' ? 'image/png' : 'image/jpeg',
              quality: numberSetting(settings, 'quality', 0.9, 0, 1) })
            if (first === last) return blob
            total += blob.size
            if (total > 64 * MiB) throw new Error('Image archive exceeds 64 MiB')
            images['page-' + String(n).padStart(3, '0') + '.' + output] = new Uint8Array(await blob.arrayBuffer())
          }
        } finally { page.close() }
      }
      if (['txt','docx'].includes(output) && !pages.some(p => p.trim())) throw new Error('No selectable text was found. Scanned pages require OCR.')
      if (output === 'txt') return new Blob([pages.join('\n\f\n')], { type: 'text/plain;charset=utf-8' })
      if (output === 'docx') return docx(pages)
      return zip(images, 'application/zip')
    } finally { doc.destroy() }
  } finally { lib.destroy() }
}

export function htmlText(source: string) {
  const parts: string[] = []
  const hidden = new Set(['script', 'style', 'head', 'template'])
  const block = /^(p|br|div|section|article|h[1-6]|li|tr|hr)$/
  let depth = 0
  const parser = new Parser({
    onopentag(name) {
      if (hidden.has(name)) depth++
      if (!depth && block.test(name)) parts.push('\n')
    },
    onclosetag(name) {
      if (hidden.has(name)) depth--
      if (!depth && block.test(name)) parts.push('\n')
    },
    ontext(value) { if (!depth) parts.push(value.replace(/\s+/g, ' ')) },
  })
  parser.end(source)
  return parts.join('').replace(/ *\n[ \n]*/g, '\n').trim()
}

async function toPdf(files: File[], settings: Settings) {
  const pdf = await PDFDocument.create()
  const pageSize = String(settings.pageSize ?? 'A4').toLowerCase()
  if (!['a4', 'letter'].includes(pageSize)) throw new Error('Unsupported PDF page size')
  const [short, long] = pageSize === 'letter' ? PageSizes.Letter : PageSizes.A4
  const [width,height] = settings.orientation === 'Landscape' ? [long,short] : [short,long]
  const margin = numberSetting(settings, 'margin', 36, 0, 144)
  const area = width - 2 * margin
  const fontSize = numberSetting(settings, 'fontSize', 12, 6, 48)
  const family = settings.font === 'Times' ? 'serif' : settings.font === 'Courier' ? 'monospace' : 'sans-serif'
  const font = await pdf.embedFont(family === 'serif' ? StandardFonts.TimesRoman : family === 'monospace' ? StandardFonts.Courier : StandardFonts.Helvetica)
  let pixelTotal = 0
  for (const file of files) {
    const ext = extension(file)
    if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const size = imageSize(bytes)
      checkPixels(size.width, size.height)
      pixelTotal += size.width * size.height
      if (pixelTotal > 32_000_000) throw new Error('Too many image pixels in one conversion')
      if (size.type !== (ext === 'jpeg' ? 'jpg' : ext)) throw new Error('Image contents do not match the filename.')
      let encoded = bytes
      if (ext === 'webp') {
        const bitmap = await createImageBitmap(file)
        try {
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
          const ctx = canvas.getContext('2d')
          if (!ctx) throw new Error('Image decoder is unavailable.')
          ctx.drawImage(bitmap, 0, 0)
          encoded = new Uint8Array(await (await canvas.convertToBlob({type:'image/png'})).arrayBuffer())
        } finally { bitmap.close() }
      }
      const image = size.type === 'jpg' ? await pdf.embedJpg(encoded) : await pdf.embedPng(encoded)
      const areaHeight = height - 2 * margin
      const factor = (settings.placement === 'Fill' ? Math.max : Math.min)(area/image.width, areaHeight/image.height)
      const fit = image.scale(factor)
      const page = pdf.addPage([width,height])
      page.pushOperators(pushGraphicsState(),rectangle(margin,margin,area,areaHeight),clip(),endPath())
      page.drawImage(image, { ...fit, x: (width - fit.width) / 2, y: (height - fit.height) / 2 })
      page.pushOperators(popGraphicsState())
      continue
    }
    if (!['txt', 'html', 'htm'].includes(ext) || files.length !== 1) throw new Error('Expected one text document or PNG/JPEG images')
    if (file.size > MiB) throw new Error('Text input exceeds 1 MiB')
    const source = new TextDecoder(String(settings.encoding || 'utf-8'), {fatal:true}).decode(await file.arrayBuffer())
    const content = ext === 'txt' ? source : htmlText(source)
    if (!content.trim()) throw new Error('The document is empty or contains no convertible text.')
    let page = pdf.addPage([width, height])
    let y = height - margin - fontSize
    const canvas = new OffscreenCanvas(Math.ceil(area*2), Math.ceil(fontSize*3))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Text rendering is unavailable.')
    ctx.font = (fontSize*2) + 'px ' + family
    const glyphs = new Set(font.getCharacterSet())
    async function line(value: string) {
      if (y < margin) {
        if (pdf.getPageCount() >= maxPages) throw new Error('Document exceeds page limit')
        page = pdf.addPage([width, height])
        y = height - margin - fontSize
      }
      if (Array.from(value).every(c => glyphs.has(c.codePointAt(0)!))) {
        page.drawText(value, { font, size: fontSize, x: margin, y })
      } else {
        ctx!.clearRect(0,0,canvas.width,canvas.height)
        ctx!.fillText(value,0,fontSize*2,area*2)
        const png = await canvas.convertToBlob({type:'image/png'})
        const image = await pdf.embedPng(await png.arrayBuffer())
        page.drawImage(image,{x:margin,y:y+fontSize-canvas.height/2,width:area,height:canvas.height/2})
      }
      y -= fontSize * 1.3
    }
    for (const paragraph of content.replace(/\r\n?/g, '\n').replaceAll('\t', '    ').split('\n')) {
      let current = ''
      for (const char of paragraph) {
        const candidate = current + char
        const supported = Array.from(candidate).every(c => glyphs.has(c.codePointAt(0)!))
        const width = supported ? font.widthOfTextAtSize(candidate, fontSize) : ctx.measureText(candidate).width/2
        if (width > area && current) { await line(current); current = '' }
        current += char
      }
      await line(current)
    }
  }
  return new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' })
}

export async function runLocal(files: File[], output: string, settings: Settings): Promise<Blob> {
  if (!files.length || files.length > 64 || files.reduce((n, file) => n + file.size, 0) > 64 * MiB)
    throw new Error('Expected 1–64 files totaling at most 64 MiB')
  const format = output.toLowerCase().replace(/^jpeg$/, 'jpg')
  if (format === 'pdf') return toPdf(files, settings)
  if (files.length === 1 && extension(files[0]) === 'pdf' && ['txt', 'docx', 'png', 'jpg'].includes(format))
    return fromPdf(files[0], format, settings)
  throw new Error('Unsupported local conversion')
}
