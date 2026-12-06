import {
  estimateOneRepMax,
  type BackupSet,
  type BackupWorkout,
  type WorkoutExercise,
} from '../../core/read.js';
import type { Units } from './format.js';

/**
 * Workout share links.
 *
 * The whole workout is compressed and encoded into the URL fragment, so a link
 * works without a server: fragments are never sent to GitHub Pages. Only this
 * one workout is included, which keeps links small and avoids exposing the rest
 * of the backup.
 */

const VERSION = 1;
const MAX_TOKEN_CHARACTERS = 120_000;
const MAX_EXPANDED_BYTES = 2_000_000;
const MAX_EXERCISES = 100;
const MAX_SETS_PER_EXERCISE = 500;
const MAX_SETS = 2_000;

export class ShareLinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ShareLinkError';
  }
}

interface SharedSet {
  id: number;
  weightKg: number;
  reps: number;
  distanceKm: number;
  durationSeconds: number;
  isPr: boolean;
  isComplete: boolean;
}

interface SharedExercise {
  exerciseId: number;
  exercise: string;
  categoryId: number;
  group: string | null;
  sets: SharedSet[];
}

interface SharedWorkout {
  date: string;
  comment: string | null;
  durationSeconds: number;
  prCount: number;
  exercises: SharedExercise[];
}

interface SharePayload {
  v: number;
  kind: 'workout';
  units: Units;
  workout: SharedWorkout;
}

export interface DecodedWorkoutShare {
  workout: BackupWorkout;
  units: Units;
}

export async function encodeWorkoutShare(workout: BackupWorkout, units: Units): Promise<string> {
  const payload: SharePayload = {
    v: VERSION,
    kind: 'workout',
    units,
    workout: compactWorkout(workout),
  };
  const json = new TextEncoder().encode(JSON.stringify(payload));
  const token = toBase64Url(await gzip(json));
  if (token.length > MAX_TOKEN_CHARACTERS) {
    throw new ShareLinkError('This workout is too large to fit in a share link.');
  }
  return token;
}

export async function decodeWorkoutShare(token: string): Promise<DecodedWorkoutShare> {
  if (!token) throw new ShareLinkError('This share link is missing its workout data.');
  if (token.length > MAX_TOKEN_CHARACTERS) {
    throw new ShareLinkError('This share link is too long to open safely.');
  }

  if (typeof DecompressionStream === 'undefined') {
    throw new ShareLinkError('This browser cannot open share links. Try a current browser.');
  }

  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = fromBase64Url(token);
  } catch {
    throw new ShareLinkError('This share link is not valid. Ask for a fresh link.');
  }

  let json: Uint8Array<ArrayBuffer>;
  try {
    json = await gunzipLimited(bytes);
  } catch (error) {
    if (error instanceof ShareLinkError) throw error;
    throw new ShareLinkError('This share link is not valid. Ask for a fresh link.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(json));
  } catch {
    throw new ShareLinkError('This share link is not valid. Ask for a fresh link.');
  }

  const payload = parsePayload(parsed);
  return { workout: expandWorkout(payload.workout), units: payload.units };
}

/** The canonical link shape: the date stays visible in the path. */
export function workoutShareUrl(base: string, date: string, token: string): string {
  return `${base}#/share/workout/${encodeURIComponent(date)}?d=${token}`;
}

export function currentShareBase(location: Pick<Location, 'origin' | 'pathname'> = window.location): string {
  return `${location.origin}${location.pathname}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea fallback for browsers without permission.
  }

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

function compactWorkout(workout: BackupWorkout): SharedWorkout {
  return {
    date: workout.date,
    comment: workout.comment,
    durationSeconds: workout.durationSeconds,
    prCount: workout.prCount,
    exercises: workout.exercises.map((exercise) => ({
      exerciseId: exercise.exerciseId,
      exercise: exercise.exercise,
      categoryId: exercise.categoryId,
      group: exercise.group,
      sets: exercise.sets.map((set) => ({
        id: set.id,
        weightKg: set.weightKg,
        reps: set.reps,
        distanceKm: set.distanceKm,
        durationSeconds: set.durationSeconds,
        isPr: set.isPr,
        isComplete: set.isComplete,
      })),
    })),
  };
}

/** Rebuild the reader's denormalised shape from the compact payload. */
function expandWorkout(shared: SharedWorkout): BackupWorkout {
  const exercises: WorkoutExercise[] = shared.exercises.map((exercise) => {
    const sets: BackupSet[] = exercise.sets.map((set) => ({
      ...set,
      exerciseId: exercise.exerciseId,
      exercise: exercise.exercise,
      categoryId: exercise.categoryId,
      date: shared.date,
      unit: 0,
    }));
    return {
      exerciseId: exercise.exerciseId,
      exercise: exercise.exercise,
      categoryId: exercise.categoryId,
      group: exercise.group,
      sets,
      volumeKg: sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0),
      topWeightKg: Math.max(...sets.map((set) => set.weightKg), 0),
      reps: sets.reduce((sum, set) => sum + set.reps, 0),
      bestE1rmKg: Math.max(...sets.map((set) => estimateOneRepMax(set.weightKg, set.reps)), 0),
    };
  });
  const sets = exercises.flatMap((exercise) => exercise.sets);

  return {
    date: shared.date,
    sets,
    exercises,
    volumeKg: sets.reduce((sum, set) => sum + set.weightKg * set.reps, 0),
    totalReps: sets.reduce((sum, set) => sum + set.reps, 0),
    totalSets: sets.length,
    durationSeconds: shared.durationSeconds,
    startTime: null,
    endTime: null,
    comment: shared.comment,
    prCount: shared.prCount,
  };
}

function parsePayload(value: unknown): SharePayload {
  if (!isRecord(value) || value.v !== VERSION || value.kind !== 'workout') throw invalid();
  if (value.units !== 'metric' && value.units !== 'imperial') throw invalid();
  return { v: VERSION, kind: 'workout', units: value.units, workout: parseWorkout(value.workout) };
}

function parseWorkout(value: unknown): SharedWorkout {
  if (!isRecord(value)) throw invalid();
  if (!Array.isArray(value.exercises) || value.exercises.length > MAX_EXERCISES) throw invalid();

  const exercises = value.exercises.map(parseExercise);
  const totalSets = exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  if (totalSets > MAX_SETS) throw invalid();

  return {
    date: requireDate(value.date),
    comment: optionalString(value.comment, 2_000),
    durationSeconds: requireNumber(value.durationSeconds),
    prCount: requireInteger(value.prCount),
    exercises,
  };
}

function parseExercise(value: unknown): SharedExercise {
  if (!isRecord(value)) throw invalid();
  if (!Array.isArray(value.sets) || value.sets.length > MAX_SETS_PER_EXERCISE) throw invalid();

  return {
    exerciseId: requireInteger(value.exerciseId),
    exercise: requireString(value.exercise, 200),
    categoryId: requireInteger(value.categoryId),
    group: optionalString(value.group, 100),
    sets: value.sets.map(parseSet),
  };
}

function parseSet(value: unknown): SharedSet {
  if (!isRecord(value)) throw invalid();
  return {
    id: requireInteger(value.id),
    weightKg: requireNumber(value.weightKg),
    reps: requireInteger(value.reps),
    distanceKm: requireNumber(value.distanceKm),
    durationSeconds: requireNumber(value.durationSeconds),
    isPr: value.isPr === true,
    isComplete: value.isComplete !== false,
  };
}

function invalid(): ShareLinkError {
  return new ShareLinkError('This share link is not valid. Ask for a fresh link.');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireNumber(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw invalid();
  return Math.max(0, value);
}

function requireInteger(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw invalid();
  return Math.max(0, Math.round(value));
}

function requireString(value: unknown, maximum: number): string {
  if (typeof value !== 'string' || !value.trim()) throw invalid();
  return value.slice(0, maximum);
}

function optionalString(value: unknown, maximum: number): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') throw invalid();
  const text = value.slice(0, maximum);
  return text.trim() ? text : null;
}

function requireDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw invalid();
  return value;
}

async function gzip(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof CompressionStream === 'undefined') {
    throw new ShareLinkError('This browser cannot create share links. Try a current browser.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzipLimited(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_EXPANDED_BYTES) {
      await reader.cancel();
      throw new ShareLinkError('This share link is too large to open safely.');
    }
    chunks.push(value);
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) throw new Error('invalid base64url');
  const padded = token.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
