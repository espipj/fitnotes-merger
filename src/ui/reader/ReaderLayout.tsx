import { useCallback, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import {
  Activity,
  BarChart3,
  ClipboardList,
  Database,
  Dumbbell,
  FileText,
  Scale,
  Sparkles,
  X,
} from 'lucide-react';

import { readBackup, type BackupData } from '../../core/read.js';
import { FileDrop } from '../components/FileDrop.js';
import { formatDate, formatFileSize, plural, type Units } from '../lib/format.js';
import { ReaderContext, type ReaderValue } from './ReaderContext.js';

const TABS = [
  { to: '/read', label: 'Overview', icon: BarChart3, end: true },
  { to: '/read/workouts', label: 'Workouts', icon: Dumbbell, end: false },
  { to: '/read/exercises', label: 'Exercises', icon: Activity, end: false },
  { to: '/read/body', label: 'Body', icon: Scale, end: false },
  { to: '/read/routines', label: 'Routines', icon: ClipboardList, end: false },
];

/**
 * Loads one backup into memory, then serves it to every reader page through
 * context. Nothing is uploaded: `readBackup` opens the bytes with the same
 * sql.js runtime the merger uses.
 */
export function ReaderLayout() {
  const [data, setData] = useState<BackupData | null>(null);
  const [fileName, setFileName] = useState('');
  const [units, setUnits] = useState<Units>('metric');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hiddenInput = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const load = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = await readBackup(bytes);
      setData(parsed);
      setFileName(file.name);
      setUnits(parsed.summary.metric ? 'metric' : 'imperial');
    } catch (err) {
      setData(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const clear = useCallback(() => {
    setData(null);
    setFileName('');
    setError(null);
  }, []);

  const changeFile = (): void => hiddenInput.current?.click();

  const value: ReaderValue | null = data
    ? { data, fileName, units, setUnits, changeFile, clear }
    : null;

  if (loading) {
    return (
      <section className="panel reader-loading" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <div>
          <h2>Reading your backup…</h2>
          <p className="muted">Opening the SQLite file locally. No data leaves this tab.</p>
        </div>
      </section>
    );
  }

  if (!data || !value) {
    return (
      <div className="reader-intro">
        <header className="hero">
          <p className="eyebrow">Backup reader · 100% local</p>
          <h1>Look inside <span className="accent">your history</span></h1>
          <p className="lede">
            Drop a <code>.fitnotes</code> backup to explore every workout, exercise, personal
            record and body measurement. The file is opened in your browser with SQLite compiled
            to WebAssembly — nothing is uploaded.
          </p>
        </header>

        <FileDrop
          onFiles={(files) => load(files[0])}
          title="Drop a .fitnotes backup here"
          subtitle="FitNotes → Settings → Backup, then pick the file"
        />

        {error ? (
          <section className="panel error-panel" role="alert">
            <h2>That file didn’t open</h2>
            <p>{error}</p>
          </section>
        ) : null}

        <div className="feature-grid">
          <div className="feature">
            <Database size={18} />
            <h3>Real database, real rows</h3>
            <p>Reads the SQLite tables FitNotes writes, not a re-export or a mock.</p>
          </div>
          <div className="feature">
            <Sparkles size={18} />
            <h3>Instant insights</h3>
            <p>Volume trends, best estimated 1RM, weekly frequency and category splits.</p>
          </div>
          <div className="feature">
            <FileText size={18} />
            <h3>Nothing leaves the page</h3>
            <p>Parsing happens in this tab. Close it and the data is gone.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ReaderContext.Provider value={value}>
      <input
        ref={hiddenInput}
        type="file"
        accept=".fitnotes,application/octet-stream"
        hidden
        onChange={(event) => {
          if (event.target.files?.[0]) load(event.target.files[0]);
          event.target.value = '';
        }}
      />

      <header className="reader-head">
        <div className="reader-file">
          <div className="reader-file-icon" aria-hidden="true"><FileText size={22} /></div>
          <div>
            <h1 className="reader-title">{fileName}</h1>
            <p className="reader-meta">
              {formatFileSize(data.summary.fileSize)} · {plural(data.summary.workouts, 'workout')} · {plural(data.summary.sets, 'set')}
              {data.summary.firstDate && data.summary.lastDate
                ? ` · ${formatDate(data.summary.firstDate)} → ${formatDate(data.summary.lastDate)}`
                : ''}
            </p>
          </div>
        </div>
        <div className="reader-actions">
          <div className="segmented" role="group" aria-label="Weight units">
            <button type="button" className={units === 'metric' ? 'active' : ''} onClick={() => setUnits('metric')}>kg</button>
            <button type="button" className={units === 'imperial' ? 'active' : ''} onClick={() => setUnits('imperial')}>lb</button>
          </div>
          <button type="button" className="ghost" onClick={changeFile}>Change file</button>
          <button
            type="button"
            className="icon-button"
            title="Close this backup"
            aria-label="Close this backup"
            onClick={() => { clear(); navigate('/read'); }}
          >
            <X size={17} />
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label="Backup sections">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
              <Icon size={15} />
              {tab.label}
            </NavLink>
          );
        })}
      </nav>

      <Outlet />
    </ReaderContext.Provider>
  );
}
