import { describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { unzipSync } from 'fflate'
import { createEditedPdf, loadSources, parseRanges, splitPdf, type PageEdit } from './pdf-studio-engine'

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
