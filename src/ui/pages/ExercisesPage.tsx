import { createColumnHelper } from '@tanstack/react-table';
import { Link } from 'react-router';

import type { AppFeatures } from '../lib/table.js';
import type { ExerciseStats } from '../../core/read.js';
import { DataTable } from '../components/DataTable.js';
import { Panel } from '../components/Panel.js';
import { formatDate, formatNumber, formatVolume, formatWeight } from '../lib/format.js';
import { useReader } from '../reader/ReaderContext.js';

const helper = createColumnHelper<AppFeatures, ExerciseStats>();

export function ExercisesPage() {
  const { data, units } = useReader();

  const columns = [
    helper.accessor((entry) => entry.exercise.name, {
      id: 'name',
      header: 'Exercise',
      sortFn: 'text',
      cell: (info) => (
        <Link className="cell-link" to={`/read/exercises/${info.row.original.exercise.id}`}>
          {info.getValue()}
        </Link>
      ),
    }),
    helper.accessor((entry) => entry.exercise.category, {
      id: 'category',
      header: 'Category',
      sortFn: 'text',
      cell: (info) => <span className="category-tag">{info.getValue()}</span>,
    }),
    helper.accessor('sets', { header: 'Sets', cell: (info) => <span className="num">{formatNumber(info.getValue())}</span> }),
    helper.accessor('workouts', { header: 'Workouts', cell: (info) => <span className="num">{formatNumber(info.getValue())}</span> }),
    helper.accessor('topWeightKg', { header: 'Top weight', cell: (info) => <span className="num">{info.getValue() ? formatWeight(info.getValue(), units) : '—'}</span> }),
    helper.accessor('bestE1rmKg', { header: 'Best e1RM', cell: (info) => <span className="num">{info.getValue() ? formatWeight(info.getValue(), units) : '—'}</span> }),
    helper.accessor('volumeKg', { header: 'Volume', cell: (info) => <span className="num">{formatVolume(info.getValue(), units)}</span> }),
    helper.accessor('lastDate', {
      header: 'Last done',
      cell: (info) => <span className="num">{info.getValue() ? formatDate(info.getValue(), 'd MMM yyyy') : '—'}</span>,
    }),
    helper.accessor('prCount', {
      header: 'PRs',
      cell: (info) => (info.getValue() ? <span className="badge badge-pr">{info.getValue()}</span> : <span className="muted">—</span>),
    }),
  ];

  return (
    <Panel title="Exercise library" action={<span className="chip">{data.summary.exercisesTotal} defined · {data.summary.exercisesUsed} used</span>}>
      <p className="hint">Every exercise in the backup, including the ones you have not logged yet. Click a row to see its progression.</p>
      <DataTable
        data={data.exercises}
        columns={columns}
        searchPlaceholder="Search exercises or categories…"
        pageSize={15}
        empty="No exercises match that search."
      />
    </Panel>
  );
}
