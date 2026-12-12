import { afterAll, beforeAll, expect, it } from 'vitest'
import { build, preview } from 'vite'
import { chromium } from '@playwright/test'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { unzipSync, strFromU8 } from 'fflate'
import { PDFDocument } from 'pdf-lib'

let dir, server, browser, page
const external = []
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'formatless-test-'))
  await build({ configFile: false, logLevel: 'error', build: {
    outDir: dir, rollupOptions: { input: resolve('src/local.ts'), preserveEntrySignatures: 'strict',
      output: { entryFileNames: 'client.js' } },
  } })
  await writeFile(join(dir, 'index.html'), '<!doctype html><title>Offline conversion test</title><script type="module">import {convertLocal} from "./client.js"; window.convertLocal=convertLocal</script>')
  server = await preview({ configFile: false, build: { outDir: dir }, preview: { host: '127.0.0.1', port: 0 } })
  const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  browser = await chromium.launch({ executablePath: process.env.LOCAL_CHROMIUM_PATH || (existsSync(edge) ? edge : undefined) })
  page = await browser.newPage()
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port
  await page.context().route('**/*', route => { if (route.request().url().startsWith(origin + '/')) return route.continue(); external.push(route.request().url()); return route.abort() })
  await page.goto(origin)
}, 60000)
afterAll(async () => {
  await browser?.close()
  if (server) await new Promise(resolve => {server.httpServer.close(resolve);server.httpServer.closeAllConnections()})
  if (dir) await rm(dir, { recursive: true, force: true })
}, 30000)

it('converts text and inert HTML to PDF, then extracts real TXT and DOCX content', async () => {
  const result = await page.evaluate(async () => {
    const { convertLocal } = window
    const convert = (file, out) => convertLocal([file], out, {}, new AbortController().signal)
    const output = []
    for (const [name, content] of [['a.txt', 'Hello & local'], ['a.html', '<script>bad()</script><img src="https://example.invalid/tracker"><p>Hello &amp; local</p>']]) {
      const pdf = new File([await convert(new File([content], name), 'pdf')], 'a.pdf')
      output.push({ text: await (await convert(pdf, 'txt')).text(),
        docx: Array.from(new Uint8Array(await (await convert(pdf, 'docx')).arrayBuffer())) })
    }
    return output
  })
  for (const item of result) {
    expect(item.text.trim()).toBe('Hello & local')
    expect(strFromU8(unzipSync(Uint8Array.from(item.docx))['word/document.xml'])).toContain('Hello &amp; local')
  }
  expect(external).toEqual([])
})

it('embeds ordered images and rasterizes selected or all pages', async () => {
  const result = await page.evaluate(async () => {
    const { convertLocal } = window
    const convert = (files, out, settings = {}) => convertLocal(files, out, settings, new AbortController().signal)
    const canvas = new OffscreenCanvas(20, 20)
    const ctx = canvas.getContext('2d')
    const files = []
    for (const [color, type, name] of [['red','image/png','a.png'], ['blue','image/jpeg','b.jpg']]) {
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 20, 20)
      files.push(new File([await canvas.convertToBlob({ type })], name))
    }
    const pdf = new File([await convert(files, 'pdf', { pageSize: 'Letter' })], 'images.pdf')
    const jpg = await convert([pdf], 'jpg', { page: 2, dpi: 72 })
    const bitmap = await createImageBitmap(jpg)
    ctx.drawImage(bitmap, 0, 0, 20, 20)
    return { color: [...ctx.getImageData(10, 10, 1, 1).data], width: bitmap.width, type: jpg.type,
      pdf: [...new Uint8Array(await pdf.arrayBuffer())],
      zip: [...new Uint8Array(await (await convert([pdf], 'png', { dpi: 36 })).arrayBuffer())] }
  })
  expect(result.color[2]).toBeGreaterThan(240)
  expect(result.color[0]).toBeLessThan(12)
  expect(result.width).toBe(612)
  expect(result.type).toBe('image/jpeg')
  expect((await PDFDocument.load(Uint8Array.from(result.pdf))).getPageCount()).toBe(2)
  const archive = unzipSync(Uint8Array.from(result.zip))
  expect(Object.keys(archive)).toEqual(['page-001.png', 'page-002.png'])
  expect([...archive['page-001.png'].slice(0, 4)]).toEqual([137, 80, 78, 71])
})

it('rejects an excessive batch and cancels an in-flight job', async () => {
  const errors = await page.evaluate(async () => {
    const { convertLocal } = window
    const controller = new AbortController()
    const files = [new File(['example'], 'example.txt')]
    const invalid = await convertLocal(Array(65).fill(files[0]), 'pdf', {}, controller.signal).catch(e => e.message)
    const pending = convertLocal(files, 'pdf', {}, controller.signal)
    controller.abort()
    return [invalid, await pending.catch(e => e.name)]
  })
  expect(errors[0]).toMatch(/64 files/)
  expect(errors[1]).toBe('AbortError')
})

it('decodes UTF-16 and renders a line outside the PDF standard font encoding', async () => {
  const result = await page.evaluate(async () => {
    const bytes = Uint16Array.from(Array.from('Unicode: Ω 中').map(c => c.charCodeAt(0)))
    const file = new File([bytes], 'unicode.txt')
    const output = await window.convertLocal([file], 'pdf', { encoding:'utf-16le', font:'Times' }, new AbortController().signal)
    return Array.from(new Uint8Array(await output.arrayBuffer()))
  })
  expect((await PDFDocument.load(Uint8Array.from(result))).getPageCount()).toBe(1)
})

it('rejects empty source documents instead of producing blank PDFs', async () => {
  const errors = await page.evaluate(async () => Promise.all(['empty.txt', 'empty.html'].map(async name => {
    try {
      await window.convertLocal([new File([''], name)], 'pdf', {}, new AbortController().signal)
      return 'converted'
    } catch (error) { return error.message }
  })))
  expect(errors.every(error => /empty/i.test(error))).toBe(true)
})

it('rejects corrupt, scanned and out-of-range PDF inputs', async () => {
  const blank = await PDFDocument.create()
  blank.addPage([200, 300])
  const bytes = [...await blank.save()]
  const errors = await page.evaluate(async bytes => {
    const convert = (file, output, settings = {}) => window.convertLocal([file], output, settings, new AbortController().signal)
    const pdf = new File([new Uint8Array(bytes)], 'blank.pdf')
    return Promise.all([
      convert(new File(['not a PDF'], 'bad.pdf'), 'txt'),
      convert(pdf, 'txt'),
      convert(pdf, 'png', {page:2}),
    ].map(p => p.then(()=>'converted', e=>e.message)))
  }, bytes)
  expect(errors[0]).not.toBe('converted')
  expect(errors[1]).toMatch(/OCR/i)
  expect(errors[2]).toMatch(/invalid/i)
})

it('renders transparent PDF backgrounds white in JPEG output', async () => {
  const pdf = await PDFDocument.create()
  pdf.addPage([100, 100])
  const pixel = await page.evaluate(async bytes => {
    const input = new File([new Uint8Array(bytes)], 'blank.pdf')
    const jpeg = await window.convertLocal([input], 'jpg', {dpi:72}, new AbortController().signal)
    const bitmap = await createImageBitmap(jpeg)
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')
    context.drawImage(bitmap, 0, 0)
    bitmap.close()
    return [...context.getImageData(50, 50, 1, 1).data]
  }, [...await pdf.save()])
  expect(pixel.slice(0, 3).every(value => value > 245)).toBe(true)
})

it('preserves page geometry and wraps long text across multiple pages', async () => {
  const bytes = await page.evaluate(async () => {
    const file = new File([('A line of synthetic text. '.repeat(18)+'\n').repeat(100)], 'long.txt')
    const blob = await window.convertLocal([file], 'pdf', {pageSize:'Letter',margin:48}, new AbortController().signal)
    return [...new Uint8Array(await blob.arrayBuffer())]
  })
  const pdf=await PDFDocument.load(Uint8Array.from(bytes))
  expect(pdf.getPageCount()).toBeGreaterThan(1)
  expect(pdf.getPage(0).getSize()).toEqual({width:612,height:792})
})

