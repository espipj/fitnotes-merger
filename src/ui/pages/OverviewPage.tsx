import { useMemo } from 'react';
import { Link } from 'react-router';
import { addWeeks, format, startOfWeek, subWeeks } from 'date-fns';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CalendarDays, Clock3, Dumbbell, Flame, Target, Trophy } from 'lucide-react';

import { Empty, Panel, Stat } from '../components/Panel.js';
import {
  formatDate,
  formatDuration,
  formatRelative,
  formatVolume,
  formatWeight,
  parseDate,
  percent,
  formatNumber,
  number,
  plural,
} from '../lib/format.js';
import { CHART, PALETTE, TOOLTIP_STYLE } from '../lib/theme.js';
import { useReader } from '../reader/ReaderContext.js';

const WEEKS = 16;

export function OverviewPage() {
  const { data, units } = useReader();
  const { summary, workouts, exercises, categories } = data;

  const weekly = useMemo(() => {
    const reference = parseDate(summary.lastDate ?? '') ?? new Date();
    const first = startOfWeek(subWeeks(reference, WEEKS - 1), { weekStartsOn: 1 });
    const buckets = Array.from({ length: WEEKS }, (_, index) => {
      const start = addWeeks(first, index);
      return {
        key: format(start, 'yyyy-MM-dd'),
        label: format(start, 'd MMM'),
        volumeKg: 0,
        sets: 0,
      };
    });
    const index = new Map(buckets.map((bucket) => [bucket.key, bucket]));
    for (const workout of workouts) {
      const date = parseDate(workout.date);
      if (!date) continue;
      const key = format(startOfWeek(date, { weekStartsOn: 1 }), 'yyyy-MM-dd');
      const bucket = index.get(key);
      if (!bucket) continue;
      bucket.volumeKg += workout.volumeKg;
      bucket.sets += workout.totalSets;
    }
    return buckets;
  }, [summary.lastDate, workouts]);

  const categorySplit = useMemo(() => {
    const names = new Map(categories.map((category) => [category.id, category.name]));
    const byCategory = new Map<string, number>();
    for (const exercise of exercises) {
      const name = names.get(exercise.exercise.categoryId) ?? exercise.exercise.category;
      byCategory.set(name, (byCategory.get(name) ?? 0) + exercise.volumeKg);
    }
    return [...byCategory.entries()]
      .filter(([, volume]) => volume > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, volumeKg]) => ({ name, volumeKg }));
  }, [categories, exercises]);

  const topLifts = useMemo(
    () => exercises.filter((exercise) => exercise.bestE1rmKg > 0).sort((a, b) => b.bestE1rmKg - a.bestE1rmKg).slice(0, 5),
    [exercises],
  );

  const recent = workouts.slice(0, 6);
  const categoryTotal = categorySplit.reduce((sum, entry) => sum + entry.volumeKg, 0);

  if (!workouts.length) {
    return (
      <Panel title="Overview">
        <Empty title="This backup has no logged sets">
          The file opened correctly, but there is no workout history to chart yet.
        </Empty>
      </Panel>
    );
  }

  return (
    <div className="page-stack">
      <div className="stat-grid">
        <Stat
          label="Workouts"
          value={formatNumber(summary.workouts)}
          hint={summary.firstDate ? `${formatDate(summary.firstDate)} → ${formatDate(summary.lastDate ?? '')}` : undefined}
          icon={<CalendarDays size={18} />}
        />
        <Stat
          label="Sets logged"
          value={formatNumber(summary.sets)}
          hint={`${formatNumber(summary.totalReps)} reps`}
          icon={<Dumbbell size={18} />}
        />
        <Stat
          label="Volume lifted"
          value={formatVolume(summary.totalVolumeKg, units)}
          hint="weight × reps"
          icon={<Flame size={18} />}
        />
        <Stat
          label="Time trained"
          value={formatDuration(summary.totalDurationSeconds)}
          hint={summary.totalDurationSeconds ? 'from workout timers' : 'no workout timers recorded'}
          icon={<Clock3 size={18} />}
        />
        <Stat
          label="Personal records"
          value={formatNumber(summary.prCount)}
          hint={`${formatNumber(summary.exercisesUsed)} exercises used`}
          icon={<Trophy size={18} />}
        />
        <Stat
          label="Last session"
          value={formatRelative(summary.lastDate ?? '')}
          hint={recent[0] ? `${plural(recent[0].totalSets, 'set')} · ${plural(recent[0].exercises.length, 'exercise')}` : undefined}
          icon={<Activity size={18} />}
        />
      </div>

      <div className="grid-2">
        <Panel title="Weekly volume" action={<span className="chip">last {WEEKS} weeks</span>}>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={weekly} margin={{ top: 6, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: CHART.axis, fontSize: 11 }} tickLine={false} axisLine={false} interval={1} />
                <YAxis tick={{ fill: CHART.axis, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(value: number) => formatNumber(value)} />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  cursor={{ fill: 'rgba(163, 230, 53, 0.06)' }}
                  formatter={(value: number) => [formatVolume(value, units), 'Volume']}
                />
                <Bar dataKey="volumeKg" fill={CHART.accentDeep} radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Where the volume goes">
          {categorySplit.length ? (
            <>
              <div className="chart-box chart-box-donut">
                <ResponsiveContainer width="100%" height={230}>
                  <PieChart>
                    <Pie data={categorySplit} dataKey="volumeKg" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={2} stroke="none">
                      {categorySplit.map((entry, index) => (
                        <Cell key={entry.name} fill={PALETTE[index % PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(value: number, name: string) => [formatVolume(value, units), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, color: CHART.axis }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="legend-list">
                {categorySplit.slice(0, 5).map((entry, index) => (
                  <li key={entry.name}>
                    <span className="legend-dot" style={{ background: PALETTE[index % PALETTE.length] }} />
                    <span className="legend-name">{entry.name}</span>
                    <span className="muted">{percent(entry.volumeKg, categoryTotal)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty title="No category volume yet" />
          )}
        </Panel>
      </div>

      <div className="grid-2">
        <Panel title="Recent workouts" action={<Link className="text-link" to="/read/workouts">All workouts →</Link>}>
          <ul className="workout-list">
            {recent.map((workout) => (
              <li key={workout.date}>
                <Link className="workout-row" to={`/read/workouts/${workout.date}`}>
                  <span className="workout-date">{formatDate(workout.date, 'EEE d MMM')}</span>
                  <span className="workout-names">
                    {workout.exercises.slice(0, 3).map((exercise) => exercise.exercise).join(' · ')}
                    {workout.exercises.length > 3 ? ` +${workout.exercises.length - 3}` : ''}
                  </span>
                  <span className="workout-stats">{formatVolume(workout.volumeKg, units)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Strongest estimated 1RM" action={<span className="chip">Epley</span>}>
          {topLifts.length ? (
            <ul className="lift-list">
              {topLifts.map((lift, index) => (
                <li key={lift.exercise.id}>
                  <span className="lift-rank">{index + 1}</span>
                  <Link className="lift-name" to={`/read/exercises/${lift.exercise.id}`}>{lift.exercise.name}</Link>
                  <span className="lift-value">{formatWeight(lift.bestE1rmKg, units)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No weighted sets yet" />
          )}
        </Panel>
      </div>

      {data.goals.length ? (
        <Panel title="Goals" action={<span className="chip">{plural(data.goals.length, 'goal')}</span>}>
          <ul className="goal-list">
            {data.goals.map((goal) => (
              <li key={goal.id}>
                <span className="goal-icon" aria-hidden="true"><Target size={15} /></span>
                <span className="goal-name">{goal.title || goal.exercise || 'Training goal'}</span>
                <span className="goal-target">
                  {goal.targetWeightKg > 0 ? formatWeight(goal.targetWeightKg, units) : ''}
                  {goal.reps > 0 ? ` × ${goal.reps}` : ''}
                  {goal.distanceKm > 0 ? ` · ${number(goal.distanceKm, 2)} km` : ''}
                </span>
                <span className="goal-date">{goal.targetDate ? formatDate(goal.targetDate) : '—'}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}
