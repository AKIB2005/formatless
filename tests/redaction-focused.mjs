// Exercise the UI and real worker against synthetic input: node tests/redaction-focused.mjs
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { createServer, preview } from 'vite'

const production = process.env.FORMATLESS_PREVIEW === '1'
const server = production ? await preview({preview:{host:'127.0.0.1',port:0}}) : await createServer({server:{host:'127.0.0.1',port:0}})
if (!production) await server.listen()
const origin = `http://127.0.0.1:${server.httpServer.address().port}`
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
let browser
try {
  browser = await chromium.launch({executablePath:process.env.LOCAL_CHROMIUM_PATH || (existsSync(edge) ? edge : undefined)})
  const page = await browser.newPage()
  page.setDefaultTimeout(30000)
  const source = await PDFDocument.create()
  source.setTitle('Synthetic secret metadata')
  await source.attach(new TextEncoder().encode('Synthetic attachment secret'),'secret.txt',{mimeType:'text/plain'})
  const font = await source.embedFont(StandardFonts.Helvetica)
  const blue=await page.evaluate(async()=>{const canvas=new OffscreenCanvas(20,20),ctx=canvas.getContext('2d');ctx.fillStyle='blue';ctx.fillRect(0,0,20,20);return [...new Uint8Array(await (await canvas.convertToBlob({type:'image/png'})).arrayBuffer())]})
  const sensitiveImage=await source.embedPng(Uint8Array.from(blue))
  for (let n=0;n<2;n++) {const sheet=source.addPage([200,200]);sheet.drawText('Synthetic secret text', {x:30,y:150,font,size:12});if(n===1)sheet.drawImage(sensitiveImage,{x:20,y:155,width:20,height:20})}
  await page.goto(origin)
  await page.getByRole('button',{name:'PDF Studio'}).click()
  const input = page.locator('.pdf-open input')
  await input.setInputFiles({name:'synthetic.pdf',mimeType:'application/pdf',buffer:Buffer.from(await source.save())})
  await page.getByText('2 pages',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Prepare flattened copy'}).click()
  const sanitized=page.getByRole('link',{name:'Save flattened-sanitized.pdf'});await sanitized.waitFor()
  const [sanitizedDownload]=await Promise.all([page.waitForEvent('download'),sanitized.click()])
  const sanitizedDoc=await PDFDocument.load(await readFile(await sanitizedDownload.path()),{updateMetadata:false})
  assert.notEqual(sanitizedDoc.getTitle(),'Synthetic secret metadata')
  assert.equal(sanitizedDoc.catalog.lookupMaybe((await import('pdf-lib')).PDFName.of('Names'),(await import('pdf-lib')).PDFDict),undefined)
  await page.getByRole('button',{name:/Select page 1, synthetic.pdf/}).click()
  await page.getByRole('button',{name:'Rotate 90°'}).click()
  await page.getByRole('button',{name:'Crop page'}).click()
  for (const [label,value] of [['x %','10'],['y %','10'],['width %','80'],['height %','80']])
    await page.getByLabel(label,{exact:true}).fill(value)
  await page.getByRole('button',{name:'Apply crop'}).click()
  await page.getByRole('button',{name:'Redact page'}).click()
  for (const [label,value] of [['x %','0'],['y %','0'],['width %','50'],['height %','50']])
    await page.getByLabel(label,{exact:true}).fill(value)
  await page.getByRole('button',{name:'Add redaction'}).click()
  await page.getByRole('button',{name:'Undo redaction'}).click()
  await page.getByRole('button',{name:'Redo redaction'}).click()
  for (const [label,value] of [['x %','60'],['y %','60'],['width %','20'],['height %','20']])
    await page.getByLabel(label,{exact:true}).fill(value)
  await page.getByRole('button',{name:'Add redaction'}).click()
  await page.getByRole('button',{name:/Select page 1, synthetic.pdf/}).click()
  await page.getByRole('button',{name:/Select page 2, synthetic.pdf/}).click()
  await page.getByRole('button',{name:'Redact page'}).click()
  for (const [label,value] of [['x %','0'],['y %','0'],['width %','25'],['height %','25']])
    await page.getByLabel(label,{exact:true}).fill(value)
  await page.getByRole('button',{name:'Add redaction'}).click()
  await page.getByRole('button',{name:'Prepare redacted PDF'}).click()
  const link = page.getByRole('link',{name:'Save redacted.pdf'})
  await link.waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'),link.click()])
  const bytes = await readFile(await download.path())
  const output = await PDFDocument.load(bytes,{updateMetadata:false})
  assert.equal(output.getPageCount(),2)
  assert.notEqual(output.getTitle(),'Synthetic secret metadata')
  assert.equal(output.getPage(0).node.Annots()?.size() || 0,0)
  assert.equal(output.catalog.lookupMaybe((await import('pdf-lib')).PDFName.of('Names'),(await import('pdf-lib')).PDFDict),undefined)
  await input.setInputFiles({name:'redacted.pdf',mimeType:'application/pdf',buffer:bytes})
  await page.getByText('2 pages',{exact:true}).waitFor()
  await page.locator('.pdf-page img').first().waitFor()
  const pixels = await page.locator('.pdf-page img').first().evaluate(image => {
    const canvas = document.createElement('canvas')
    canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0)
    return [[.25,.25],[.75,.75]].map(([x,y])=>[...ctx.getImageData(Math.floor(canvas.width*x),Math.floor(canvas.height*y),1,1).data])
  })
  assert.ok(pixels[0].slice(0,3).every(x=>x<10),'selected area must render black')
  assert.ok(pixels[1].slice(0,3).every(x=>x<10),'second selected region must render black')
  await page.locator('.pdf-page img').nth(1).waitFor()
  const hiddenPixel=await page.locator('.pdf-page img').nth(1).evaluate(image=>{const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const x=c.getContext('2d');x.drawImage(image,0,0);return [...x.getImageData(Math.floor(c.width*.15),Math.floor(c.height*.175),1,1).data]})
  assert.ok(hiddenPixel.slice(0,3).every(x=>x<10),'the marked synthetic image pixels must be black')
  await page.getByRole('button',{name:'Convert',exact:true}).click()
  await page.locator('.studio-zone input[type=file]').setInputFiles({name:'redacted.pdf',mimeType:'application/pdf',buffer:bytes})
  await page.getByLabel('Output format').selectOption('txt')
  await page.getByRole('button',{name:'Convert to TXT'}).click()
  assert.match(await page.getByRole('alert').innerText(),/No selectable text/)
  console.log('PASS: rotated/cropped multi-region redaction and flattened sanitization remove source objects.')
} finally {
  await browser?.close()
  await (production ? new Promise(resolve=>{server.httpServer.close(resolve);server.httpServer.closeAllConnections()}) : server.close())
}
