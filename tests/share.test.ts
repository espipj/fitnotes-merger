import test from 'node:test';
import assert from 'node:assert/strict';

import type { BackupSet, BackupWorkout } from '../src/core/read.js';
import {
  ShareLinkError,
  decodeWorkoutShare,
  encodeWorkoutShare,
  workoutShareUrl,
} from '../src/ui/lib/share.js';

const benchSets: BackupSet[] = [
  {
    id: 1, exerciseId: 11, exercise: 'Bench Press', categoryId: 1, date: '2026-01-10',
    weightKg: 100, reps: 5, unit: 0, distanceKm: 0, durationSeconds: 0, isPr: true, isComplete: true,
  },
  {
    id: 2, exerciseId: 11, exercise: 'Bench Press', categoryId: 1, date: '2026-01-10',
    weightKg: 100, reps: 5, unit: 0, distanceKm: 0, durationSeconds: 0, isPr: false, isComplete: true,
  },
];

const rowSet: BackupSet = {
  id: 3, exerciseId: 22, exercise: 'Barbell Row', categoryId: 2, date: '2026-01-10',
  weightKg: 80, reps: 8, unit: 0, distanceKm: 0, durationSeconds: 0, isPr: false, isComplete: true,
};

const workout: BackupWorkout = {
  date: '2026-01-10',
  sets: [...benchSets, rowSet],
  exercises: [
    {
      exerciseId: 11,
      exercise: 'Bench Press',
      categoryId: 1,
      group: 'Chest / Push',
      sets: benchSets,
      volumeKg: 1_000,
      topWeightKg: 100,
      reps: 10,
      bestE1rmKg: 100 * (1 + 5 / 30),
    },
    {
      exerciseId: 22,
      exercise: 'Barbell Row',
      categoryId: 2,
      group: null,
      sets: [rowSet],
      volumeKg: 640,
      topWeightKg: 80,
      reps: 8,
      bestE1rmKg: 80 * (1 + 8 / 30),
    },
  ],
  volumeKg: 1_640,
  totalReps: 18,
  totalSets: 3,
  durationSeconds: 3_600,
  startTime: '2026-01-10 18:00:00',
  endTime: '2026-01-10 19:00:00',
  comment: 'Felt strong',
  prCount: 1,
};

test('workout share tokens round-trip the workout and units', async () => {
  for (const units of ['metric', 'imperial'] as const) {
    const token = await encodeWorkoutShare(workout, units);
    const decoded = await decodeWorkoutShare(token);

    assert.equal(decoded.units, units);
    assert.equal(decoded.workout.date, '2026-01-10');
    assert.equal(decoded.workout.comment, 'Felt strong');
    assert.equal(decoded.workout.durationSeconds, 3_600);
    assert.equal(decoded.workout.prCount, 1);
    assert.equal(decoded.workout.totalSets, 3);
    assert.equal(decoded.workout.totalReps, 18);
    assert.equal(decoded.workout.volumeKg, 1_640);
    assert.equal(decoded.workout.startTime, null);

    assert.deepEqual(decoded.workout.exercises.map((entry) => entry.exercise), ['Bench Press', 'Barbell Row']);
    assert.equal(decoded.workout.exercises[0].group, 'Chest / Push');
    assert.equal(decoded.workout.exercises[0].sets.length, 2);
    assert.equal(decoded.workout.exercises[0].volumeKg, 1_000);
    assert.equal(decoded.workout.exercises[0].bestE1rmKg, 100 * (1 + 5 / 30));
    assert.equal(decoded.workout.exercises[1].group, null);
    assert.equal(decoded.workout.exercises[1].sets[0].exerciseId, 22);
    assert.equal(decoded.workout.exercises[1].sets[0].date, '2026-01-10');
    assert.equal(decoded.workout.exercises[0].sets[0].isPr, true);
    assert.equal(decoded.workout.exercises[0].sets[1].isPr, false);
  }
});

test('share links keep the date visible in the path', async () => {
  const token = await encodeWorkoutShare(workout, 'metric');
  const url = workoutShareUrl('https://espipj.github.io/fitnotes-merger/', '2026-01-10', token);

  assert.ok(url.startsWith('https://espipj.github.io/fitnotes-merger/#/share/workout/2026-01-10?d='));
  assert.ok(url.length < 10_000);
});

test('invalid share links are rejected with a friendly error', async () => {
  await assert.rejects(() => decodeWorkoutShare(''), ShareLinkError);
  await assert.rejects(() => decodeWorkoutShare('not base64!'), /not valid/);
  await assert.rejects(() => decodeWorkoutShare('a'.repeat(120_001)), /too long/);
  await assert.rejects(() => decodeWorkoutShare(btoa('not gzip').replace(/=+$/, '')), /not valid/);
});

test('truncated tokens and malformed payloads do not open', async () => {
  const token = await encodeWorkoutShare(workout, 'metric');
  await assert.rejects(() => decodeWorkoutShare(token.slice(0, token.length - 12)), /not valid/);

  const wrongVersion = await gzipToken({ v: 2, kind: 'workout', units: 'metric', workout: {} });
  await assert.rejects(() => decodeWorkoutShare(wrongVersion), /not valid/);

  const badDate = await gzipToken({
    v: 1,
    kind: 'workout',
    units: 'metric',
    workout: { date: 'someday', comment: null, durationSeconds: 0, prCount: 0, exercises: [] },
  });
  await assert.rejects(() => decodeWorkoutShare(badDate), /not valid/);

  const badSet = await gzipToken({
    v: 1,
    kind: 'workout',
    units: 'metric',
    workout: {
      date: '2026-01-10',
      comment: null,
      durationSeconds: 0,
      prCount: 0,
      exercises: [{ exerciseId: 1, exercise: 'Squat', categoryId: 0, group: null, sets: [{ id: 1 }] }],
    },
  });
  await assert.rejects(() => decodeWorkoutShare(badSet), /not valid/);
});

async function gzipToken(value: unknown): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(value));
  const stream = new Blob([json as unknown as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
