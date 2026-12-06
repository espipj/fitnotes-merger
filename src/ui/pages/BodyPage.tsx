import { useMemo } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, Scale, TrendingDown, TrendingUp } from 'lucide-react';

import { Empty, Panel, Stat } from '../components/Panel.js';
import { formatDate, formatWeight, number, weightUnit, weightValue } from '../lib/format.js';
import { CHART, PALETTE, TOOLTIP_STYLE } from '../lib/theme.js';
import { useReader } from '../reader/ReaderContext.js';

function signedWeight(kg: number, units: 'metric' | 'imperial'): string {
  if (!Number.isFinite(kg) || kg === 0) return 'no change';
  return `${kg > 0 ? '+' : '−'}${formatWeight(Math.abs(kg), units)}`;
}

export function BodyPage() {
  const { data, units } = useReader();
  const { bodyWeights, measurements } = data;

  const chartData = useMemo(
    () =>
      bodyWeights.map((entry) => ({
        date: entry.date,
        weight: weightValue(entry.weightKg, units),
        fat: entry.bodyFat,
      })),
    [bodyWeights, units],
  );

  const hasFat = bodyWeights.some((entry) => entry.bodyFat != null);
  const latest = bodyWeights.at(-1);
  const first = bodyWeights[0];
  const thirtyDaysAgo = latest ? new Date(new Date(`${latest.date}T00:00:00`).getTime() - 30 * 86400000).toISOString().slice(0, 10) : '';
  const recent = bodyWeights.filter((entry) => entry.date >= thirtyDaysAgo);

  if (!bodyWeights.length && !measurements.length) {
    return (
      <Panel title="Body">
        <Empty title="No body measurements in this backup">
          Log body weight or measurements in FitNotes, take a fresh backup, then open it here.
        </Empty>
      </Panel>
    );
  }

  return (
    <div className="page-stack">
      {latest ? (
        <div className="stat-grid stat-grid-4">
          <Stat label="Latest weight" value={formatWeight(latest.weightKg, units)} hint={formatDate(latest.date)} icon={<Scale size={17} />} />
          <Stat label="Since first entry" value={signedWeight(latest.weightKg - (first?.weightKg ?? latest.weightKg), units)} hint={first ? `from ${formatWeight(first.weightKg, units)}` : undefined} icon={(latest.weightKg - (first?.weightKg ?? latest.weightKg)) <= 0 ? <TrendingDown size={17} /> : <TrendingUp size={17} />} />
          <Stat
            label="Last 30 days"
            value={recent.length > 1 ? signedWeight(latest.weightKg - recent[0].weightKg, units) : '—'}
            hint={recent.length > 1 ? `from ${formatWeight(recent[0].weightKg, units)}` : 'not enough entries'}
            icon={<Activity size={17} />}
          />
          <Stat label="Body fat" value={latest.bodyFat != null ? `${number(latest.bodyFat, 1)}%` : '—'} hint={`${bodyWeights.length} weigh-ins`} icon={<Activity size={17} />} />
        </div>
      ) : null}

      {bodyWeights.length > 1 ? (
        <Panel title="Body weight" action={hasFat ? <span className="chip">weight + body fat</span> : <span className="chip">{units === 'metric' ? 'kg' : 'lb'}</span>}>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={270}>
              <LineChart data={chartData} margin={{ top: 8, right: hasFat ? 22 : 8, left: -14, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: CHART.axis, fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value: string) => formatDate(value, 'd MMM')}
                  minTickGap={32}
                />
                <YAxis yAxisId="weight" tick={{ fill: CHART.axis, fontSize: 11 }} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
                {hasFat ? <YAxis yAxisId="fat" orientation="right" tick={{ fill: CHART.axis, fontSize: 11 }} tickLine={false} axisLine={false} domain={['auto', 'auto']} unit="%" /> : null}
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  labelFormatter={(value: string) => formatDate(value, 'd MMM yyyy')}
                  formatter={(value: number, name: string) => (name === 'fat' ? [`${number(value, 1)}%`, 'Body fat'] : [`${number(value, 1)} ${weightUnit(units)}`, 'Weight'])}
                />
                <Line yAxisId="weight" type="monotone" dataKey="weight" name="weight" stroke={CHART.accent} strokeWidth={2.4} dot={{ r: 2.2, fill: CHART.accent }} activeDot={{ r: 5 }} connectNulls />
                {hasFat ? <Line yAxisId="fat" type="monotone" dataKey="fat" name="fat" stroke={CHART.blue} strokeWidth={2} dot={false} connectNulls /> : null}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      ) : null}

      {measurements.length ? (
        <Panel title="Measurements" action={<span className="chip">{measurements.length} tracked</span>}>
          <div className="measurement-grid">
            {measurements.map((measurement) => {
              const last = measurement.entries.at(-1);
              const before = measurement.entries[0];
              const delta = last && before ? last.value - before.value : 0;
              return (
                <div className="measurement-card" key={measurement.id}>
                  <div className="measurement-top">
                    <span className="measurement-name">{measurement.name}</span>
                    <span className="measurement-value">{number(last?.value ?? 0, 1)} <small>{measurement.unit}</small></span>
                  </div>
                  <div className="measurement-meta">
                    <span>{last ? formatDate(last.date) : '—'}</span>
                    <span className={delta < 0 ? 'down' : delta > 0 ? 'up' : 'muted'}>
                      {delta === 0 ? '—' : `${delta > 0 ? '+' : '−'}${number(Math.abs(delta), 1)} ${measurement.unit}`}
                    </span>
                  </div>
                  {measurement.entries.length > 1 ? (
                    <MiniSparkline values={measurement.entries.map((entry) => entry.value)} colour={PALETTE[measurement.id % PALETTE.length]} />
                  ) : null}
                </div>
              );
            })}
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

function MiniSparkline({ values, colour }: { values: number[]; colour: string }) {
  const points = values.map((value, index) => ({ index, value }));
  const min = Math.min(...values);
  const max = Math.max(...values);
  return (
    <div className="sparkline" aria-hidden="true">
      <ResponsiveContainer width="100%" height={44}>
        <LineChart data={points} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
          <YAxis hide domain={[min === max ? min - 1 : min, min === max ? max + 1 : max]} />
          <Line type="monotone" dataKey="value" stroke={colour} strokeWidth={1.8} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
