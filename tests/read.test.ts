import test from 'node:test';
import assert from 'node:assert/strict';

import { buildBackup, category, exercise, workoutSet } from './helpers.js';
import { estimateOneRepMax, readBackup } from '../src/core/read.js';

test('reads a full backup into workouts, exercises, body data and routines', async () => {
  const bytes = await buildBackup({
    Category: [category('Chest', 1), category('Back', 2)],
    exercise: [
      exercise('Bench Press', 1, 1, { notes: 'Pause on the chest', is_favourite: 1 }),
      exercise('Barbell Row', 2, 2),
    ],
    training_log: [
      workoutSet(1, '2026-01-10', 1, { metric_weight: 100, reps: 5, is_personal_record: 1 }),
      workoutSet(1, '2026-01-10', 2, { metric_weight: 100, reps: 5 }),
      workoutSet(2, '2026-01-12', 3, { metric_weight: 80, reps: 8 }),
    ],
    WorkoutTime: [{ _id: 1, workout_date: '2026-01-10', start_date_time: '2026-01-10 18:00:00', end_date_time: '2026-01-10 19:00:00' }],
    WorkoutComment: [{ _id: 1, date: '2026-01-10', comment: 'Felt strong' }],
    BodyWeight: [
      { _id: 1, date: '2026-01-09', body_weight_metric: 80.5, body_fat: 15.2, comments: null },
      { _id: 2, date: '2026-01-11', body_weight_metric: 80.1, body_fat: 0, comments: 'morning' },
    ],
    MeasurementUnit: [{ _id: 1, type: 2, long_name: 'Centimetres', short_name: 'cm' }],
    Measurement: [{ _id: 1, name: 'Waist', unit_id: 1, goal_type: 0, goal_value: 0, custom: 0, enabled: 1, sort_order: 0 }],
    MeasurementRecord: [{ _id: 1, measurement_id: 1, date: '2026-01-01', time: '08:00', value: 84, comment: null }],
    Routine: [{ _id: 1, name: 'Push', notes: 'Monday' }],
    RoutineSection: [{ _id: 1, routine_id: 1, name: 'Main', sort_order: 0 }],
    RoutineSectionExercise: [{ _id: 1, routine_section_id: 1, exercise_id: 1, sort_order: 0, populate_sets_type: 0 }],
    RoutineSectionExerciseSet: [{ _id: 1, routine_section_exercise_id: 1, metric_weight: 60, reps: 5, sort_order: 0, distance: 0, duration_seconds: 0, unit: 0 }],
    Goal: [{ _id: 1, type_id: 1, exercise_id: 1, metric_weight: 140, reps: 5, unit: 0, title: 'Bench 140', sort_order: 0, distance: 0, duration_seconds: 0, target_date: '2026-06-01', start_date: '2026-01-01' }],
  });

  const data = await readBackup(bytes);

  assert.equal(data.summary.workouts, 2);
  assert.equal(data.summary.sets, 3);
  assert.equal(data.summary.firstDate, '2026-01-10');
  assert.equal(data.summary.lastDate, '2026-01-12');
  assert.equal(data.summary.totalVolumeKg, 100 * 5 + 100 * 5 + 80 * 8);
  assert.equal(data.summary.prCount, 1);

  assert.deepEqual(data.workouts.map((workout) => workout.date), ['2026-01-12', '2026-01-10']);
  const first = data.workouts[1];
  assert.equal(first.durationSeconds, 3600);
  assert.equal(first.comment, 'Felt strong');
  assert.equal(first.prCount, 1);
  assert.equal(first.exercises.length, 1);
  assert.equal(first.exercises[0].exercise, 'Bench Press');

  const bench = data.exercises.find((entry) => entry.exercise.name === 'Bench Press');
  assert.ok(bench);
  assert.equal(bench.sets, 2);
  assert.equal(bench.workouts, 1);
  assert.equal(bench.topWeightKg, 100);
  assert.equal(bench.topReps, 5);
  assert.equal(bench.prCount, 1);
  assert.equal(bench.exercise.category, 'Chest');
  assert.equal(bench.exercise.notes, 'Pause on the chest');
  assert.equal(bench.exercise.favourite, true);
  assert.ok(Math.abs(bench.bestE1rmKg - estimateOneRepMax(100, 5)) < 1e-9);

  assert.equal(data.bodyWeights.length, 2);
  assert.equal(data.bodyWeights[0].bodyFat, 15.2);
  assert.equal(data.bodyWeights[1].bodyFat, null);

  assert.equal(data.measurements.length, 1);
  assert.equal(data.measurements[0].unit, 'cm');
  assert.equal(data.measurements[0].entries[0].value, 84);

  assert.equal(data.routines.length, 1);
  assert.equal(data.routines[0].name, 'Push');
  assert.equal(data.routines[0].sections[0].exercises[0].exercise, 'Bench Press');
  assert.equal(data.routines[0].sections[0].exercises[0].sets[0].weightKg, 60);

  assert.equal(data.goals.length, 1);
  assert.equal(data.goals[0].exercise, 'Bench Press');
  assert.equal(data.goals[0].targetWeightKg, 140);
});

test('optional tables can be missing without breaking the read model', async () => {
  const bytes = await buildBackup({
    exercise: [exercise('Squat', 0, 1)],
    training_log: [workoutSet(1, '2026-02-01', 1, { metric_weight: 120, reps: 3 })],
  });

  const data = await readBackup(bytes);

  assert.equal(data.summary.workouts, 1);
  assert.equal(data.summary.sets, 1);
  assert.equal(data.exercises[0].exercise.category, 'Uncategorised');
  assert.equal(data.workouts[0].durationSeconds, 0);
  assert.deepEqual(data.bodyWeights, []);
  assert.deepEqual(data.measurements, []);
  assert.deepEqual(data.routines, []);
  assert.deepEqual(data.goals, []);
});

test('rejects bytes that are not a SQLite FitNotes backup', async () => {
  await assert.rejects(() => readBackup(new Uint8Array([1, 2, 3, 4])), /not a FitNotes backup|database|file is encrypted/i);
});
