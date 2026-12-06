/**
 * Read model for a single FitNotes backup.
 *
 * The merge engine only needs to know how rows relate to each other. The
 * browser reader needs the opposite: a denormalised, presentation-friendly
 * snapshot of one backup. Everything in this module is plain data, so it can
 * be unit tested in Node and cached in the UI without keeping a sql.js handle
 * alive.
 *
 * Unit conventions, matching FitNotes' own CSV export:
 *  - `training_log.metric_weight` is kilograms,
 *  - `training_log.distance` is kilometres,
 *  - `training_log.duration_seconds` is seconds,
 *  - `BodyWeight.body_weight_metric` is kilograms.
 */

import type { Database as SqlJsDatabase } from 'sql.js';

import { openDatabase } from './sqlite.js';
import { schema, select, type DbRow } from './db.js';

export interface BackupCategory {
  id: number;
  name: string;
  colour: number;
  sortOrder: number;
}

export interface BackupExercise {
  id: number;
  name: string;
  categoryId: number;
  category: string;
  notes: string | null;
  weightUnitId: number;
  favourite: boolean;
}

export interface BackupSet {
  id: number;
  exerciseId: number;
  exercise: string;
  categoryId: number;
  date: string;
  weightKg: number;
  reps: number;
  unit: number;
  distanceKm: number;
  durationSeconds: number;
  isPr: boolean;
  isComplete: boolean;
}

export interface WorkoutExercise {
  exerciseId: number;
  exercise: string;
  categoryId: number;
  group: string | null;
  sets: BackupSet[];
  volumeKg: number;
  topWeightKg: number;
  reps: number;
  bestE1rmKg: number;
}

export interface BackupWorkout {
  date: string;
  sets: BackupSet[];
  exercises: WorkoutExercise[];
  volumeKg: number;
  totalReps: number;
  totalSets: number;
  durationSeconds: number;
  startTime: string | null;
  endTime: string | null;
  comment: string | null;
  prCount: number;
}

export interface ExerciseStats {
  exercise: BackupExercise;
  sets: number;
  workouts: number;
  volumeKg: number;
  topWeightKg: number;
  bestE1rmKg: number;
  topReps: number;
  prCount: number;
  firstDate: string | null;
  lastDate: string | null;
}

export interface BodyWeightEntry {
  id: number;
  date: string;
  weightKg: number;
  bodyFat: number | null;
  comment: string | null;
}

export interface MeasurementValue {
  id: number;
  date: string;
  time: string;
  value: number;
  comment: string | null;
}

export interface BackupMeasurement {
  id: number;
  name: string;
  unit: string;
  unitType: number;
  entries: MeasurementValue[];
}

export interface RoutineSet {
  id: number;
  weightKg: number;
  reps: number;
  distanceKm: number;
  durationSeconds: number;
}

export interface RoutineExercise {
  id: number;
  exerciseId: number;
  exercise: string;
  sets: RoutineSet[];
}

export interface RoutineSection {
  id: number;
  name: string;
  exercises: RoutineExercise[];
}

export interface BackupRoutine {
  id: number;
  name: string;
  notes: string | null;
  sections: RoutineSection[];
}

export interface BackupGoal {
  id: number;
  title: string | null;
  exercise: string | null;
  typeId: number;
  targetWeightKg: number;
  reps: number;
  targetDate: string | null;
  startDate: string | null;
  distanceKm: number;
  durationSeconds: number;
}

export interface BackupSummary {
  fileSize: number;
  userVersion: number;
  tables: number;
  workouts: number;
  sets: number;
  exercisesUsed: number;
  exercisesTotal: number;
  firstDate: string | null;
  lastDate: string | null;
  totalVolumeKg: number;
  totalReps: number;
  totalDurationSeconds: number;
  prCount: number;
  bodyWeightEntries: number;
  measurementEntries: number;
  routines: number;
  goals: number;
  metric: boolean;
}

export interface BackupData {
  summary: BackupSummary;
  categories: BackupCategory[];
  workouts: BackupWorkout[];
  exercises: ExerciseStats[];
  bodyWeights: BodyWeightEntry[];
  measurements: BackupMeasurement[];
  routines: BackupRoutine[];
  goals: BackupGoal[];
}

type Row = DbRow;

const num = (row: Row, key: string, fallback = 0): number => {
  const value = row[key];
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const str = (row: Row, key: string): string => (row[key] == null ? '' : String(row[key]));

const nullableStr = (row: Row, key: string): string | null => {
  const value = row[key];
  return value == null || value === '' ? null : String(value);
};

/** Epley estimate, only meaningful for weighted sets with reps. */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  return weightKg * (1 + reps / 30);
}

function tableNames(db: SqlJsDatabase): Set<string> {
  return new Set(schema(db).keys());
}

function has(tables: Set<string>, name: string): boolean {
  return tables.has(name);
}

function readCategories(db: SqlJsDatabase, tables: Set<string>): BackupCategory[] {
  if (!has(tables, 'Category')) return [];
  return select(db, 'SELECT * FROM Category ORDER BY sort_order, name').map((row) => ({
    id: num(row, '_id'),
    name: str(row, 'name'),
    colour: num(row, 'colour'),
    sortOrder: num(row, 'sort_order'),
  }));
}

function readExercises(db: SqlJsDatabase, tables: Set<string>, categories: BackupCategory[]): BackupExercise[] {
  if (!has(tables, 'exercise')) return [];
  const categoryName = new Map(categories.map((category) => [category.id, category.name]));
  return select(db, 'SELECT * FROM exercise ORDER BY name').map((row) => {
    const categoryId = num(row, 'category_id');
    return {
      id: num(row, '_id'),
      name: str(row, 'name'),
      categoryId,
      category: categoryName.get(categoryId) ?? 'Uncategorised',
      notes: nullableStr(row, 'notes'),
      weightUnitId: num(row, 'weight_unit_id'),
      favourite: num(row, 'is_favourite') !== 0,
    };
  });
}

function readWorkoutTimes(db: SqlJsDatabase, tables: Set<string>): Map<string, { start: string; end: string }> {
  const times = new Map<string, { start: string; end: string }>();
  if (!has(tables, 'WorkoutTime')) return times;
  for (const row of select(db, 'SELECT * FROM WorkoutTime')) {
    const date = str(row, 'workout_date');
    if (date) times.set(date, { start: str(row, 'start_date_time'), end: str(row, 'end_date_time') });
  }
  return times;
}

function readWorkoutComments(db: SqlJsDatabase, tables: Set<string>): Map<string, string> {
  const comments = new Map<string, string>();
  if (!has(tables, 'WorkoutComment')) return comments;
  for (const row of select(db, 'SELECT * FROM WorkoutComment ORDER BY _id')) {
    const date = str(row, 'date');
    if (date) comments.set(date, str(row, 'comment'));
  }
  return comments;
}

function readWorkoutGroups(db: SqlJsDatabase, tables: Set<string>): Map<string, string> {
  if (!has(tables, 'WorkoutGroup') || !has(tables, 'WorkoutGroupExercise')) return new Map();
  const names = new Map<number, string>();
  for (const row of select(db, 'SELECT _id, name FROM WorkoutGroup')) {
    names.set(num(row, '_id'), str(row, 'name'));
  }
  const groups = new Map<string, string>();
  for (const row of select(db, 'SELECT exercise_id, date, workout_group_id FROM WorkoutGroupExercise')) {
    const name = names.get(num(row, 'workout_group_id'));
    if (name) groups.set(`${str(row, 'date')}:${num(row, 'exercise_id')}`, name);
  }
  return groups;
}

function durationBetween(start: string | null, end: string | null): number {
  if (!start || !end) return 0;
  const from = new Date(start.replace(' ', 'T')).getTime();
  const to = new Date(end.replace(' ', 'T')).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return 0;
  return Math.round((to - from) / 1000);
}

function groupWorkouts(
  sets: BackupSet[],
  exerciseById: Map<number, BackupExercise>,
  times: Map<string, { start: string; end: string }>,
  comments: Map<string, string>,
  groups: Map<string, string>,
): BackupWorkout[] {
  const byDate = new Map<string, BackupSet[]>();
  for (const set of sets) {
    const list = byDate.get(set.date);
    if (list) list.push(set);
    else byDate.set(set.date, [set]);
  }

  const workouts: BackupWorkout[] = [];
  for (const [date, dateSets] of byDate) {
    const byExercise = new Map<number, BackupSet[]>();
    for (const set of dateSets) {
      const list = byExercise.get(set.exerciseId);
      if (list) list.push(set);
      else byExercise.set(set.exerciseId, [set]);
    }

    const exercises: WorkoutExercise[] = [];
    for (const [exerciseId, exerciseSets] of byExercise) {
      const exercise = exerciseById.get(exerciseId);
      const volumeKg = exerciseSets.reduce((sum, set) => sum + set.weightKg * set.reps, 0);
      const topWeightKg = Math.max(...exerciseSets.map((set) => set.weightKg), 0);
      const bestE1rmKg = Math.max(
        ...exerciseSets.map((set) => estimateOneRepMax(set.weightKg, set.reps)),
        0,
      );
      exercises.push({
        exerciseId,
        exercise: exercise?.name ?? `Exercise #${exerciseId}`,
        categoryId: exercise?.categoryId ?? 0,
        group: groups.get(`${date}:${exerciseId}`) ?? null,
        sets: exerciseSets,
        volumeKg,
        topWeightKg,
        reps: exerciseSets.reduce((sum, set) => sum + set.reps, 0),
        bestE1rmKg,
      });
    }
    exercises.sort((a, b) => a.exercise.localeCompare(b.exercise));

    const time = times.get(date);
    const summedDuration = dateSets.reduce((sum, set) => sum + set.durationSeconds, 0);
    const tracked = durationBetween(time?.start ?? null, time?.end ?? null);

    workouts.push({
      date,
      sets: dateSets,
      exercises,
      volumeKg: dateSets.reduce((sum, set) => sum + set.weightKg * set.reps, 0),
      totalReps: dateSets.reduce((sum, set) => sum + set.reps, 0),
      totalSets: dateSets.length,
      durationSeconds: tracked || summedDuration,
      startTime: time?.start ?? null,
      endTime: time?.end ?? null,
      comment: comments.get(date) ?? null,
      prCount: dateSets.filter((set) => set.isPr).length,
    });
  }

  workouts.sort((a, b) => b.date.localeCompare(a.date));
  return workouts;
}

function readSets(db: SqlJsDatabase, tables: Set<string>, exerciseById: Map<number, BackupExercise>): BackupSet[] {
  if (!has(tables, 'training_log')) return [];
  return select(
    db,
    'SELECT * FROM training_log ORDER BY date, _id',
  ).map((row) => {
    const exerciseId = num(row, 'exercise_id');
    const exercise = exerciseById.get(exerciseId);
    return {
      id: num(row, '_id'),
      exerciseId,
      exercise: exercise?.name ?? `Exercise #${exerciseId}`,
      categoryId: exercise?.categoryId ?? 0,
      date: str(row, 'date').slice(0, 10),
      weightKg: num(row, 'metric_weight'),
      reps: num(row, 'reps'),
      unit: num(row, 'unit'),
      distanceKm: num(row, 'distance'),
      durationSeconds: num(row, 'duration_seconds'),
      isPr: num(row, 'is_personal_record') !== 0,
      isComplete: num(row, 'is_complete') !== 0,
    };
  });
}

function readExerciseStats(exercises: BackupExercise[], sets: BackupSet[]): ExerciseStats[] {
  const stats = new Map<number, ExerciseStats>();
  for (const exercise of exercises) {
    stats.set(exercise.id, {
      exercise,
      sets: 0,
      workouts: 0,
      volumeKg: 0,
      topWeightKg: 0,
      bestE1rmKg: 0,
      topReps: 0,
      prCount: 0,
      firstDate: null,
      lastDate: null,
    });
  }

  const dates = new Map<number, Set<string>>();
  for (const set of sets) {
    let entry = stats.get(set.exerciseId);
    if (!entry) {
      const exercise = { id: set.exerciseId, name: set.exercise, categoryId: set.categoryId, category: 'Uncategorised', notes: null, weightUnitId: 0, favourite: false };
      entry = { exercise, sets: 0, workouts: 0, volumeKg: 0, topWeightKg: 0, bestE1rmKg: 0, topReps: 0, prCount: 0, firstDate: null, lastDate: null };
      stats.set(set.exerciseId, entry);
    }
    entry.sets += 1;
    entry.volumeKg += set.weightKg * set.reps;
    entry.topWeightKg = Math.max(entry.topWeightKg, set.weightKg);
    entry.bestE1rmKg = Math.max(entry.bestE1rmKg, estimateOneRepMax(set.weightKg, set.reps));
    if (set.weightKg === entry.topWeightKg) entry.topReps = Math.max(entry.topReps, set.reps);
    if (set.isPr) entry.prCount += 1;
    if (!entry.firstDate || set.date < entry.firstDate) entry.firstDate = set.date;
    if (!entry.lastDate || set.date > entry.lastDate) entry.lastDate = set.date;
    const seen = dates.get(set.exerciseId) ?? new Set<string>();
    seen.add(set.date);
    dates.set(set.exerciseId, seen);
  }

  for (const [id, seen] of dates) {
    const entry = stats.get(id);
    if (entry) entry.workouts = seen.size;
  }

  return [...stats.values()].sort((a, b) => b.sets - a.sets || a.exercise.name.localeCompare(b.exercise.name));
}

function readBodyWeights(db: SqlJsDatabase, tables: Set<string>): BodyWeightEntry[] {
  if (!has(tables, 'BodyWeight')) return [];
  return select(db, 'SELECT * FROM BodyWeight ORDER BY date, _id').map((row) => {
    const bodyFat = num(row, 'body_fat');
    return {
      id: num(row, '_id'),
      date: str(row, 'date').slice(0, 10),
      weightKg: num(row, 'body_weight_metric'),
      bodyFat: bodyFat > 0 ? bodyFat : null,
      comment: nullableStr(row, 'comments'),
    };
  });
}

function readMeasurements(db: SqlJsDatabase, tables: Set<string>): BackupMeasurement[] {
  if (!has(tables, 'Measurement') || !has(tables, 'MeasurementRecord')) return [];

  const units = new Map<number, { short: string; type: number }>();
  if (has(tables, 'MeasurementUnit')) {
    for (const row of select(db, 'SELECT * FROM MeasurementUnit')) {
      units.set(num(row, '_id'), { short: str(row, 'short_name'), type: num(row, 'type') });
    }
  }

  const measurements = new Map<number, BackupMeasurement>();
  for (const row of select(db, 'SELECT * FROM Measurement ORDER BY sort_order, name')) {
    const id = num(row, '_id');
    const unitId = num(row, 'unit_id');
    const unit = units.get(unitId);
    measurements.set(id, {
      id,
      name: str(row, 'name'),
      unit: unit?.short ?? '',
      unitType: unit?.type ?? 0,
      entries: [],
    });
  }

  for (const row of select(db, 'SELECT * FROM MeasurementRecord ORDER BY date, time, _id')) {
    const measurement = measurements.get(num(row, 'measurement_id'));
    if (!measurement) continue;
    measurement.entries.push({
      id: num(row, '_id'),
      date: str(row, 'date').slice(0, 10),
      time: str(row, 'time'),
      value: num(row, 'value'),
      comment: nullableStr(row, 'comment'),
    });
  }

  return [...measurements.values()].filter((measurement) => measurement.entries.length > 0);
}

function readRoutines(db: SqlJsDatabase, tables: Set<string>, exerciseById: Map<number, BackupExercise>): BackupRoutine[] {
  if (!has(tables, 'Routine')) return [];

  const sections = new Map<number, RoutineSection>();
  if (has(tables, 'RoutineSection')) {
    for (const row of select(db, 'SELECT * FROM RoutineSection ORDER BY sort_order, _id')) {
      sections.set(num(row, '_id'), {
        id: num(row, '_id'),
        name: str(row, 'name'),
        exercises: [],
      });
    }
  }

  const sectionExercises = new Map<number, RoutineExercise>();
  if (has(tables, 'RoutineSectionExercise')) {
    for (const row of select(db, 'SELECT * FROM RoutineSectionExercise ORDER BY sort_order, _id')) {
      const section = sections.get(num(row, 'routine_section_id'));
      if (!section) continue;
      const exerciseId = num(row, 'exercise_id');
      const entry: RoutineExercise = {
        id: num(row, '_id'),
        exerciseId,
        exercise: exerciseById.get(exerciseId)?.name ?? `Exercise #${exerciseId}`,
        sets: [],
      };
      section.exercises.push(entry);
      sectionExercises.set(entry.id, entry);
    }
  }

  if (has(tables, 'RoutineSectionExerciseSet')) {
    for (const row of select(db, 'SELECT * FROM RoutineSectionExerciseSet ORDER BY sort_order, _id')) {
      const entry = sectionExercises.get(num(row, 'routine_section_exercise_id'));
      if (!entry) continue;
      entry.sets.push({
        id: num(row, '_id'),
        weightKg: num(row, 'metric_weight'),
        reps: num(row, 'reps'),
        distanceKm: num(row, 'distance'),
        durationSeconds: num(row, 'duration_seconds'),
      });
    }
  }

  const byRoutine = new Map<number, RoutineSection[]>();
  if (has(tables, 'RoutineSection')) {
    for (const row of select(db, 'SELECT _id, routine_id FROM RoutineSection')) {
      const section = sections.get(num(row, '_id'));
      if (!section) continue;
      const routineId = num(row, 'routine_id');
      const list = byRoutine.get(routineId) ?? [];
      list.push(section);
      byRoutine.set(routineId, list);
    }
  }

  return select(db, 'SELECT * FROM Routine ORDER BY name').map((row) => {
    const id = num(row, '_id');
    return {
      id,
      name: str(row, 'name'),
      notes: nullableStr(row, 'notes'),
      sections: byRoutine.get(id) ?? [],
    };
  });
}

function readGoals(db: SqlJsDatabase, tables: Set<string>, exerciseById: Map<number, BackupExercise>): BackupGoal[] {
  if (!has(tables, 'Goal')) return [];
  return select(db, 'SELECT * FROM Goal ORDER BY sort_order, _id').map((row) => {
    const exerciseId = num(row, 'exercise_id');
    return {
      id: num(row, '_id'),
      title: nullableStr(row, 'title'),
      exercise: exerciseById.get(exerciseId)?.name ?? (exerciseId ? `Exercise #${exerciseId}` : null),
      typeId: num(row, 'type_id'),
      targetWeightKg: num(row, 'metric_weight'),
      reps: num(row, 'reps'),
      targetDate: nullableStr(row, 'target_date'),
      startDate: nullableStr(row, 'start_date'),
      distanceKm: num(row, 'distance'),
      durationSeconds: num(row, 'duration_seconds'),
    };
  });
}

function readMetricPreference(db: SqlJsDatabase, tables: Set<string>): boolean {
  if (!has(tables, 'settings')) return true;
  const row = select(db, 'SELECT metric FROM settings ORDER BY _id LIMIT 1')[0];
  // `settings.metric` is 1 when FitNotes is set to metric units.
  return row ? num(row, 'metric') !== 0 : true;
}

/** Reads and denormalises a backup. Throws when the file is not a FitNotes DB. */
export async function readBackup(bytes: Uint8Array): Promise<BackupData> {
  const db = await openDatabase(new Uint8Array(bytes));
  try {
    const tables = tableNames(db);
    if (!tables.has('training_log') || !tables.has('exercise')) {
      throw new Error('not a FitNotes backup (missing training_log or exercise table)');
    }

    const categories = readCategories(db, tables);
    const exerciseList = readExercises(db, tables, categories);
    const exerciseById = new Map(exerciseList.map((exercise) => [exercise.id, exercise]));
    const sets = readSets(db, tables, exerciseById);
    const workouts = groupWorkouts(
      sets,
      exerciseById,
      readWorkoutTimes(db, tables),
      readWorkoutComments(db, tables),
      readWorkoutGroups(db, tables),
    );
    const exercises = readExerciseStats(exerciseList, sets);
    const bodyWeights = readBodyWeights(db, tables);
    const measurements = readMeasurements(db, tables);
    const routines = readRoutines(db, tables, exerciseById);
    const goals = readGoals(db, tables, exerciseById);
    const dates = sets.map((set) => set.date).sort();

    return {
      summary: {
        fileSize: bytes.byteLength,
        userVersion: Number(select(db, 'PRAGMA user_version')[0]?.user_version ?? 0),
        tables: tables.size,
        workouts: workouts.length,
        sets: sets.length,
        exercisesUsed: new Set(sets.map((set) => set.exerciseId)).size,
        exercisesTotal: exerciseList.length,
        firstDate: dates[0] ?? null,
        lastDate: dates.at(-1) ?? null,
        totalVolumeKg: sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0),
        totalReps: sets.reduce((sum, set) => sum + set.reps, 0),
        totalDurationSeconds: workouts.reduce((sum, workout) => sum + workout.durationSeconds, 0),
        prCount: sets.filter((set) => set.isPr).length,
        bodyWeightEntries: bodyWeights.length,
        measurementEntries: measurements.reduce((sum, measurement) => sum + measurement.entries.length, 0),
        routines: routines.length,
        goals: goals.length,
        metric: readMetricPreference(db, tables),
      },
      categories,
      workouts,
      exercises,
      bodyWeights,
      measurements,
      routines,
      goals,
    };
  } finally {
    try {
      db.close();
    } catch {
      /* ignore */
    }
  }
}
