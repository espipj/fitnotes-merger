import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { createColumnHelper } from '@tanstack/react-table';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, Dumbbell, Flame, Target, Trophy } from 'lucide-react';

import type { BackupSet } from '../../core/read.js';
import type { AppFeatures } from '../lib/table.js';
import { DataTable } from '../components/DataTable.js';
import { Empty, Panel, Stat } from '../components/Panel.js';
import {
  estimateOneRepMax,
  formatDate,
  formatNumber,
  formatVolume,
  formatWeight,
  plural,
} from '../lib/format.js';
import { CHART, TOOLTIP_STYLE } from '../lib/theme.js';
import { useReader } from '../reader/ReaderContext.js';

const helper = createColumnHelper<AppFeatures, BackupSet>();

export function ExerciseDetailPage() {
  const { id } = useParams();
  const { data, units } = useReader();
  const exerciseId = Number(id);
  const stats = data.exercises.find((entry) => entry.exercise.id === exerciseId);

  const sets = useMemo(
    () => data.workouts.flatMap((workout) => workout.sets).filter((set) => set.exerciseId === exerciseId),
    [data.workouts, exerciseId],
  );

  const progression = useMemo(() => {
    const byDate = new Map<string, { date: string; e1rm: number; volume: number; top: number }>();
    for (const set of sets) {
      const e1rm = estimateOneRepMax(set.weightKg, set.reps);
      const entry = byDate.get(set.date) ?? { date: set.date, e1rm: 0, volume: 0, top: 0 };
      entry.e1rm = Math.max(entry.e1rm, e1rm);
      entry.volume += set.weightKg * set.reps;
      entry.top = Math.max(entry.top, set.weightKg);
      byDate.set(set.date, entry);
    }
    return [...byDate.values()].filter((entry) => entry.e1rm > 0).sort((a, b) => a.date.localeCompare(b.date));
  }, [sets]);

  const columns = useMemo(
    () => [
      helper.accessor('date', {
        header: 'Date',
        sortFn: 'alphanumeric',
        cell: (info) => (
          <Link className="cell-link" to={`/read/workouts/${info.getValue()}`}>
            {formatDate(info.getValue(), 'd MMM yyyy')}
          </Link>
        ),
      }),
      helper.accessor('weightKg', { header: 'Weight', cell: (info) => <span className="num">{formatWeight(info.getValue(), units)}</span> }),
      helper.accessor('reps', { header: 'Reps', cell: (info) => <span className="num">{info.getValue() || '—'}</span> }),
      helper.accessor((set) => estimateOneRepMax(set.weightKg, set.reps), {
        id: 'e1rm',
        header: 'e1RM',
        cell: (info) => <span className="num">{info.getValue() ? formatWeight(info.getValue(), units) : '—'}</span>,
      }),
      helper.accessor((set) => set.weightKg * set.reps, {
        id: 'volume',
        header: 'Volume',
        cell: (info) => <span className="num">{info.getValue() ? formatVolume(info.getValue(), units) : '—'}</span>,
      }),
      helper.accessor('isPr', {
        header: 'PR',
        cell: (info) => (info.getValue() ? <span className="badge badge-pr"><Trophy size={11} /> PR</span> : <span className="muted">—</span>),
      }),
    ],
    [units],
  );

  if (!stats) {
    return (
      <Panel title="Exercise not found">
        <Empty title={`No exercise with id ${id ?? '?'}`}>
          <Link className="text-link" to="/read/exercises">Back to the exercise library</Link>
        </Empty>
      </Panel>
    );
  }

  return (
    <div className="page-stack">
      <Link className="back-link" to="/read/exercises"><ArrowLeft size={15} /> Exercise library</Link>

      <header className="detail-head">
        <div>
          <p className="eyebrow">{stats.exercise.category}</p>
          <h1>{stats.exercise.name}</h1>
          {stats.exercise.notes ? <p className="detail-note">{stats.exercise.notes}</p> : null}
        </div>
        <div className="detail-badges">
          {stats.exercise.favourite ? <span className="badge badge-pr">Favourite</span> : null}
          <span className="chip">{plural(stats.workouts, 'workout')}</span>
        </div>
      </header>

      <div className="stat-grid stat-grid-4">
        <Stat label="Sets" value={formatNumber(stats.sets)} icon={<Dumbbell size={17} />} />
        <Stat label="Top weight" value={formatWeight(stats.topWeightKg, units)} hint={stats.topReps ? `${stats.topReps} reps at top weight` : undefined} icon={<Target size={17} />} />
        <Stat label="Best e1RM" value={formatWeight(stats.bestE1rmKg, units)} icon={<Trophy size={17} />} />
        <Stat label="Total volume" value={formatVolume(stats.volumeKg, units)} icon={<Flame size={17} />} />
      </div>

      <Panel title="Estimated 1RM over time" action={<span className="chip">Epley · best set per day</span>}>
        {progression.length > 1 ? (
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={progression} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: CHART.axis, fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value: string) => formatDate(value, 'd MMM')}
                  minTickGap={28}
                />
                <YAxis tick={{ fill: CHART.axis, fontSize: 11 }} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelFormatter={(value: string) => formatDate(value, 'd MMM yyyy')}
                  formatter={(value: number) => [formatWeight(value, units), 'e1RM']}
                />
                <Line type="monotone" dataKey="e1rm" stroke={CHART.accent} strokeWidth={2.4} dot={{ r: 2.5, fill: CHART.accent }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <Empty title="Not enough weighted sets to chart a progression" />
        )}
      </Panel>

      <Panel title="Set history" action={<span className="chip">{plural(sets.length, 'set')}</span>}>
        <DataTable
          data={sets}
          columns={columns}
          searchPlaceholder="Search by date…"
          pageSize={20}
          empty="No sets logged for this exercise."
        />
      </Panel>
    </div>
  );
}
