import { Link, useParams } from 'react-router';
import { ArrowLeft, CalendarDays, Clock3, Dumbbell, Flame, Trophy } from 'lucide-react';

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

function ExerciseBlock({ exercise, units }: { exercise: WorkoutExercise; units: 'metric' | 'imperial' }) {
  return (
    <section className="exercise-block">
      <div className="exercise-head">
        <div>
          <h3>
            <Link className="text-link-plain" to={`/read/exercises/${exercise.exerciseId}`}>{exercise.exercise}</Link>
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
  const { data, units } = useReader();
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

  return (
    <div className="page-stack">
      <Link className="back-link" to="/read/workouts"><ArrowLeft size={15} /> All workouts</Link>

      <header className="detail-head">
        <div>
          <p className="eyebrow">Workout</p>
          <h1>{formatLongDate(workout.date)}</h1>
          {workout.comment ? <p className="detail-note">{workout.comment}</p> : null}
        </div>
        <div className="detail-badges">
          {workout.prCount > 0 ? <span className="badge badge-pr"><Trophy size={12} /> {workout.prCount} PR</span> : null}
          <span className="chip">{plural(workout.exercises.length, 'exercise')}</span>
        </div>
      </header>

      <div className="stat-grid stat-grid-4">
        <Stat label="Sets" value={number(workout.totalSets)} icon={<Dumbbell size={17} />} />
        <Stat label="Reps" value={number(workout.totalReps)} icon={<CalendarDays size={17} />} />
        <Stat label="Volume" value={formatVolume(workout.volumeKg, units)} icon={<Flame size={17} />} />
        <Stat label="Duration" value={formatDuration(workout.durationSeconds)} icon={<Clock3 size={17} />} />
      </div>

      {workout.exercises.map((exercise) => (
        <ExerciseBlock key={`${workout.date}-${exercise.exerciseId}`} exercise={exercise} units={units} />
      ))}
    </div>
  );
}
