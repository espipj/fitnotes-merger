import { createColumnHelper } from '@tanstack/react-table';
import { Link } from 'react-router';
import { CalendarRange, Dumbbell, Flame } from 'lucide-react';

import type { BackupWorkout } from '../../core/read.js';
import { DataTable } from '../components/DataTable.js';
import { Panel } from '../components/Panel.js';
import { formatDate, formatDuration, formatNumber, formatVolume } from '../lib/format.js';
import { useReader } from '../reader/ReaderContext.js';

const helper = createColumnHelper<import('../lib/table.js').AppFeatures, BackupWorkout>();

export function WorkoutsPage() {
  const { data, units } = useReader();

  const columns = [
    helper.accessor('date', {
      header: 'Date',
      sortFn: 'alphanumeric',
      cell: (info) => (
        <Link className="cell-link" to={`/read/workouts/${info.getValue()}`}>
          {formatDate(info.getValue(), 'EEE d MMM yyyy')}
        </Link>
      ),
    }),
    helper.accessor((workout) => workout.exercises.map((exercise) => exercise.exercise).join(', '), {
      id: 'exercises',
      header: 'Exercises',
      sortFn: 'text',
      cell: (info) => {
        const workout = info.row.original;
        return (
          <span className="cell-exercises">
            {workout.exercises.slice(0, 3).map((exercise) => (
              <span key={exercise.exerciseId} className="exercise-pill">{exercise.exercise}</span>
            ))}
            {workout.exercises.length > 3 ? <span className="muted">+{workout.exercises.length - 3} more</span> : null}
          </span>
        );
      },
    }),
    helper.accessor('totalSets', {
      header: 'Sets',
      cell: (info) => <span className="num">{formatNumber(info.getValue())}</span>,
    }),
    helper.accessor('totalReps', {
      header: 'Reps',
      cell: (info) => <span className="num">{formatNumber(info.getValue())}</span>,
    }),
    helper.accessor('volumeKg', {
      header: 'Volume',
      cell: (info) => <span className="num">{formatVolume(info.getValue(), units)}</span>,
    }),
    helper.accessor('durationSeconds', {
      header: 'Time',
      cell: (info) => <span className="num">{formatDuration(info.getValue())}</span>,
    }),
    helper.accessor('prCount', {
      header: 'PRs',
      cell: (info) => (info.getValue() > 0 ? <span className="badge badge-pr">{info.getValue()}</span> : <span className="muted">—</span>),
    }),
    helper.display({
      id: 'actions',
      header: '',
      cell: (info) => <Link className="text-link" to={`/read/workouts/${info.row.original.date}`}>Open</Link>,
    }),
  ];

  return (
    <div className="page-stack">
      <div className="stat-strip">
        <div className="stat-inline"><CalendarRange size={16} /> {formatNumber(data.summary.workouts)} workouts</div>
        <div className="stat-inline"><Dumbbell size={16} /> {formatNumber(data.summary.sets)} sets</div>
        <div className="stat-inline"><Flame size={16} /> {formatVolume(data.summary.totalVolumeKg, units)} lifted</div>
      </div>

      <Panel title="Workout history" action={<span className="chip">{formatDate(data.summary.firstDate ?? '', 'd MMM yyyy')} → {formatDate(data.summary.lastDate ?? '', 'd MMM yyyy')}</span>}>
        <DataTable
          data={data.workouts}
          columns={columns}
          searchPlaceholder="Search by exercise…"
          pageSize={12}
          empty="No workouts match that search."
        />
      </Panel>
    </div>
  );
}
