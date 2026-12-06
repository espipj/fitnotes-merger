import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, CalendarDays, Check, Clock3, Dumbbell, Flame, Share2, Trophy, X } from 'lucide-react';

import type { BackupSet, WorkoutExercise } from '../../core/read.js';
import { Empty, Panel, Stat } from '../components/Panel.js';
import {
  formatDistance,
  formatDuration,
  formatLongDate,
  formatVolume,
  formatWeight,
  number,
  plural,
} from '../lib/format.js';
import { copyToClipboard, currentShareBase, encodeWorkoutShare, workoutShareUrl } from '../lib/share.js';
import { PALETTE } from '../lib/theme.js';
import { useReader } from '../reader/ReaderContext.js';

function categoryColour(categoryId: number): string {
  return PALETTE[Math.abs(categoryId) % PALETTE.length];
}

function SetTable({ sets, units }: { sets: BackupSet[]; units: 'metric' | 'imperial' }) {
  return (
    <div className="table-scroll">
      <table className="data-table set-table">
        <thead>
          <tr>
            <th className="tight">#</th>
            <th>Weight</th>
            <th>Reps</th>
            <th>Distance</th>
            <th>Time</th>
            <th>Volume</th>
            <th>e1RM</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {sets.map((set, index) => {
            const volume = set.weightKg * set.reps;
            const e1rm = set.weightKg > 0 && set.reps > 0 ? set.weightKg * (1 + set.reps / 30) : 0;
            return (
              <tr key={set.id} className={set.isPr ? 'row-pr' : undefined}>
                <td className="tight num muted">{index + 1}</td>
                <td className="num">{set.weightKg ? formatWeight(set.weightKg, units) : '—'}</td>
                <td className="num">{set.reps || '—'}</td>
                <td className="num">{set.distanceKm ? formatDistance(set.distanceKm, units) : '—'}</td>
                <td className="num">{set.durationSeconds ? formatDuration(set.durationSeconds) : '—'}</td>
                <td className="num">{volume ? formatVolume(volume, units) : '—'}</td>
                <td className="num">{e1rm ? formatWeight(e1rm, units) : '—'}</td>
                <td className="tight">
                  {set.isPr ? <span className="badge badge-pr"><Trophy size={11} /> PR</span> : null}
                  {!set.isComplete ? <span className="badge badge-muted">partial</span> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ExerciseBlock({ exercise, units, linkToExercise }: { exercise: WorkoutExercise; units: 'metric' | 'imperial'; linkToExercise: boolean }) {
  return (
    <section className="exercise-block">
      <div className="exercise-head">
        <div>
          <h3>
            {linkToExercise
              ? <Link className="text-link-plain" to={`/read/exercises/${exercise.exerciseId}`}>{exercise.exercise}</Link>
              : exercise.exercise}
          </h3>
          {exercise.group ? <p className="exercise-group">{exercise.group}</p> : null}
        </div>
        <div className="exercise-totals">
          <span className="chip">{plural(exercise.sets.length, 'set')}</span>
          {exercise.volumeKg > 0 ? <span className="chip">{formatVolume(exercise.volumeKg, units)}</span> : null}
          {exercise.bestE1rmKg > 0 ? <span className="chip chip-accent">e1RM {formatWeight(exercise.bestE1rmKg, units)}</span> : null}
        </div>
      </div>
      <div className="exercise-accent" style={{ background: categoryColour(exercise.categoryId) }} />
      <SetTable sets={exercise.sets} units={units} />
    </section>
  );
}

export function WorkoutDetailPage() {
  const { date } = useParams();
  const { data, units, shared } = useReader();
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [copied, setCopied] = useState(false);
  const workout = data.workouts.find((entry) => entry.date === date);

  if (!workout) {
    return (
      <Panel title="Workout not found">
        <Empty title={`No workout on ${date ?? 'that date'}`}>
          <Link className="text-link" to="/read/workouts">Back to all workouts</Link>
        </Empty>
      </Panel>
    );
  }

  const buildShareLink = async (): Promise<void> => {
    setSharing(true);
    setShareError(null);
    try {
      const token = await encodeWorkoutShare(workout, units);
      const link = workoutShareUrl(currentShareBase(), workout.date, token);
      setShareLink(link);
      setCopied(await copyToClipboard(link));
    } catch (error) {
      setShareError(error instanceof Error ? error.message : String(error));
    } finally {
      setSharing(false);
    }
  };

  const copyLink = async (): Promise<void> => {
    if (!shareLink) return;
    setCopied(await copyToClipboard(shareLink));
  };

  return (
    <div className="page-stack">
      {shared ? null : <Link className="back-link" to="/read/workouts"><ArrowLeft size={15} /> All workouts</Link>}

      <header className="detail-head">
        {shared ? (
          workout.comment ? <p className="detail-note">{workout.comment}</p> : null
        ) : (
          <div>
            <p className="eyebrow">Workout</p>
            <h1>{formatLongDate(workout.date)}</h1>
            {workout.comment ? <p className="detail-note">{workout.comment}</p> : null}
          </div>
        )}
        <div className="detail-badges">
          {workout.prCount > 0 ? <span className="badge badge-pr"><Trophy size={12} /> {workout.prCount} PR</span> : null}
          <span className="chip">{plural(workout.exercises.length, 'exercise')}</span>
          <button
            type="button"
            className="ghost"
            onClick={buildShareLink}
            disabled={sharing}
            title="Create a link that contains this workout"
          >
            <Share2 size={14} /> {sharing ? 'Building…' : shareLink ? 'Share again' : 'Share'}
          </button>
        </div>
      </header>

      {shareError ? <p className="share-error" role="alert">{shareError}</p> : null}

      {shareLink ? (
        <section className="share-panel" aria-live="polite">
          <div className="share-panel-head">
            <Share2 size={16} />
            <div>
              <p className="share-title">{copied ? 'Link copied' : 'Share link ready'}</p>
              <p className="share-note">
                This link contains this workout only — no other history, no account. Anyone with
                the link can read it, so share it the way you would share a screenshot.
              </p>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Close share link"
              onClick={() => { setShareLink(null); setCopied(false); }}
            >
              <X size={15} />
            </button>
          </div>
          <div className="share-row">
            <input
              readOnly
              value={shareLink}
              onFocus={(event) => event.currentTarget.select()}
              aria-label="Workout share link"
            />
            <button type="button" className="ghost" onClick={copyLink}>
              {copied ? <><Check size={14} /> Copied</> : 'Copy'}
            </button>
          </div>
          <p className={`share-meta${shareLink.length > 8_000 ? ' share-warning' : ''}`}>
            {plural(shareLink.length, 'character')}
            {shareLink.length > 8_000
              ? ' · some messaging apps truncate links over ~8,000 characters'
              : ' · generated locally'}
          </p>
        </section>
      ) : null}

      <div className="stat-grid stat-grid-4">
        <Stat label="Sets" value={number(workout.totalSets)} icon={<Dumbbell size={17} />} />
        <Stat label="Reps" value={number(workout.totalReps)} icon={<CalendarDays size={17} />} />
        <Stat label="Volume" value={formatVolume(workout.volumeKg, units)} icon={<Flame size={17} />} />
        <Stat label="Duration" value={formatDuration(workout.durationSeconds)} icon={<Clock3 size={17} />} />
      </div>

      {workout.exercises.map((exercise) => (
        <ExerciseBlock
          key={`${workout.date}-${exercise.exerciseId}`}
          exercise={exercise}
          units={units}
          linkToExercise={!shared}
        />
      ))}
    </div>
  );
}
