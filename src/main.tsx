import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Studio, desktop, type Engine } from './studio';
import { createRoot } from 'react-dom/client';
import { ArrowRight, ArrowUp, Check, ChevronDown, Eye, FilePdf, FileText, Folder, Mark, Moon, Settings, Shield, Sliders, Sun, X } from './icons';
import './styles.css';
import privacyUrl from '../docs/PRIVACY.md?url';

type Theme = 'dark' | 'light';
const PdfStudio = React.lazy(() => import('./PdfStudio'));
const BatchConvert = React.lazy(() => import('./BatchConvert'));
const Ocr = React.lazy(() => import('./Ocr'));
const PdfSecurity = React.lazy(() => import('./PdfSecurity'));
type View = 'workspace' | 'pdf' | 'batch' | 'ocr' | 'protect' | 'settings';
function App() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('formatless-theme') as Theme) || 'dark');
  const [view, setView] = useState<View>('workspace');
  const [reducedMotion, setReducedMotion] = useState(() => localStorage.getItem('formatless-motion') === 'reduced' || (!localStorage.getItem('formatless-motion') && matchMedia('(prefers-reduced-motion: reduce)').matches));
  const [engine, setEngine] = useState<Engine>({ available:false, reason: desktop ? 'Checking LibreOffice…' : 'Office conversion requires Formatless desktop and LibreOffice.', routes:[] });
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('formatless-theme',theme); }, [theme]);
  useEffect(() => { const value = reducedMotion ? 'reduced' : 'full'; document.documentElement.dataset.motion = value; localStorage.setItem('formatless-motion',value); }, [reducedMotion]);
  useEffect(() => {
    if (desktop) invoke<Engine>('detect_engine').then(setEngine).catch(() => setEngine({available:false,reason:'Could not check LibreOffice. Restart the desktop app.',routes:[]}));
    const update = () => setView(location.hash === '#settings' ? 'settings' : location.hash === '#pdf' ? 'pdf' : location.hash === '#batch' ? 'batch' : location.hash === '#ocr' ? 'ocr' : location.hash === '#protect' ? 'protect' : 'workspace');
    update(); window.addEventListener('hashchange',update);
    return () => window.removeEventListener('hashchange',update);
  }, []);
  function navigate(next: View) { location.hash = next; setView(next); }
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><Mark size={27} /><span>formatless<span className="brand-dot">.</span></span></div>
      <div className="side-section-label">Workspace</div>
      <nav aria-label="Primary navigation">
        <button aria-label="Convert" aria-current={view === 'workspace' ? 'page' : undefined} className={`nav-item ${view === 'workspace' ? 'active' : ''}`} onClick={() => navigate('workspace')}><Sliders size={17} /><span>Convert</span></button>
        <button aria-label="PDF Studio" aria-current={view === 'pdf' ? 'page' : undefined} className={`nav-item ${view === 'pdf' ? 'active' : ''}`} onClick={() => navigate('pdf')}><FileText size={17} /><span>PDF Studio</span></button>
        <button aria-label="Batch" aria-current={view === 'batch' ? 'page' : undefined} className={`nav-item ${view === 'batch' ? 'active' : ''}`} onClick={() => navigate('batch')}><Folder size={17} /><span>Batch</span></button>
        <button aria-label="OCR" aria-current={view === 'ocr' ? 'page' : undefined} className={`nav-item ${view === 'ocr' ? 'active' : ''}`} onClick={() => navigate('ocr')}><Eye size={17} /><span>OCR</span></button>
        <button aria-label="Protect" aria-current={view === 'protect' ? 'page' : undefined} className={`nav-item ${view === 'protect' ? 'active' : ''}`} onClick={() => navigate('protect')}><Shield size={17} /><span>Protect</span></button>
      </nav>
      <div className="sidebar-spacer" />
      <div className="privacy-note"><Shield size={15} /><div><strong>Local by design</strong><span>Your files never leave this device.</span></div></div>
      <button aria-label="Settings" aria-current={view === 'settings' ? 'page' : undefined} className={`nav-item ${view === 'settings' ? 'active' : ''}`} onClick={() => navigate('settings')}><Settings size={17} /><span>Settings</span></button>
      <div className="version">formatless / 0.1.0</div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div className="crumb"><span>Workspace</span><ChevronDown size={15} /></div><div className="top-actions"><span className="engine-chip"><i className="status-dot" /> Local engines <span>{engine.available ? "Worker + LibreOffice" : "Worker"}</span></span><button className="icon-button" aria-label="Toggle theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button></div></header>
      <div hidden={view !== 'workspace'}><Studio engine={engine} onSettings={() => navigate('settings')}/></div>
      {view === 'pdf' && <React.Suspense fallback={<p role="status">Loading PDF Studio…</p>}><PdfStudio/></React.Suspense>}
      {view === 'batch' && <React.Suspense fallback={<p role="status">Loading batch conversion…</p>}><BatchConvert/></React.Suspense>}
      {view === 'ocr' && <React.Suspense fallback={<p role="status">Loading OCR…</p>}><Ocr/></React.Suspense>}
      {view === 'protect' && <React.Suspense fallback={<p role="status">Loading PDF security…</p>}><PdfSecurity/></React.Suspense>}
      {view === 'settings' && <SettingsView engine={engine} theme={theme} onTheme={setTheme} reducedMotion={reducedMotion} onMotion={setReducedMotion}/>}    </main>
  </div>;
}

function SettingsView({ engine, theme, onTheme, reducedMotion, onMotion }: { engine: Engine; theme: Theme; onTheme: (v: Theme) => void; reducedMotion: boolean; onMotion: (v: boolean) => void }) {
  return <section className="settings-view"><div className="settings-heading"><p className="eyebrow">Application</p><h1>Settings</h1><p>Keep the workspace comfortable and know exactly what runs locally.</p></div><div className="settings-list"><div className="setting-row"><div><strong>Appearance</strong><span>Choose the interface theme.</span></div><div className="segmented"><button className={theme === 'dark' ? 'selected' : ''} onClick={() => onTheme('dark')}><Moon size={15} /> Dark</button><button className={theme === 'light' ? 'selected' : ''} onClick={() => onTheme('light')}><Sun size={15} /> Light</button></div></div><div className="setting-row"><div><strong>Reduced motion</strong><span>Use shorter, calmer transitions throughout the app.</span></div><button className={`toggle ${reducedMotion ? 'on' : ''}`} aria-label="Toggle reduced motion" aria-pressed={reducedMotion} onClick={() => onMotion(!reducedMotion)}><span /></button></div><div className="setting-row engine-row"><div><strong>Local conversion engine</strong><span>{engine.reason || "LibreOffice headless"}</span></div><span className="unavailable-badge"><i className="status-dot" /> {engine.available ? 'Available' : 'Unavailable'}</span></div><div className="privacy-panel"><Shield size={22} /><div><strong>Your files never leave this device.</strong><p>Formatless has no upload endpoint, analytics, account system or remote conversion fallback. Worker conversions use memory and release it when the job ends.</p><a href={privacyUrl} download="Formatless-privacy.md">Save the privacy model <ArrowRight size={14} /></a></div></div></div><div className="settings-meta"><span>formatless. v0.1.0</span><a href={`${import.meta.env.BASE_URL}THIRD_PARTY_NOTICES.txt`} download>Third-party notices</a></div></section>;
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);

