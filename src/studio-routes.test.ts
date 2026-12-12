import { describe, expect, it } from 'vitest'
import { selectEngine } from './studio-routes'

describe('conversion engine selection', () => {
  const office = {available:true,routes:[{inputs:['DOCX'],output:'pdf'}]}
  it('uses the worker independently of LibreOffice', () => {
    expect(selectEngine('note.txt','pdf',true,{available:false,routes:[]})).toBe('worker')
    expect(selectEngine('note.txt','pdf',false,office)).toBeNull()
  })
  it('requires an available native engine advertising the exact Office route', () => {
    expect(selectEngine('note.docx','pdf',true,office)).toBe('office')
    expect(selectEngine('note.docx','pdf',true,{...office,available:false})).toBeNull()
    expect(selectEngine('note.xlsx','pdf',true,office)).toBeNull()
  })
})
