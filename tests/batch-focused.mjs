import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { unzipSync } from 'fflate'
import { createServer } from 'vite'

const server=await createServer({server:{host:'127.0.0.1',port:0}})
await server.listen()
const origin=`http://127.0.0.1:${server.httpServer.address().port}`
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
let browser
try {
  browser=await chromium.launch({executablePath:process.env.LOCAL_CHROMIUM_PATH || (existsSync(edge)?edge:undefined)})
  const page=await browser.newPage()
  page.setDefaultTimeout(30000)
  await page.goto(origin)
  await page.getByRole('button',{name:'Batch',exact:true}).click()
  const picker=page.locator('.batch-picker input')
  await picker.setInputFiles(['a','A'].map(name=>({name:`${name}.txt`,mimeType:'text/plain',buffer:Buffer.from('Synthetic batch content')})))
  await page.getByRole('button',{name:'Start queue'}).click()
  await page.getByRole('link',{name:'Save A-converted.pdf'}).waitFor()
  await page.getByRole('button',{name:'Prepare ZIP'}).click()
  const zip=page.getByRole('link',{name:'Save formatless-batch.zip'})
  await zip.waitFor()
  const [download]=await Promise.all([page.waitForEvent('download'),zip.click()])
  assert.deepEqual(Object.keys(unzipSync(await readFile(await download.path()))),['a-converted.pdf','A-converted-2.pdf'])
  await picker.setInputFiles(Array.from({length:8},(_,index)=>({name:`long${index}.txt`,mimeType:'text/plain',buffer:Buffer.from('Synthetic text '.repeat(30000))})))
  await page.getByRole('button',{name:'Start queue'}).click()
  await page.getByRole('button',{name:'Cancel queue'}).click()
  await page.waitForFunction(()=>[...document.querySelectorAll('.batch-list li span')].every(element=>!/(queued|processing)/.test(element.textContent)))
  assert.ok((await page.locator('.batch-list li span').allTextContents()).some(status=>status==='cancelled'))
  console.log('PASS: case-insensitive ZIP collision handling and queue-wide cancellation.')
} finally {await browser?.close();await server.close()}
