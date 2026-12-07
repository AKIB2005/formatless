import type { SVGProps } from 'react';
import logoSvg from '../public/formatless-logo.svg?raw';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };
const icon = (body: React.ReactNode, props: IconProps) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" width={props.size ?? 20} height={props.size ?? 20} aria-hidden="true" {...props}>{body}</svg>
);
const logoGeometry = logoSvg.slice(logoSvg.indexOf('<g '), logoSvg.indexOf('</g>') + 4);
export const Mark = ({ size = 20, ...props }: IconProps) => <svg viewBox="0 0 650 670" width={size} height={size} aria-hidden="true" {...props} dangerouslySetInnerHTML={{ __html: logoGeometry }} />;
export const ArrowUp = (p: IconProps) => icon(<><path d="M12 19V5"/><path d="m6 11 6-6 6 6"/></>, p);
export const ArrowRight = (p: IconProps) => icon(<><path d="M4 12h15"/><path d="m13 6 6 6-6 6"/></>, p);
export const Folder = (p: IconProps) => icon(<><path d="M3.5 6.5h6l1.8 2h9.2v9.2a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8z"/><path d="M3.5 8.5h17"/></>, p);
export const Settings = (p: IconProps) => icon(<><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.42 1.42-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V20h-2v-.48a1.7 1.7 0 0 0-1.03-1.56 1.7 1.7 0 0 0-1.88.34l-.06.06-1.42-1.42.06-.06A1.7 1.7 0 0 0 9.4 15a1.7 1.7 0 0 0-1.56-1.03H7.36v-2h.48A1.7 1.7 0 0 0 9.4 11a1.7 1.7 0 0 0-.34-1.88L9 9.06l1.42-1.42.06.06A1.7 1.7 0 0 0 12.36 8a1.7 1.7 0 0 0 1.03-1.56V6h2v.48A1.7 1.7 0 0 0 16.42 8a1.7 1.7 0 0 0 1.88-.34l.06-.06 1.42 1.42-.06.06A1.7 1.7 0 0 0 19.4 11a1.7 1.7 0 0 0 1.56 1.03h.48v2h-.48A1.7 1.7 0 0 0 19.4 15Z"/></>, p);
export const Moon = (p: IconProps) => icon(<path d="M19.5 15.4A7.6 7.6 0 0 1 8.6 4.5 7.6 7.6 0 1 0 19.5 15.4Z"/>, p);
export const Sun = (p: IconProps) => icon(<><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></>, p);
export const Shield = (p: IconProps) => icon(<><path d="M12 3 19 6v5c0 4.4-2.9 8.2-7 10-4.1-1.8-7-5.6-7-10V6z"/><path d="m9 12 2 2 4-4"/></>, p);
export const FileText = (p: IconProps) => icon(<><path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 15.5h6"/></>, p);
export const FilePdf = (p: IconProps) => icon(<><path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M8.5 16.5h1.2a1.4 1.4 0 0 0 0-2.8H8.5v4.2M12 17.9v-4.2h1.2a2.1 2.1 0 0 1 0 4.2zM16 13.7h-2.2v4.2M14 15.7h1.6"/></>, p);
export const X = (p: IconProps) => icon(<><path d="m6 6 12 12M18 6 6 18"/></>, p);
export const Check = (p: IconProps) => icon(<path d="m5 12 4.5 4.5L19 7"/>, p);
export const ChevronDown = (p: IconProps) => icon(<path d="m6 9 6 6 6-6"/>, p);
export const Sliders = (p: IconProps) => icon(<><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="17" r="2" fill="currentColor" stroke="none"/></>, p);
export const Eye = (p: IconProps) => icon(<><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>, p);
export const DocumentIcon = ({ format, ...p }: IconProps & {format: string}) => {
  if (format === 'pdf') return <FilePdf {...p}/>;
  const glyph = /^(xls|xlsx|ods)$/.test(format) ? <path d="M8 11h8v7H8z M8 14h8m-5-3v7"/> :
    /^(ppt|pptx|odp)$/.test(format) ? <path d="M8 11h8v5H8z M12 16v2m-2 1 2-1 2 1"/> :
    /^(png|webp|jpg|jpeg)$/.test(format) ? <><circle cx="10" cy="12" r="1"/><path d="m8 17 3-3 2 2 2-4 2 5"/></> :
    /^(html|htm)$/.test(format) ? <path d="m10 12-2 2 2 2m4-4 2 2-2 2"/> : <path d="M8.5 11h7m-7 3h7m-7 3h4"/>;
  return icon(<><path d="M5 3h9l5 5v13H5z M14 3v5h5"/>{glyph}</>,p);
};
