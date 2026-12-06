import { format, formatDistanceToNowStrict, isValid, parseISO } from 'date-fns';

export type Units = 'metric' | 'imperial';

const POUNDS_PER_KILOGRAM = 2.2046226218;
const MILES_PER_KILOMETRE = 0.6213711922;

export const weightUnit = (units: Units): string => (units === 'metric' ? 'kg' : 'lb');
export const distanceUnit = (units: Units): string => (units === 'metric' ? 'km' : 'mi');

export function number(value: number, maximumFractionDigits = 0): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-GB', { maximumFractionDigits }).format(value);
}

export const formatNumber = number;

export function weightValue(kg: number, units: Units): number {
  return units === 'metric' ? kg : kg * POUNDS_PER_KILOGRAM;
}

export function formatWeight(kg: number, units: Units, maximumFractionDigits = 1): string {
  if (!Number.isFinite(kg) || kg <= 0) return '—';
  return `${number(weightValue(kg, units), maximumFractionDigits)} ${weightUnit(units)}`;
}

export function formatVolume(kg: number, units: Units): string {
  if (!Number.isFinite(kg) || kg <= 0) return '—';
  if (units === 'metric') {
    return kg >= 1000 ? `${number(kg / 1000, 1)} t` : `${number(kg, 0)} kg`;
  }
  const pounds = kg * POUNDS_PER_KILOGRAM;
  return pounds >= 1000 ? `${number(pounds / 1000, 1)}k lb` : `${number(pounds, 0)} lb`;
}

export function formatDistance(km: number, units: Units): string {
  if (!Number.isFinite(km) || km <= 0) return '—';
  const value = units === 'metric' ? km : km * MILES_PER_KILOMETRE;
  return `${number(value, value < 10 ? 2 : 1)} ${distanceUnit(units)}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
  return `${rest}s`;
}

export function parseDate(iso: string): Date | null {
  if (!iso) return null;
  const date = parseISO(iso);
  return isValid(date) ? date : null;
}

export function formatDate(iso: string, pattern = 'd MMM yyyy'): string {
  const date = parseDate(iso);
  return date ? format(date, pattern) : iso;
}

export function formatLongDate(iso: string): string {
  return formatDate(iso, 'EEEE d MMMM yyyy');
}

export function formatShortDate(iso: string): string {
  return formatDate(iso, 'd MMM');
}

/** `20 Apr – 18 Sep 2026`, or both years when the range crosses one. */
export function formatDateRange(first: string, last: string): string {
  const start = parseDate(first);
  const end = parseDate(last);
  if (!start || !end) return `${first} – ${last}`;
  if (start.getFullYear() === end.getFullYear()) {
    return `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`;
  }
  return `${format(start, 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`;
}

export function formatRelative(iso: string): string {
  const date = parseDate(iso);
  if (!date) return iso;
  return `${formatDistanceToNowStrict(date)} ago`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes === 0) return '0 B';
  const sign = bytes < 0 ? '−' : '';
  const absolute = Math.abs(bytes);
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(absolute) / Math.log(1024)), units.length - 1);
  return `${sign}${number(absolute / 1024 ** exponent, exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${formatNumber(count)} ${count === 1 ? singular : pluralForm}`;
}

/** Epley, mirroring the core read model. */
export function estimateOneRepMax(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  return weightKg * (1 + reps / 30);
}

export function percent(value: number, total: number): string {
  if (!total) return '0%';
  return `${Math.round((value / total) * 100)}%`;
}
