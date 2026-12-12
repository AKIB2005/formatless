import { describe, expect, it } from 'vitest'
import { PDFDocument, PDFName, degrees } from 'pdf-lib'
import { unzipSync } from 'fflate'
import { createEditedPdf, inspectMetadata, removeDocumentMetadata, loadSources, parseRanges, splitPdf, type PageEdit } from './pdf-studio-engine'
import { composeCrop } from './pdf-crop'

async function fixture() {
  const a=await PDFDocument.create();a.addPage([200,300]);a.addPage([300,400])
  const b=await PDFDocument.create();b.addPage([400,500])
  return loadSources([await a.save(),await b.save()])
}
const page=(source:number,index:number,rotation=0):PageEdit=>({source,page:index,rotation})

describe('local PDF operations',()=>{
  it('merges, reorders, extracts, deletes and rotates pages in the requested order',async()=>{
    const sources=await fixture()
    const result=await PDFDocument.load(await createEditedPdf(sources,[page(1,0),page(0,1,90)]))
    expect(result.getPageCount()).toBe(2)
    expect(result.getPages().map(p=>p.getWidth())).toEqual([400,300])
    expect(result.getPage(1).getRotation().angle).toBe(90)
    expect(sources[0].getPageCount()).toBe(2)
  })
  it('validates and applies a crop box without changing the media box',async()=>{
    const sources=await fixture()
    const result=await PDFDocument.load(await createEditedPdf(sources,[{...page(0,0),crop:{x:.1,y:.2,width:.5,height:.5}}]))
    expect(result.getPage(0).getCropBox()).toMatchObject({x:20,width:100,height:150})
    expect(result.getPage(0).getCropBox().y).toBeCloseTo(90)
    expect(result.getPage(0).getMediaBox()).toMatchObject({width:200,height:300})
    await expect(createEditedPdf(sources,[{...page(0,0),crop:{x:.9,y:0,width:.5,height:1}}])).rejects.toThrow(/crop/i)
  })
  it('maps crop selections on rotated and previously cropped pages',async()=>{
    const visible={x:.1,y:.2,width:.3,height:.4}
    const mapped=composeCrop(undefined,visible,90)
    expect(mapped.x).toBeCloseTo(.2);expect(mapped.y).toBeCloseTo(.6)
    expect(mapped.width).toBeCloseTo(.4);expect(mapped.height).toBeCloseTo(.3)
    const recrop=composeCrop(mapped,{x:0,y:0,width:.5,height:.5},0)
    expect(recrop.width).toBeCloseTo(.2);expect(recrop.height).toBeCloseTo(.15)
    const sources=await fixture()
    const output=await PDFDocument.load(await createEditedPdf(sources,[{...page(0,0,90),crop:recrop}]))
    expect(output.getPage(0).getCropBox().x).toBeCloseTo(40)
    expect(output.getPage(0).getRotation().angle).toBe(90)
    sources[0].getPage(0).setCropBox(10,20,100,200)
    sources[0].getPage(0).setRotation(degrees(270))
    const existing=await PDFDocument.load(await createEditedPdf(sources,[{...page(0,0),crop:composeCrop(undefined,visible,270)}]))
    const box=existing.getPage(0).getCropBox()
    expect(box.x).toBeCloseTo(50);expect(box.y).toBeCloseTo(140)
    expect(box.width).toBeCloseTo(40);expect(box.height).toBeCloseTo(60)
  })
  it('removes documented Info and catalog XMP without changing page count',async()=>{
    const source=await PDFDocument.create();source.addPage([200,300]);source.setTitle('Private title');source.setAuthor('Private author')
    source.catalog.set(PDFName.of('Metadata'),source.context.register(source.context.stream('secret xmp')))
    const output=await removeDocumentMetadata(await source.save({useObjectStreams:false}))
    const result=await PDFDocument.load(output,{updateMetadata:false})
    expect(inspectMetadata(result)).toMatchObject({title:'',author:'',catalogXmp:false})
    expect(result.getPageCount()).toBe(1)
    expect(new TextDecoder().decode(output)).not.toContain('secret xmp')
    const shared=await PDFDocument.create();shared.addPage();shared.setTitle('shared')
    shared.catalog.set(PDFName.of('SharedInfo'),shared.context.trailerInfo.Info!)
    await expect(removeDocumentMetadata(await shared.save())).rejects.toThrow(/shared/i)
  })
  it('reports attachments and page metadata without claiming basic removal sanitizes them',async()=>{
    const source=await PDFDocument.create();const sheet=source.addPage();source.setTitle('Synthetic title')
    await source.attach(new TextEncoder().encode('Synthetic attachment'),'fixture.txt')
    sheet.node.set(PDFName.of('Metadata'),source.context.register(source.context.stream('Synthetic page metadata')))
    const bytes=await source.save()
    const [loaded]=await loadSources([bytes])
    expect(inspectMetadata(loaded)).toMatchObject({embeddedFiles:true,pageMetadata:true})
    const [basic]=await loadSources([await removeDocumentMetadata(bytes)])
    expect(inspectMetadata(basic)).toMatchObject({title:'',embeddedFiles:true,pageMetadata:true})
  })
  it('preserves original catalog information for in-order whole-document edits',async()=>{
    const original=await PDFDocument.create();original.addPage([200,300]);original.setTitle('Keep this title')
    const [source]=await loadSources([await original.save()])
    const output=await PDFDocument.load(await createEditedPdf([source],[page(0,0,90)]),{updateMetadata:false})
    expect(output.getTitle()).toBe('Keep this title')
    expect(output.getPage(0).getRotation().angle).toBe(90)
    expect(source.getPage(0).getRotation().angle).toBe(0)
  })
  it('splits ranges into valid ordered PDFs and rejects invalid ranges',async()=>{
    const sources=await fixture(), pages=[page(0,0),page(0,1),page(1,0)]
    const zip=unzipSync(await splitPdf(sources,pages,parseRanges('2-3, 1',3)))
    const first=await PDFDocument.load(zip['part-001.pdf']), second=await PDFDocument.load(zip['part-002.pdf'])
    expect(first.getPages().map(p=>p.getWidth())).toEqual([300,400])
    expect(second.getPage(0).getWidth()).toBe(200)
    expect(()=>parseRanges('0-4',3)).toThrow()
    expect(()=>parseRanges('1-z',3)).toThrow()
  })
  it('writes text and image watermarks and page numbering to valid pages',async()=>{
    const sources=await fixture()
    const png=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aN8AAAAASUVORK5CYII='),c=>c.charCodeAt(0))
    const pdf=await PDFDocument.load(await createEditedPdf(sources,[page(0,0)],{text:'DRAFT',image:png,imageType:'png',numbering:true,start:3,position:'top'}))
    expect(pdf.getPageCount()).toBe(1)
    expect(pdf.getPage(0).node.Contents()).toBeDefined()
    await expect(createEditedPdf(sources,[page(0,0)],{text:'中文'})).rejects.toThrow(/font/i)
  })
  it('rejects invalid input, empty page selections and invalid source references',async()=>{
    await expect(loadSources([new TextEncoder().encode('not a pdf')])).rejects.toThrow(/valid PDF/i)
    const sources=await fixture()
    await expect(createEditedPdf(sources,[])).rejects.toThrow(/at least one/i)
    await expect(createEditedPdf(sources,[page(3,0)])).rejects.toThrow(/invalid page/i)
  })
})
