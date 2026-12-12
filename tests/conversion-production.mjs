// Run after `npm run build` and `node tests/fixtures.mjs`.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { unzipSync, strFromU8 } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { preview } from 'vite';

const fixtures = join(process.cwd(), 'tests', 'fixtures');
const read = name => readFile(join(fixtures, name));
const entry = (archive, name) => strFromU8(archive[name]);
const docx = unzipSync(await read('two-pages.docx'));
assert.match(entry(docx, 'word/document.xml'), /w:type="page"/);
const workbook = unzipSync(await read('two-sheets.xlsx'));
assert.match(entry(workbook, 'xl/workbook.xml'), /name="Numbers".*name="Summary"/);
assert.match(entry(workbook, 'xl/worksheets/sheet1.xml'), /<f>SUM\(A1:B1\)<\/f>/);
assert.match(entry(workbook, 'xl/worksheets/sheet2.xml'), /<f>Numbers!C1<\/f>/);
const presentation = unzipSync(await read('two-slides.pptx'));
assert.ok(presentation['ppt/slides/slide1.xml'] && presentation['ppt/slides/slide2.xml'] && presentation['ppt/media/image1.png']);
assert.match(entry(presentation, 'ppt/slides/_rels/slide1.xml.rels'), /media\/image1.png/);
assert.equal((await PDFDocument.load(await read('three-pages.pdf'))).getPageCount(), 3);

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.LOCAL_CHROMIUM_PATH || (existsSync(edge) ? edge : undefined) });
  const page = await browser.newPage();
  page.setDefaultTimeout(30000);
  const external = [];
  const pageErrors = [];
  const workers = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('worker', worker => workers.push(worker.url()));
  await page.context().route(/^https?:/, route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await page.goto(origin);
  const upload = page.locator('.studio-zone input[type=file]');
  async function select(name) { await upload.setInputFiles(join(fixtures, name)); }
  async function convert() {
    await page.getByRole('button', { name: /^Convert to / }).click();
    const link = page.getByRole('link', { name: 'Save result' });
    await link.waitFor();
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    return readFile(await download.path());
  }
  async function reset() { await page.getByRole('button', { name: 'Convert another document' }).click(); }

  await select('sample.txt');
  const textPdf = await PDFDocument.load(await convert());
  assert.equal(textPdf.getPageCount(), 1);
  await reset();
  await select('sample.html');
  const htmlBytes = await convert();
  const htmlPdf = await PDFDocument.load(htmlBytes);
  assert.equal(htmlPdf.getPageCount(), 1);
  await reset();
  await upload.setInputFiles({ name: 'html-output.pdf', mimeType: 'application/pdf', buffer: htmlBytes });
  await page.getByLabel('Output format').selectOption('txt');
  const htmlText = (await convert()).toString('utf8');
  assert.match(htmlText, /Synthetic heading/);
  assert.match(htmlText, /Visible paragraph/);
  assert.doesNotMatch(htmlText, /Hidden title|hidden style|hidden script/);
  await reset();
  await select('pixel.png');
  await page.getByLabel('Orientation').selectOption('Landscape');
  const imagePdf = await PDFDocument.load(await convert());
  assert.equal(imagePdf.getPageCount(), 1);
  assert.ok(imagePdf.getPage(0).getWidth() > imagePdf.getPage(0).getHeight());
  await reset();
  await select('three-pages.pdf');
  await page.getByLabel('Output format').selectOption('txt');
  await page.getByLabel('Page (blank for all)').fill('2');
  const text = (await convert()).toString('utf8');
  assert.match(text, /Synthetic PDF page 2/);
  assert.doesNotMatch(text, /Synthetic PDF page [13]/);
  await reset();
  await select('malformed.pdf');
  await page.getByLabel('Output format').selectOption('txt');
  await page.getByRole('button', { name: 'Convert to TXT' }).click();
  await page.getByRole('alert').waitFor();
  await page.getByRole('button', { name: 'Remove selection' }).click();
  for (const file of ['two-pages.docx', 'two-sheets.xlsx', 'two-slides.pptx', 'malformed.docx']) {
    await select(file);
    assert.equal(await page.getByRole('button', { name: 'Convert to PDF' }).isDisabled(), true);
    assert.match(await page.locator('.studio-form').innerText(), /desktop and LibreOffice/i);
    await page.getByRole('button', { name: 'Remove selection' }).click();
  }
  assert.ok(workers.length >= 4, 'worker-backed routes should start production workers');
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(external, []);
  console.log('PASS: production Edge worker conversions, page selection, malformed PDF, Office availability, fixture structure and network isolation.');
} finally {
  await browser?.close();
  await new Promise(resolve => { server.httpServer.close(resolve); server.httpServer.closeAllConnections(); });
}
