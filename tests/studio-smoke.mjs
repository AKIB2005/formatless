// Run against the loopback production preview; all documents are synthetic.
import { chromium } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const base = 'http://127.0.0.1:4173';
const dir = 'test-results/studio';
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.LOCAL_CHROMIUM_PATH });
try {
  const page = await browser.newPage({viewport:{width:1200,height:860},reducedMotion:'reduce'});
  const external = [];
  await page.context().route(/^https?:/, route => {
    if (new URL(route.request().url()).origin === base) return route.continue();
    external.push(route.request().url()); return route.abort();
  });
  await page.goto(base);
  await page.getByRole('heading',{name:'Drop a document here'}).waitFor();
  assert.equal(await page.locator('html').getAttribute('data-motion'),'reduced');
  await page.screenshot({path:join(dir,'workspace-dark.png')});
  await page.getByRole('button',{name:'Toggle theme'}).click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  await page.screenshot({path:join(dir,'workspace-light.png')});

  const webp = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(40,20);
    const ctx = canvas.getContext('2d'); ctx.fillStyle = 'red'; ctx.fillRect(0,0,40,20);
    return Array.from(new Uint8Array(await (await canvas.convertToBlob({type:'image/webp'})).arrayBuffer()));
  });
  const upload = page.locator('input[type=file]');
  await upload.setInputFiles({name:'sample.webp', mimeType:'image/webp',buffer:Buffer.from(webp)});
  await page.getByLabel('Orientation').selectOption('Landscape');
  await page.getByLabel('Image placement').selectOption('Fill');
  await page.getByRole('button',{name:'Convert to PDF'}).click();
  const done = page.getByRole('link',{name:'Save result'});
  await done.waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'),done.click()]);
  const pdf = await PDFDocument.load(await readFile(await download.path()));
  const {width,height} = pdf.getPage(0).getSize();
  assert.ok(width > height); pdf.addPage();
  await page.getByRole('button',{name:'Convert another document'}).click();
  await upload.setInputFiles({name:'proof.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())});
  await page.getByRole('button',{name:'Preview document'}).click();
  await page.getByRole('img',{name:'Preview of page 1'}).waitFor();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('img',{name:'Preview of page 2'}).waitFor();
  await page.getByLabel('Preview zoom').selectOption('width');
  await page.screenshot({path:join(dir,'proof-light.png'),fullPage:true});
  assert.deepEqual(external,[]);
  console.log('PASS: both themes, reduced motion, WebP → landscape PDF, PDFium preview, navigation, zoom and zero external HTTP requests.');
} finally {await browser.close();}
