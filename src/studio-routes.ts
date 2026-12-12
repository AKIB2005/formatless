export const extension = (name: string) => name.toLowerCase().match(/\.([^.]+)$/)?.[1] ?? '';
export const images = ['jpg', 'jpeg', 'png', 'webp'];
type Field = { key: string; label: string; options?: string[]; initial: string; min?: number; max?: number };
const choice = (key: string, label: string, options: string[]): Field => ({ key, label, options, initial: options[0] });
const number = (key: string, label: string, initial: number, min: number, max: number): Field => ({ key, label, initial: String(initial), min, max });
const pages: Field = { key: 'page', label: 'Page (blank for all)', initial: '', min: 1 };
const paper = choice('pageSize', 'Page size', ['A4', 'Letter']);
const margin = number('margin', 'Margin (pt)', 36, 0, 144);
type Route = { inputs: string[]; output: string; engine: 'worker' | 'office'; fields: Field[]; note?: string };
export const routes: Route[] = [
  { inputs: ['doc', 'docx', 'odt', 'rtf', 'xls', 'xlsx', 'ods', 'ppt', 'pptx', 'odp'], output: 'pdf', engine: 'office', fields: [] },
  { inputs: ['doc'], output: 'docx', engine: 'office', fields: [] },
  ...['docx', 'txt', 'png', 'jpg'].map(output => ({
    inputs: ['pdf'], output, engine: 'worker' as const,
    fields: [pages, ...(['jpg','png'].includes(output) ? [number('dpi', 'Resolution (DPI)', 144, 72, 300)] : []), ...(output === 'jpg' ? [number('quality', 'JPEG quality (%)', 90, 10, 100)] : [])],
    note: output === 'docx' ? 'Best-effort reconstruction of selectable text. Layout may change; use the OCR workspace for scanned pages.' : output === 'txt' ? 'Extracts selectable text. Use the OCR workspace for scanned pages.' : 'Multiple pages are saved together as a ZIP.'
  })),
  { inputs: images, output: 'pdf', engine: 'worker', fields: [paper, choice('orientation','Orientation',['Portrait','Landscape']),choice('placement','Image placement',['Fit','Fill']),margin] },
  { inputs: ['txt','html','htm'], output: 'pdf', engine: 'worker', fields: [paper, choice('orientation','Orientation',['Portrait','Landscape']), margin, choice('font','Font',['Helvetica','Times','Courier']), number('fontSize','Font size (pt)',12,8,36), choice('encoding','Text encoding',['utf-8','utf-16le','utf-16be','windows-1252'])], note: 'HTML is converted as plain text. Lines containing characters outside the built-in font are rendered as images and will not be selectable.' }
];
export const accepted = [...new Set(routes.flatMap(route => route.inputs))];
export const compatible = (name: string) => routes.filter(route => route.inputs.includes(extension(name)));
export const workerSupported = () => typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof WebAssembly !== 'undefined';
export function selectEngine(name: string, output: string, workerAvailable: boolean, office: {available:boolean; routes:{inputs:string[];output:string}[]}) {
  const candidates = compatible(name).filter(route => route.output === output);
  if (workerAvailable && candidates.some(route => route.engine === 'worker')) return 'worker';
  if (office.available && candidates.some(route => route.engine === 'office') && office.routes.some(route =>
    route.output === output && route.inputs.some(input => input.toLowerCase().replace(/^\./,'') === extension(name)))) return 'office';
  return null;
}


