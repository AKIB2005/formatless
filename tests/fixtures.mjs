// Synthetic, deterministic test inputs. Run: node tests/fixtures.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const directory = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const stamp = new Date('2000-01-01T00:00:00Z');
const xml = content => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`;
const relationships = entries => xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries}</Relationships>`);
const rel = (id, type, target) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
const types = entries => xml(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${entries}</Types>`);
const override = (path, type) => `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`;
const archive = entries => zipSync(Object.fromEntries(Object.entries(entries).map(([name, data]) => [name, typeof data === 'string' ? strToU8(data) : data])), { mtime: stamp });
const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXkAAAAASUVORK5CYII=', 'base64'));

await mkdir(directory, { recursive: true });
const docx = archive({
  '[Content_Types].xml': types(override('word/document.xml', 'wordprocessingml.document.main')),
  '_rels/.rels': relationships(rel('rId1', 'officeDocument', 'word/document.xml')),
  'word/document.xml': xml('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Synthetic document page one</w:t><w:br w:type="page"/><w:t>Synthetic document page two</w:t></w:r></w:p><w:sectPr/></w:body></w:document>'),
});
const xlsx = archive({
  '[Content_Types].xml': types(override('xl/workbook.xml', 'spreadsheetml.sheet.main') + override('xl/worksheets/sheet1.xml', 'spreadsheetml.worksheet') + override('xl/worksheets/sheet2.xml', 'spreadsheetml.worksheet')),
  '_rels/.rels': relationships(rel('rId1', 'officeDocument', 'xl/workbook.xml')),
  'xl/workbook.xml': xml('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Numbers" sheetId="1" r:id="rId1"/><sheet name="Summary" sheetId="2" r:id="rId2"/></sheets></workbook>'),
  'xl/_rels/workbook.xml.rels': relationships(rel('rId1', 'worksheet', 'worksheets/sheet1.xml') + rel('rId2', 'worksheet', 'worksheets/sheet2.xml')),
  'xl/worksheets/sheet1.xml': xml('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1"><v>2</v></c><c r="B1"><v>3</v></c><c r="C1"><f>SUM(A1:B1)</f><v>5</v></c></row></sheetData></worksheet>'),
  'xl/worksheets/sheet2.xml': xml('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Synthetic summary</t></is></c><c r="B1"><f>Numbers!C1</f><v>5</v></c></row></sheetData></worksheet>'),
});
const slide = (number, image) => xml(`<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>Synthetic slide ${number}</a:t></a:r></a:p></p:txBody></p:sp>${image ? '<p:pic><p:nvPicPr><p:cNvPr id="3" name="Synthetic pixel"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="914400" y="914400"/><a:ext cx="914400" cy="914400"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>' : ''}</p:spTree></p:cSld></p:sld>`);
const pptx = archive({
  '[Content_Types].xml': types(override('ppt/presentation.xml', 'presentationml.presentation.main') + override('ppt/slides/slide1.xml', 'presentationml.slide') + override('ppt/slides/slide2.xml', 'presentationml.slide')),
  '_rels/.rels': relationships(rel('rId1', 'officeDocument', 'ppt/presentation.xml')),
  'ppt/presentation.xml': xml('<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>'),
  'ppt/_rels/presentation.xml.rels': relationships(rel('rId1', 'slide', 'slides/slide1.xml') + rel('rId2', 'slide', 'slides/slide2.xml')),
  'ppt/slides/slide1.xml': slide(1, true), 'ppt/slides/slide2.xml': slide(2, false),
  'ppt/slides/_rels/slide1.xml.rels': relationships(rel('rId1', 'image', '../media/image1.png')),
  'ppt/media/image1.png': png,
});
const pdf = await PDFDocument.create();
pdf.setCreationDate(stamp); pdf.setModificationDate(stamp);
const font = await pdf.embedFont(StandardFonts.Helvetica);
for (const n of [1, 2, 3]) pdf.addPage([300, 400]).drawText(`Synthetic PDF page ${n}`, { x: 30, y: 350, font, size: 12 });
const files = {
  'two-pages.docx': docx, 'two-sheets.xlsx': xlsx, 'two-slides.pptx': pptx,
  'three-pages.pdf': await pdf.save(), 'pixel.png': png,
  'sample.txt': 'Synthetic text line one\nSynthetic text line two\n',
  'sample.html': '<!doctype html><html><head><title>Hidden title</title><style>hidden style</style></head><body><h1>Synthetic heading</h1><p>Visible paragraph</p><script>hidden script</script></body></html>',
  'malformed.pdf': '%PDF-1.7\ninvalid synthetic PDF', 'malformed.docx': 'not a zip archive',
};
for (const [name, data] of Object.entries(files)) await writeFile(join(directory, name), data);
console.log(`Generated ${Object.keys(files).length} synthetic fixtures in ${directory}`);
