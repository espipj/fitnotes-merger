import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileWarning, ListChecks, Trophy } from 'lucide-react';

import {
  analyzeMerge,
  inspectBackup,
  mergeBackups,
  previewMerge,
  type MergeAnalysis,
  type MergePerformance,
  type MergeReport,
  type ProgressEvent,
} from '../../core/merge.js';
import { FileDrop } from '../components/FileDrop.js';
import { formatFileSize } from '../lib/format.js';

const GYM_TALK = [
  'Chalking up…',
  'Warming up the bar…',
  'Loading plates…',
  'Checking your form…',
  'Counting reps…',
  'Sneaking in a superset…',
  'Hitting depth…',
  'Grinding out the last rep…',
  'Resting for 90 seconds…',
  'Progressive overloading…',
  'Racking the dumbbells…',
  'Wiping down the bench…',
  'Hunting a one-rep max…',
  'Setting the safeties…',
  'Rolling out the DOMS…',
  'Feeding the gains goblin…',
  'Strapping in for a heavy single…',
  'Waiting for the squat rack…',
  'Loading the EZ bar…',
  'Mixing the pre-workout…',
];

const MIN_PROGRESS_MS = 1200;
const RESULT_FILE = 'FitNotes_Backup_merged.fitnotes';

type InspectResult = Awaited<ReturnType<typeof inspectBackup>>;

interface MergeFile {
  id: string;
  name: string;
  size: number;
  bytes: Uint8Array;
  info: InspectResult;
}

interface MergeOutcome {
  url: string;
  bytes: Uint8Array;
  report: MergeReport;
  files: MergeFile[];
  performance?: MergePerformance;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, ms); });

let fileCounter = 0;

function bestBase(files: MergeFile[]): MergeFile | null {
  const valid = files.filter((file) => file.info.ok);
  return valid.reduce<MergeFile | null>(
    (best, file) => (!best || (file.info.ok && best.info.ok && file.info.sets > best.info.sets) ? file : best),
    null,
  );
}

function fileMeta(info: InspectResult): string {
  if (info.ok) {
    return `${info.sets} sets · ${info.exercises} exercises · ${info.firstDate || '—'} → ${info.lastDate || '—'}`;
  }
  return `not readable — ${(info as { error: string }).error}`;
}

function reportRows(report: MergeReport): { table: string; added: number; duplicates: number; skipped: number }[] {
  return report.tables;
}

function performanceText(perf: MergePerformance): string {
  const lines: string[] = [];
  lines.push('FitNotes Merger performance report');
  lines.push('='.repeat(50));
  lines.push(`Total time:      ${perf.totalDuration.toFixed(2)} ms`);
  lines.push(`Merge time:      ${perf.mergeDuration.toFixed(2)} ms`);
  lines.push(`Operations:      ${perf.totalOperations} total`);
  lines.push(`Ops/sec:         ${perf.operationsPerSecond.toFixed(1)} ops/s`);
  lines.push(`Tables touched:  ${Object.keys(perf.rowCounts).length}`);
  lines.push('');

  const sourceCount = Object.keys(perf.phases).filter((key) => key.startsWith('open_')).length;
  if (sourceCount) {
    lines.push('Per-file breakdown:');
    for (let index = 0; index < sourceCount; index += 1) {
      lines.push(`  file ${index + 1}: open ${(perf.phases[`open_${index}`] ?? 0).toFixed(2)} ms, merge ${(perf.phases[`merge_${index}`] ?? 0).toFixed(2)} ms`);
    }
    lines.push('');
  }

  if (Object.keys(perf.phases).length) {
    lines.push('Phase timings:');
    for (const [phase, time] of Object.entries(perf.phases)) {
      lines.push(`  ${phase.padEnd(15)}: ${Number.isFinite(time) ? time.toFixed(2) : '—'} ms`);
    }
    lines.push('');
  }

  if (Object.keys(perf.rowCounts).length) {
    lines.push('Rows processed per table:');
    for (const [table, count] of Object.entries(perf.rowCounts)) {
      lines.push(`  ${table.padEnd(30)}: ${String(count).padStart(6)} rows`);
    }
    lines.push('');
  }

  if (perf.memory) {
    lines.push('Memory usage:');
    lines.push(`  Before: ${formatFileSize(perf.memory.before)}`);
    lines.push(`  After:  ${formatFileSize(perf.memory.after)}`);
    lines.push(`  Delta:  ${formatFileSize(perf.memory.delta)}`);
    lines.push('');
  }

  lines.push('='.repeat(50));
  return lines.join('\n');
}

export function MergePage() {
  const [files, setFiles] = useState<MergeFile[]>([]);
  const [base, setBase] = useState<MergeFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [progressDone, setProgressDone] = useState(false);
  const [quip, setQuip] = useState(GYM_TALK[0]);
  const [result, setResult] = useState<MergeOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [analysis, setAnalysis] = useState<MergeAnalysis | null>(null);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [aliasChoices, setAliasChoices] = useState<Record<string, boolean>>({});
  const [preview, setPreview] = useState<{ report: MergeReport; baseIndex: number } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const lastQuip = useRef(-1);
  const resultUrl = useRef<string | null>(null);
  const analysisSeq = useRef(0);
  const previewSeq = useRef(0);

  const nextQuip = (): string => {
    let index: number;
    do {
      index = Math.floor(Math.random() * GYM_TALK.length);
    } while (index === lastQuip.current && GYM_TALK.length > 1);
    lastQuip.current = index;
    return GYM_TALK[index];
  };

  useEffect(() => {
    if (progress === null || progressDone) return;
    const timer = setInterval(() => setQuip(nextQuip()), 1500);
    return () => clearInterval(timer);
  }, [progress, progressDone]);

  useEffect(() => () => {
    if (resultUrl.current) URL.revokeObjectURL(resultUrl.current);
  }, []);

  useEffect(() => {
    setBase((previous) => {
      if (previous && files.includes(previous) && previous.info.ok) return previous;
      return bestBase(files);
    });
  }, [files]);

  const addFiles = async (fileList: FileList): Promise<void> => {
    if (!fileList.length) return;
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const additions: MergeFile[] = [];
      for (const file of Array.from(fileList)) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const info = await inspectBackup(bytes);
        additions.push({ id: `file-${(fileCounter += 1)}`, name: file.name, size: file.size, bytes, info });
      }
      setFiles((current) => [...current, ...additions]);
    } finally {
      setBusy(false);
    }
  };

  const removeFile = (file: MergeFile): void => {
    setFiles((current) => current.filter((candidate) => candidate !== file));
    setResult(null);
  };

  const valid = files.filter((file) => file.info.ok);
  const canMerge = valid.length >= 2 && !busy;
  const validSignature = valid.map((file) => `${file.id}:${file.bytes.length}`).join('|');
  const baseId = base?.id ?? '';

  const selectedAliases = useMemo(() => {
    const map: Record<string, string> = {};
    if (!analysis) return map;
    for (const suggestion of analysis.suggestions) {
      const key = `${suggestion.from}\u0000${suggestion.to}`;
      if (aliasChoices[key]) map[suggestion.from] = suggestion.to;
    }
    return map;
  }, [analysis, aliasChoices]);
  const aliasesSignature = JSON.stringify(selectedAliases);

  useEffect(() => {
    if (valid.length < 2) {
      setAnalysis(null);
      setAnalysisBusy(false);
      setAnalysisError(null);
      setAliasChoices({});
      return;
    }
    const seq = (analysisSeq.current += 1);
    let cancelled = false;
    setAnalysisBusy(true);
    setAnalysisError(null);
    const baseIndex = base && valid.includes(base) ? valid.indexOf(base) : undefined;
    analyzeMerge(valid.map(({ name, bytes }) => ({ name, bytes })), { baseIndex })
      .then((result) => {
        if (cancelled || seq !== analysisSeq.current) return;
        setAnalysis(result);
        setAliasChoices((current) => {
          const next: Record<string, boolean> = {};
          for (const suggestion of result.suggestions) {
            const key = `${suggestion.from}\u0000${suggestion.to}`;
            next[key] = current[key] ?? suggestion.reason === 'case';
          }
          return next;
        });
      })
      .catch((err) => {
        if (cancelled || seq !== analysisSeq.current) return;
        setAnalysis(null);
        setAnalysisError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled && seq === analysisSeq.current) setAnalysisBusy(false);
      });
    return () => { cancelled = true; };
  }, [validSignature, baseId]);

  useEffect(() => {
    if (valid.length < 2) {
      setPreview(null);
      setPreviewBusy(false);
      setPreviewError(null);
      return;
    }
    const seq = (previewSeq.current += 1);
    let cancelled = false;
    setPreviewBusy(true);
    setPreviewError(null);
    const baseIndex = base && valid.includes(base) ? valid.indexOf(base) : undefined;
    const timer = setTimeout(() => {
      previewMerge(valid.map(({ name, bytes }) => ({ name, bytes })), {
        baseIndex,
        aliases: selectedAliases,
      })
        .then((result) => {
          if (cancelled || seq !== previewSeq.current) return;
          setPreview(result);
        })
        .catch((err) => {
          if (cancelled || seq !== previewSeq.current) return;
          setPreview(null);
          setPreviewError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          if (!cancelled && seq === previewSeq.current) setPreviewBusy(false);
        });
    }, 180);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [validSignature, baseId, aliasesSignature]);

  const runMerge = async (): Promise<void> => {
    if (!canMerge) return;
    setBusy(true);
    setResult(null);
    setError(null);
    setProgress(0);
    setProgressDone(false);
    setQuip(nextQuip());

    const startedAt = performance.now();
    const steps = valid.length - 1;
    let completed = 0;

    try {
      const baseIndex = base && valid.includes(base) ? valid.indexOf(base) : undefined;
      const merged = await mergeBackups(
        valid.map(({ name, bytes }) => ({ name, bytes })),
        {
          baseIndex,
          aliases: selectedAliases,
          onProgress: (event: ProgressEvent) => {
            if (event.phase === 'merged') {
              completed += 1;
              setProgress(completed / steps);
              setQuip(nextQuip());
            } else if (event.phase === 'done') {
              setProgress(1);
            }
          },
        },
      );

      await sleep(Math.max(0, MIN_PROGRESS_MS - (performance.now() - startedAt)));
      setProgress(1);
      setProgressDone(true);
      setQuip('Session complete — merged and re-racked.');
      await sleep(650);

      if (resultUrl.current) URL.revokeObjectURL(resultUrl.current);
      const blobBytes = new Uint8Array(merged.bytes);
      const url = URL.createObjectURL(new Blob([blobBytes.buffer], { type: 'application/octet-stream' }));
      resultUrl.current = url;
      setResult({ url, bytes: merged.bytes, report: merged.report, files: valid, performance: merged._performance });
      setProgress(null);
    } catch (err) {
      setProgress(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const download = (): void => {
    if (!result) return;
    const link = document.createElement('a');
    link.href = result.url;
    link.download = RESULT_FILE;
    document.body.append(link);
    link.click();
    link.remove();
  };

  const copyStats = async (): Promise<void> => {
    if (!result?.performance) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(result.performance, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="page-stack">
      <header className="hero">
        <p className="eyebrow">FitNotes backup merger · 100% local</p>
        <h1>Merge <span className="accent">all</span> your backups</h1>
        <p className="lede">
          Two phones, one history. Drop any number of <code>.fitnotes</code> files and get a single
          backup back. Everything runs in your browser on SQLite compiled to WebAssembly —
          your data never leaves this page.
        </p>
      </header>

      <FileDrop
        onFiles={addFiles}
        multiple
        title="Drop .fitnotes files here"
        subtitle="or pick them one by one — a base file is chosen automatically"
        disabled={busy}
      />

      {files.length ? (
        <section className="panel" aria-live="polite">
          <div className="panel-head">
            <h2>Backups</h2>
            <span className="chip">{files.length} file{files.length === 1 ? '' : 's'}</span>
          </div>
          <p className="hint">
            Choose the <strong>base</strong> backup: its settings, plates, units and exercises win where files disagree.
          </p>
          <ul className="file-list">
            {files.map((file) => {
              const info = file.info;
              return (
                <li key={file.id} className={`file${info.ok ? '' : ' invalid'}`}>
                  <input
                    type="radio"
                    name="base"
                    checked={base === file}
                    disabled={!info.ok || busy}
                    title="use as base backup"
                    aria-label={`Use ${file.name} as the base backup`}
                    onChange={() => setBase(file)}
                  />
                  <span className="file-name">{file.name}</span>
                  <span className="file-meta">{fileMeta(info)}</span>
                  <button type="button" className="remove" title="remove file" aria-label={`Remove ${file.name}`} disabled={busy} onClick={() => removeFile(file)}>
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" className="primary" disabled={!canMerge} onClick={runMerge}>
            {valid.length < 2 ? 'Add one more backup to merge' : busy ? 'Merging…' : 'Merge backups'}
          </button>
        </section>
      ) : null}

      {valid.length >= 2 ? (
        <section className="panel preview-panel" aria-live="polite">
          <div className="panel-head">
            <h2>Merge preview</h2>
            <span className="chip">
              {previewBusy ? 'Checking…' : preview ? `${preview.report.totals.sets} sets · ${preview.report.totals.exercises} exercises` : 'Waiting'}
            </span>
          </div>
          <p className="hint">
            Nothing is written yet. This is what would be added to the base backup
            {preview ? ` (${valid[preview.baseIndex]?.name ?? 'base'})` : ''}.
          </p>

          {analysisBusy ? <p className="hint">Comparing exercise names…</p> : null}
          {analysisError ? <p className="error-inline">{analysisError}</p> : null}

          {analysis && analysis.suggestions.length ? (
            <div className="alias-block">
              <div className="alias-head">
                <h3>Similar exercise names</h3>
                <span className="chip">{analysis.suggestions.length}</span>
              </div>
              <p className="hint">
                Tick a pair to merge it into the base name. Unticked names stay separate.
              </p>
              <ul className="alias-list">
                {analysis.suggestions.map((suggestion) => {
                  const key = `${suggestion.from}\u0000${suggestion.to}`;
                  const checked = aliasChoices[key] ?? false;
                  const sources = suggestion.fileIndexes
                    .map((index) => valid[index]?.name)
                    .filter((name): name is string => Boolean(name));
                  return (
                    <li key={key} className={checked ? 'alias checked' : 'alias'}>
                      <label>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => {
                            const next = event.target.checked;
                            setAliasChoices((current) => ({ ...current, [key]: next }));
                          }}
                        />
                        <span className="alias-pair">
                          <span className="alias-from">{suggestion.from}</span>
                          <span className="alias-arrow" aria-hidden="true">→</span>
                          <span className="alias-to">{suggestion.to}</span>
                        </span>
                      </label>
                      <span className="alias-meta">
                        {suggestion.sets} set{suggestion.sets === 1 ? '' : 's'}
                        {suggestion.reason === 'case' ? ' · case/spacing only' : ''}
                        {sources.length ? ` · ${sources.join(', ')}` : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : analysis && !analysisBusy ? (
            <p className="hint">No similar exercise names found — every name will be kept as-is.</p>
          ) : null}

          {preview ? (
            preview.report.tables.length ? (
              <div className="table-scroll">
                <table className="report-table preview-table">
                  <thead>
                    <tr><th>Table</th><th>Added</th><th>Duplicates</th><th>Skipped</th></tr>
                  </thead>
                  <tbody>
                    {preview.report.tables.map((row) => (
                      <tr key={row.table}>
                        <td>{row.table}</td>
                        <td>{row.added}</td>
                        <td>{row.duplicates}</td>
                        <td>{row.skipped}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="hint">Nothing new would be added — these backups already match.</p>
            )
          ) : previewBusy ? (
            <p className="hint">Working out what would change…</p>
          ) : null}

          {preview?.report.warnings.length ? (
            <details className="preview-warnings">
              <summary>
                {preview.report.warnings.length} warning{preview.report.warnings.length === 1 ? '' : 's'}
              </summary>
              <ul className="warnings">
                {preview.report.warnings.map((warning) => <li key={warning}>{warning}</li>)}
              </ul>
            </details>
          ) : null}
          {previewError ? <p className="error-inline">{previewError}</p> : null}
        </section>
      ) : null}

      {progress !== null ? (
        <section className={`panel progress-panel${progressDone ? ' done' : ''}`} aria-live="polite">
          <div className="progress-head">
            <span>{progressDone ? 'All reps counted' : 'Combobulating your sets…'}</span>
            <span className="pct">{Math.round(progress * 100)}%</span>
          </div>
          <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className="progress-bar" style={{ width: `${(progress * 100).toFixed(1)}%` }} />
          </div>
          <p className="quip">{quip}</p>
        </section>
      ) : null}

      {result ? (
        <section className="panel" aria-live="polite">
          <div className="panel-head">
            <h2>Merged <Trophy size={18} className="inline-icon" /></h2>
            <span className="chip">{result.report.totals.sets} sets · {result.report.totals.exercises} exercises</span>
          </div>
          <p id="result-download-row">
            <button type="button" className="primary" onClick={download}><Download size={16} /> Download merged backup</button>
            <span className="hint inline">then copy it to your phone and open it in FitNotes.</span>
          </p>
          <p className="result-line">
            Base: {result.files[result.report.base]?.name ?? result.files[0]?.name ?? 'first file'} · integrity check: {result.report.integrity} · {result.files.length} files merged · originals untouched
          </p>

          {reportRows(result.report).length ? (
            <div className="table-scroll">
              <table className="report-table">
                <thead>
                  <tr><th>Table</th><th>Added</th><th>Duplicates</th><th>Skipped</th></tr>
                </thead>
                <tbody>
                  {reportRows(result.report).map((row) => (
                    <tr key={row.table}>
                      <td>{row.table}</td>
                      <td>{row.added}</td>
                      <td>{row.duplicates}</td>
                      <td>{row.skipped}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {result.performance ? (
            <details className="perf">
              <summary className="perf-summary">
                Performance details · {result.performance.totalDuration.toFixed(2)} ms total, {result.performance.operationsPerSecond.toFixed(1)} ops/s
              </summary>
              <pre className="perf-body">{performanceText(result.performance)}</pre>
              <button type="button" className="perf-copy" onClick={copyStats}>
                {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy stats (JSON)</>}
              </button>
            </details>
          ) : null}

          {result.report.warnings.length ? (
            <>
              <h3>Notes</h3>
              <ul className="warnings">
                {result.report.warnings.map((warning) => <li key={warning}>{warning}</li>)}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}

      {error ? (
        <section className="panel error-panel" role="alert">
          <h2><FileWarning size={18} className="inline-icon" /> That didn’t lift</h2>
          <p>{error}</p>
        </section>
      ) : null}

      <details className="rules panel">
        <summary><ListChecks size={15} className="inline-icon" /> What exactly gets merged?</summary>
        <ul>
          <li><strong>Workout history</strong> — union of all sets; a set present in several backups is kept once, and sets logged twice on purpose stay twice.</li>
          <li><strong>Exercises &amp; categories</strong> — matched by name, ids rewired; missing ones are added.</li>
          <li><strong>Similar exercise names</strong> — suggested in the preview; tick a pair to merge it into the base name before writing.</li>
          <li><strong>Routines</strong> — copied whole when the name is new; existing routines are left untouched.</li>
          <li><strong>Body weight, measurements, goals, plates, workout notes</strong> — union, duplicates dropped.</li>
          <li><strong>Settings</strong> — always taken from the base backup.</li>
        </ul>
      </details>
    </div>
  );
}
