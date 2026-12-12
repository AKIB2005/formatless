import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const config=JSON.parse(await readFile('vercel.json','utf8'))
const headers=Object.fromEntries(config.headers[0].headers.map(item=>[item.key.toLowerCase(),item.value]))
for (const value of ["default-src 'self'", "connect-src 'self'", "frame-ancestors 'none'", "'wasm-unsafe-eval'"])
  assert.ok(headers['content-security-policy'].includes(value),`Missing CSP directive: ${value}`)
assert.equal(headers['x-content-type-options'],'nosniff')
const assets=await readdir('dist/assets')
for (const pattern of [/^ocr\.worker-.*\.js$/, /^pdf-security\.worker-.*\.js$/, /^worker\.min-.*\.js$/, /^tesseract-core-lstm\.wasm-.*\.js$/, /^qpdf-.*\.wasm$/, /^pdfium-.*\.wasm$/])
  assert.equal(assets.filter(name=>pattern.test(name)).length,1,`Expected one ${pattern} asset`)
assert.ok(existsSync('dist/eng.traineddata.gz'))
const notice=await readFile('dist/THIRD_PARTY_NOTICES.txt','utf8')
for(const required of ['Tommaso Pifferi','Independent JPEG Group','tesseract.js-core','45b4cb346724ac','GIFLIB distribution','Leptonica','PNG Reference Library','Sam Leffler','OpenLibm','Fair Oaks Labs','imaya']) assert.ok(notice.includes(required),`Missing notice: ${required}`)
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const origin=`http://127.0.0.1:${server.httpServer.address().port}`
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
let browser
try {
  browser=await chromium.launch({executablePath:process.env.LOCAL_CHROMIUM_PATH || (existsSync(edge)?edge:undefined)})
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
  const requests=[];const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.context().route(/^https?:/,route=>{const request=route.request();requests.push(request.url());if(new URL(request.url()).origin!==origin || !['GET','HEAD'].includes(request.method()))return route.abort();return route.continue()})
  const response=await page.goto(origin)
  assert.ok(response.headers()['content-security-policy'].includes("connect-src 'self'"))
  await page.getByRole('heading',{name:'Drop a document here'}).waitFor()
  await page.getByText('Supported formats',{exact:true}).click()
  const formats=await page.locator('.formats').innerText()
  assert.doesNotMatch(formats,/DOCX|XLSX|PPTX/)
  assert.match(formats,/Office conversion is unavailable/)
  assert.equal(await page.locator('html').getAttribute('data-motion'),'reduced')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  assert.ok(!requests.some(url=>/ocr\.worker|tesseract-core|eng\.traineddata|qpdf.*\.wasm/.test(url)))
  await page.getByRole('button',{name:'OCR',exact:true}).click()
  await page.getByRole('heading',{name:'Local OCR'}).waitFor()
  assert.ok(!requests.some(url=>/ocr\.worker|tesseract-core|eng\.traineddata|qpdf.*\.wasm/.test(url)))
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await page.getByRole('button',{name:'Toggle theme'}).click()
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light')
  await page.goto(`${origin}/#protect`)
  await page.getByRole('heading',{name:'Protect PDF'}).waitFor()
  assert.deepEqual(errors,[])
  assert.ok(requests.every(url=>new URL(url).origin===origin))
  console.log('PASS: Vercel headers, production assets and notices, lazy engines, hash routing, mobile, themes and local-only requests.')
} finally {await browser?.close();await new Promise(resolve=>{server.httpServer.close(resolve);server.httpServer.closeAllConnections()})}
