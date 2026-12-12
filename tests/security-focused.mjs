import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { PDFiumLibrary } from '@hyzyla/pdfium'
import { createServer, preview } from 'vite'

const production=process.env.FORMATLESS_PREVIEW==='1'
const server=production ? await preview({preview:{host:'127.0.0.1',port:0}}) : await createServer({server:{host:'127.0.0.1',port:0}})
if(!production) await server.listen()
const origin=`http://127.0.0.1:${server.httpServer.address().port}`
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
let browser
try {
  browser=await chromium.launch({executablePath:process.env.LOCAL_CHROMIUM_PATH || (existsSync(edge)?edge:undefined)})
  const page=await browser.newPage();page.setDefaultTimeout(60000)
  const external=[];const consoleOutput=[]
  page.on('console',message=>consoleOutput.push(message.text()))
  await page.context().route(/^https?:/,route=>{const request=route.request();if(new URL(request.url()).origin===origin && ['GET','HEAD'].includes(request.method()) && !/synthetic-open|synthetic-owner|Synthetic%20security/i.test(request.url()))return route.continue();external.push(`${request.method()} ${request.url()}`);return route.abort()})
  const pdf=await PDFDocument.create();pdf.addPage([200,300]).drawText('Synthetic security test')
  await page.goto(origin);await page.getByRole('button',{name:'Protect',exact:true}).click()
  const input=page.getByLabel('PDF',{exact:true})
  await input.setInputFiles({name:'source.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())})
  await page.getByLabel('Open password').fill('synthetic-open')
  await page.getByLabel('Owner password').fill('synthetic-owner')
  await page.getByRole('button',{name:'Protect PDF',exact:true}).click()
  let link=page.getByRole('link',{name:'Save source-protected.pdf'})
  await Promise.race([link.waitFor(),page.getByRole('alert').waitFor().then(async()=>{throw Error(await page.getByRole('alert').innerText())})])
  let [download]=await Promise.all([page.waitForEvent('download'),link.click()])
  const encrypted=await readFile(await download.path())
  await assert.rejects(PDFDocument.load(encrypted),/encrypted/i)
  const independent=await PDFiumLibrary.init()
  try {
    await assert.rejects(independent.loadDocument(encrypted,'incorrect'),/password/i)
    const verified=await independent.loadDocument(encrypted,'synthetic-open')
    try {assert.equal(verified.getPageCount(),1);const verifiedPage=verified.getPage(0);try {assert.match(verifiedPage.getText(),/Synthetic security test/)} finally {verifiedPage.close()}} finally {verified.destroy()}
  } finally {independent.destroy()}
  await input.setInputFiles({name:'protected.pdf',mimeType:'application/pdf',buffer:encrypted})
  await page.getByLabel('Action').selectOption('decrypt')
  await page.getByLabel('PDF password').fill('incorrect')
  await page.getByRole('button',{name:'Unlock PDF'}).click()
  assert.match(await page.getByRole('alert').innerText(),/password/i)
  await page.getByLabel('PDF password').fill('synthetic-open')
  await page.getByRole('button',{name:'Unlock PDF'}).click()
  link=page.getByRole('link',{name:'Save protected-unlocked.pdf'});await link.waitFor()
  ;[download]=await Promise.all([page.waitForEvent('download'),link.click()])
  assert.equal((await PDFDocument.load(await readFile(await download.path()))).getPageCount(),1)
  assert.deepEqual(external,[])
  assert.doesNotMatch(consoleOutput.join('\n'),/synthetic-open|synthetic-owner|Synthetic security test/)
  console.log('PASS: AES-256 protection, wrong-password rejection, password removal and offline processing.')
} finally {await browser?.close();await (production ? new Promise(resolve=>{server.httpServer.close(resolve);server.httpServer.closeAllConnections()}) : server.close())}
