import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { createServer, preview } from 'vite'

const production=process.env.FORMATLESS_PREVIEW==='1'
const server=production ? await preview({preview:{host:'127.0.0.1',port:0}}) : await createServer({server:{host:'127.0.0.1',port:0}})
if(!production) await server.listen()
const origin=`http://127.0.0.1:${server.httpServer.address().port}`
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
let browser
try {
  browser=await chromium.launch({executablePath:process.env.LOCAL_CHROMIUM_PATH || (existsSync(edge)?edge:undefined)})
  const page=await browser.newPage()
  page.on('console',message=>{if(message.type()==='error') console.error(message.text())})
  page.on('pageerror',error=>console.error(error.message))
  page.setDefaultTimeout(120000)
  const external=[]
  await page.context().route(/^https?:/,route=>{const request=route.request();if(new URL(request.url()).origin===origin && ['GET','HEAD'].includes(request.method()) && !/SYNTHETIC%20OCR%20TEST/i.test(request.url()))return route.continue();external.push(`${request.method()} ${request.url()}`);return route.abort()})
  await page.goto(origin)
  const pixels=await page.evaluate(async()=>{const c=new OffscreenCanvas(1000,200),x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,1000,200);x.fillStyle='black';x.font='bold 64px Arial';x.fillText('SYNTHETIC OCR TEST',35,115);return [...new Uint8Array(await (await c.convertToBlob({type:'image/png'})).arrayBuffer())]})
  const png=Buffer.from(pixels)
  await page.getByRole('button',{name:'OCR',exact:true}).click()
  const input=page.getByLabel('Image or PDF')
  await input.setInputFiles({name:'scan.png',mimeType:'image/png',buffer:png})
  await page.getByRole('button',{name:'Recognize text'}).click()
  let link=page.getByRole('link',{name:'Save scan-ocr.txt'})
  await Promise.race([link.waitFor(),page.getByRole('alert').waitFor().then(async()=>{throw Error(await page.getByRole('alert').innerText())})])
  let [download]=await Promise.all([page.waitForEvent('download'),link.click()])
  assert.match(await readFile(await download.path(),'utf8'),/SYNTHETIC OCR TEST/i)
  const pdf=await PDFDocument.create(), image=await pdf.embedPng(png)
  pdf.addPage([500,100]).drawImage(image,{x:0,y:0,width:500,height:100})
  await input.setInputFiles({name:'scan.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())})
  await page.getByRole('button',{name:'Recognize text'}).click()
  link=page.getByRole('link',{name:'Save scan-ocr.txt'});await link.waitFor()
  ;[download]=await Promise.all([page.waitForEvent('download'),link.click()])
  assert.match(await readFile(await download.path(),'utf8'),/SYNTHETIC OCR TEST/i)
  await page.getByLabel('Output').selectOption('pdf')
  await page.getByRole('button',{name:'Recognize text'}).click()
  link=page.getByRole('link',{name:'Save scan-ocr.pdf'});await link.waitFor()
  ;[download]=await Promise.all([page.waitForEvent('download'),link.click()])
  const output=await readFile(await download.path())
  assert.equal((await PDFDocument.load(output)).getPageCount(),1)
  await page.getByRole('button',{name:'Convert',exact:true}).click()
  await page.locator('.studio-zone input[type=file]').setInputFiles({name:'ocr.pdf',mimeType:'application/pdf',buffer:output})
  await page.getByLabel('Output format').selectOption('txt')
  await page.getByRole('button',{name:'Convert to TXT'}).click()
  link=page.getByRole('link',{name:'Save result'});await link.waitFor()
  ;[download]=await Promise.all([page.waitForEvent('download'),link.click()])
  assert.match(await readFile(await download.path(),'utf8'),/SYNTHETIC\s+OCR\s+TEST/i)
  await page.getByRole('button',{name:'OCR',exact:true}).click()
  await page.getByLabel('Image or PDF').setInputFiles({name:'scan.png',mimeType:'image/png',buffer:png})
  await page.getByRole('button',{name:'Recognize text'}).click()
  await page.getByRole('button',{name:'Cancel recognition'}).click()
  await page.getByText('Recognition cancelled.').waitFor()
  assert.deepEqual(external,[])
  console.log('PASS: offline image OCR, scanned PDF searchable layer and cancellation.')
} finally {await browser?.close();await (production ? new Promise(resolve=>{server.httpServer.close(resolve);server.httpServer.closeAllConnections()}) : server.close())}
