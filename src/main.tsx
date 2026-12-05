import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { createRoot } from 'react-dom/client';
import { ArrowRight, ArrowUp, Check, ChevronDown, FilePdf, FileText, Folder, Mark, Moon, Settings, Shield, Sliders, Sun, X } from './icons';
import './styles.css';

type Theme = 'dark' | 'light';
type View = 'workspace' | 'settings';
type JobState = 'idle' | 'ready' | 'converting' | 'success' | 'error';

const supported = ['.docx', '.doc', '.odt', '.rtf'];
const formatBytes = (bytes: number) => bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function App() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('formatless-theme') as Theme) || 'dark');
  const [view, setView] = useState<View>('workspace');
  const [jobState, setJobState] = useState<JobState>('idle');
  const [file, setFile] = useState<{ name: string; size: number; path?: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [reducedMotion, setReducedMotion] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('formatless-theme', theme); }, [theme]);
  useEffect(() => { document.documentElement.dataset.motion = reducedMotion ? 'reduced' : 'full'; }, [reducedMotion]);

  const pickFile = (candidate: File) => {
    const valid = supported.some(ext => candidate.name.toLowerCase().endsWith(ext));
    if (!valid) { setError('That format is not supported yet. Choose a DOCX, DOC, ODT or RTF file.'); setJobState('error'); return; }
    if (candidate.size > 100 * 1024 * 1024) { setError('This file is larger than the 100 MB safety limit.'); setJobState('error'); return; }
    setFile({ name: candidate.name, size: candidate.size, path: (candidate as File & { path?: string }).path }); setError(''); setJobState('ready');
  };
  const browse = async () => {
    if ((window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) {
      const selected = await open({ multiple: false, directory: false, filters: [{ name: 'Documents', extensions: ['docx', 'doc', 'odt', 'rtf'] }] });
      if (typeof selected === 'string') { const name = selected.split(/[\\/]/).pop() || selected; const valid = supported.some(ext => name.toLowerCase().endsWith(ext)); if (valid) { setFile({ name, size: 0, path: selected }); setError(''); setJobState('ready'); } else { setError('That format is not supported yet.'); setJobState('error'); } }
      return;
    }
    fileInput.current?.click();
  };
  const onDrop = (e: React.DragEvent) => { e.preventDefault(); setDragging(false); const dropped = e.dataTransfer.files[0]; if (dropped) pickFile(dropped); };
  const convert = async () => {
    if (!file) return;
    setJobState('converting'); setError('');
    // Native conversion is wired through Tauri in src-tauri. Browser preview reports the unavailable engine honestly.
    if (!(window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ || !file.path) {
      await new Promise(r => setTimeout(r, 1100));
      setJobState('error'); setError('LibreOffice is available only in the desktop build. Install LibreOffice and launch Formatless through Tauri to convert locally.');
      return;
    }
    const output = await save({ defaultPath: file.name.replace(/\.[^.]+$/, '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (!output) { setJobState('ready'); return; }
    try { await invoke('convert_docx_to_pdf', { input: file.path, output }); setJobState('success'); } catch (nativeError) { setJobState('error'); setError(String(nativeError)); }
  };
  const reset = () => { setFile(null); setError(''); setJobState('idle'); };

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><Mark size={27} /><span>formatless<span className="brand-dot">.</span></span></div>
      <div className="side-section-label">Workspace</div>
      <nav aria-label="Primary navigation">
        <button className={`nav-item ${view === 'workspace' ? 'active' : ''}`} onClick={() => setView('workspace')}><Sliders size={17} /> Convert</button>
        <button className="nav-item unavailable" disabled><FileText size={17} /> Organize <span className="soon">Soon</span></button>
        <button className="nav-item unavailable" disabled><Shield size={17} /> Protect <span className="soon">Soon</span></button>
      </nav>
      <div className="sidebar-spacer" />
      <div className="privacy-note"><Shield size={15} /><div><strong>Local by design</strong><span>Your files never leave this device.</span></div></div>
      <button className={`nav-item ${view === 'settings' ? 'active' : ''}`} onClick={() => setView('settings')}><Settings size={17} /> Settings</button>
      <div className="version">formatless / 0.1.0</div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div className="crumb"><span>Workspace</span><ChevronDown size={15} /></div><div className="top-actions"><span className="engine-chip"><i className="status-dot" /> LibreOffice <span>not detected</span></span><button className="icon-button" aria-label="Toggle theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button></div></header>
      {view === 'settings' ? <SettingsView theme={theme} onTheme={setTheme} reducedMotion={reducedMotion} onMotion={setReducedMotion} /> : <section className="workspace-view">
        <div className="workspace-heading"><div><p className="eyebrow">Document conversion</p><h1>Make the format<br /><em>disappear.</em></h1><p className="intro">A quiet, local workspace for turning documents into what they need to be.</p></div><div className="heading-mark"><Mark size={74} /></div></div>
        <div className={`drop-zone ${dragging ? 'dragging' : ''} ${jobState === 'converting' ? 'processing' : ''}`} onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
          <input ref={fileInput} type="file" hidden accept={supported.join(',')} onChange={e => { const chosen = e.target.files?.[0]; if (chosen) pickFile(chosen); }} />
          {jobState === 'converting' ? <><div className="conversion-visual"><div className="sheet sheet-word"><FileText size={27} /></div><ArrowRight size={21} /><div className="sheet sheet-pdf"><FilePdf size={27} /></div></div><h2>Converting locally</h2><p>LibreOffice is preparing your PDF. This may take a moment.</p><div className="indeterminate"><span /></div></> : file ? <><div className="selected-file"><div className="file-icon"><FileText size={25} /></div><div className="file-meta"><strong>{file.name}</strong><span>{file.size ? `${formatBytes(file.size)} · ` : ''}Ready to convert</span></div><button className="remove-file" aria-label="Remove file" onClick={reset}><X size={17} /></button></div><div className="transform-row"><div className="format-pill"><FileText size={16} /> {file.name.split('.').pop()?.toUpperCase()}</div><ArrowRight size={18} /><div className="format-pill output"><FilePdf size={16} /> PDF</div></div><button className="primary-button" onClick={convert}>Convert to PDF <ArrowRight size={17} /></button></> : <><div className="upload-symbol"><ArrowUp size={23} /></div><h2>Drop a document here</h2><p>or <button className="inline-action" onClick={browse}>browse your files</button></p><span className="format-hint">DOCX · DOC · ODT · RTF <b>up to 100 MB</b></span></>}
        </div>
        {jobState === 'error' && <div className="message error-message" role="alert"><X size={16} /><span>{error}</span><button onClick={reset}>Clear</button></div>}
        {jobState === 'success' && <div className="message success-message" role="status"><Check size={16} /><span>Your PDF is ready.</span></div>}
        <div className="workspace-footer"><div className="footer-note"><Shield size={15} /><span>Processing happens on your device. No uploads, no tracking.</span></div><button className="ghost-button" onClick={() => setView('settings')}>Privacy & settings <ArrowRight size={15} /></button></div>
        <div className="tools-row"><span>More tools, when you need them</span><div className="tool-list"><span>Merge <b>soon</b></span><span>Compress <b>soon</b></span><span>Redact <b>soon</b></span></div></div>
      </section>}
    </main>
  </div>;
}

function SettingsView({ theme, onTheme, reducedMotion, onMotion }: { theme: Theme; onTheme: (v: Theme) => void; reducedMotion: boolean; onMotion: (v: boolean) => void }) {
  return <section className="settings-view"><div className="settings-heading"><p className="eyebrow">Application</p><h1>Settings</h1><p>Keep the workspace comfortable and know exactly what runs locally.</p></div><div className="settings-list"><div className="setting-row"><div><strong>Appearance</strong><span>Choose the interface theme.</span></div><div className="segmented"><button className={theme === 'dark' ? 'selected' : ''} onClick={() => onTheme('dark')}><Moon size={15} /> Dark</button><button className={theme === 'light' ? 'selected' : ''} onClick={() => onTheme('light')}><Sun size={15} /> Light</button></div></div><div className="setting-row"><div><strong>Reduced motion</strong><span>Use shorter, calmer transitions throughout the app.</span></div><button className={`toggle ${reducedMotion ? 'on' : ''}`} aria-label="Toggle reduced motion" aria-pressed={reducedMotion} onClick={() => onMotion(!reducedMotion)}><span /></button></div><div className="setting-row engine-row"><div><strong>Local conversion engine</strong><span>LibreOffice headless · DOCX → PDF</span></div><span className="unavailable-badge"><i className="status-dot" /> Not detected</span></div><div className="privacy-panel"><Shield size={22} /><div><strong>Your files never leave this device.</strong><p>Formatless has no upload endpoint, analytics, account system or remote conversion fallback. Temporary job workspaces are created per conversion and removed after completion or failure.</p><a href="/docs/PRIVACY.md">Read the privacy model <ArrowRight size={14} /></a></div></div></div><div className="settings-meta"><span>formatless. v0.1.0</span><span>Beyond file formats.</span></div></section>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
