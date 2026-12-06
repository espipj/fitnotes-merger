import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Share2 } from 'lucide-react';

import type { BackupData, BackupWorkout } from '../../core/read.js';
import { formatLongDate, type Units } from '../lib/format.js';
import { decodeWorkoutShare } from '../lib/share.js';
import { ReaderContext, type ReaderValue } from '../reader/ReaderContext.js';
import { WorkoutDetailPage } from './WorkoutDetailPage.js';

type ShareState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: BackupData; date: string };

function toBackupData(workout: BackupWorkout, units: Units): BackupData {
  const exerciseIds = new Set(workout.exercises.map((exercise) => exercise.exerciseId));

  return {
    summary: {
      fileSize: 0,
      userVersion: 0,
      tables: 0,
      workouts: 1,
      sets: workout.totalSets,
      exercisesUsed: exerciseIds.size,
      exercisesTotal: exerciseIds.size,
      firstDate: workout.date,
      lastDate: workout.date,
      totalVolumeKg: workout.volumeKg,
      totalReps: workout.totalReps,
      totalDurationSeconds: workout.durationSeconds,
      prCount: workout.prCount,
      bodyWeightEntries: 0,
      measurementEntries: 0,
      routines: 0,
      goals: 0,
      metric: units === 'metric',
    },
    categories: [],
    workouts: [workout],
    exercises: [],
    bodyWeights: [],
    measurements: [],
    routines: [],
    goals: [],
  };
}

/**
 * Read-only view for a workout encoded in the URL. No backup file, database or
 * network request is involved: the payload is decompressed in this tab.
 */
export function SharedWorkoutPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('d') ?? '';
  const navigate = useNavigate();
  const [state, setState] = useState<ShareState>({ status: 'loading' });
  const [units, setUnits] = useState<Units>('metric');

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });

    decodeWorkoutShare(token)
      .then((shared) => {
        if (cancelled) return;
        setUnits(shared.units);
        setState({
          status: 'ready',
          data: toBackupData(shared.workout, shared.units),
          date: shared.workout.date,
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  if (state.status === 'loading') {
    return (
      <section className="panel reader-loading" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <div>
          <h2>Opening shared workout…</h2>
          <p className="muted">Decompressing the workout from the link. Nothing is uploaded.</p>
        </div>
      </section>
    );
  }

  if (state.status === 'error') {
    return (
      <section className="panel error-panel" role="alert">
        <h2>That share link didn’t open</h2>
        <p>{state.message}</p>
        <p className="muted">
          Share links carry the workout in the address itself. If a chat app truncated the link,
          ask for a fresh copy.
        </p>
        <p>
          <Link className="text-link" to="/read">Open your own backup</Link>
        </p>
      </section>
    );
  }

  const value: ReaderValue = {
    data: state.data,
    fileName: 'Shared workout',
    units,
    setUnits,
    changeFile: () => navigate('/read'),
    clear: () => navigate('/read'),
    shared: true,
  };

  return (
    <ReaderContext.Provider value={value}>
      <header className="reader-head">
        <div className="reader-file">
          <div className="reader-file-icon" aria-hidden="true"><Share2 size={22} /></div>
          <div>
            <p className="eyebrow">Shared workout</p>
            <h1 className="reader-title">{formatLongDate(state.date)}</h1>
            <p className="reader-meta">Read-only · data encoded in the link, nothing uploaded</p>
          </div>
        </div>
        <div className="reader-actions">
          <div className="segmented" role="group" aria-label="Weight units">
            <button type="button" className={units === 'metric' ? 'active' : ''} onClick={() => setUnits('metric')}>kg</button>
            <button type="button" className={units === 'imperial' ? 'active' : ''} onClick={() => setUnits('imperial')}>lb</button>
          </div>
          <button type="button" className="ghost" onClick={() => navigate('/read')}>Open your own backup</button>
        </div>
      </header>

      <WorkoutDetailPage />
    </ReaderContext.Provider>
  );
}
