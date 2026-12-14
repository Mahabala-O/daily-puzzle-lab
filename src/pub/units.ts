/**
 * Pub Argument units: every figure is kept in the unit its source used, and
 * converted to one common unit per stat only to compare and to show the
 * other side's figure in matching units. Factors are exact definitions.
 */
import type { StatKey } from './types.ts';

/** Multiply a value in this unit by the factor to get the stat's common unit. */
export const FACTORS: Readonly<Record<string, number>> = {
  // power → kW
  kW: 1, hp: 0.745699872, bhp: 0.745699872, PS: 0.73549875,
  // torque → Nm
  Nm: 1, 'lb-ft': 1.3558179483, kgm: 9.80665,
  // top speed → km/h
  'km/h': 1, mph: 1.609344,
  // weight → kg
  kg: 1, lb: 0.45359237,
  // displacement → cc
  cc: 1, L: 1000, 'cu in': 16.387064,
  // accel is compared only within one unit (seconds); counts are counts.
  '0-60 mph': 1, '0-100 km/h': 1, count: 1, units: 1,
};

/** The units each stat may use, as the data checker allows them. */
export const STAT_UNITS: Readonly<Record<StatKey, readonly string[]>> = {
  power: ['hp', 'bhp', 'PS', 'kW'],
  torque: ['Nm', 'lb-ft', 'kgm'],
  accel: ['0-60 mph', '0-100 km/h'],
  topSpeed: ['km/h', 'mph'],
  curbWeight: ['kg', 'lb'],
  displacement: ['cc', 'L', 'cu in'],
  cylinders: ['count'],
  produced: ['units'],
};

export interface Figure { value: number; unit: string }

export function isKnownUnit(stat: StatKey, unit: string): boolean {
  return STAT_UNITS[stat].includes(unit);
}

/** The value in the stat's common unit (kW, Nm, km/h, kg, cc; seconds, count). */
export function normalise(f: Figure): number {
  const factor = FACTORS[f.unit];
  if (factor === undefined) throw new Error(`Unknown unit: ${f.unit}`);
  return f.value * factor;
}

/** The value converted into another unit of the same stat. */
export function convert(f: Figure, to: string): number {
  const factor = FACTORS[to];
  if (factor === undefined) throw new Error(`Unknown unit: ${to}`);
  return normalise(f) / factor;
}

/** hp and bhp share a factor: converting between them would only repeat the number. */
export function sameScale(a: string, b: string): boolean {
  return a === b || FACTORS[a] === FACTORS[b];
}

const NF = new Map<number, Intl.NumberFormat>();
function num(n: number, decimals: number): string {
  let f = NF.get(decimals);
  if (!f) NF.set(decimals, (f = new Intl.NumberFormat('en-GB', { maximumFractionDigits: decimals, minimumFractionDigits: 0 })));
  return f.format(n);
}

/** Decimals shown for a converted (not sourced) figure in this unit. */
function convertedDecimals(unit: string): number {
  return unit === 'L' ? 1 : 0;
}

/** Joins a number to its unit: a no-break space, so a line never ends between them. */
export const NBSP = '\u00a0';

function withUnit(stat: StatKey, text: string, unit: string, n: number): string {
  if (stat === 'accel') return `${text}${NBSP}s`;
  if (stat === 'cylinders') return n === 0 ? 'Electric' : `${text}${NBSP}cylinder${n === 1 ? '' : 's'}`;
  if (stat === 'produced') return `${text}${NBSP}built`;
  return `${text}${NBSP}${unit.replace(/ /g, NBSP)}`;
}

/**
 * A sourced figure as written: "320 hp", "1,234 kg", "4.5 s", "5.0 L",
 * "8 cylinders", "1,270 built". Keeps the source's own precision.
 */
export function formatFigure(stat: StatKey, f: Figure): string {
  // L figures read as engine sizes: always one decimal ("5.0 L", not "5 L").
  const text = f.unit === 'L' && Number.isInteger(f.value) ? f.value.toFixed(1) : num(f.value, 3);
  return withUnit(stat, text, f.unit, f.value);
}

/** A figure converted into `unit`, rounded for reading: "239 kW", "3.0 L". */
export function formatConverted(stat: StatKey, f: Figure, unit: string): string {
  const v = convert(f, unit);
  const d = convertedDecimals(unit);
  const text = unit === 'L' ? v.toFixed(1) : num(Number(v.toFixed(d)), d);
  return withUnit(stat, text, unit, v);
}

/**
 * What a card shows on reveal: its own figure, plus the same figure in the
 * other car's unit when the units differ ("320 hp · 239 kW").
 */
export function revealText(stat: StatKey, own: Figure, other: Figure): string {
  const text = formatFigure(stat, own);
  if (sameScale(own.unit, other.unit)) return text;
  return `${text} · ${formatConverted(stat, own, other.unit)}`;
}

/**
 * How far apart two figures are, in the winner's own unit: "198 hp",
 * "0.9 s", "233 kg", "4 cylinders", "12,000 cars". Used in the verdict line.
 */
export function marginText(stat: StatKey, win: Figure, lose: Figure): string {
  const diff = Math.abs(win.value - convert(lose, win.unit));
  if (stat === 'accel') return `${num(diff, 2)}${NBSP}s`;
  if (stat === 'produced') return `${num(Math.round(diff), 0)}${NBSP}cars`;
  if (stat === 'cylinders') return withUnit(stat, num(Math.round(diff), 0), win.unit, Math.max(1, Math.round(diff)));
  const d = convertedDecimals(win.unit);
  return withUnit(stat, win.unit === 'L' ? diff.toFixed(1) : num(Number(diff.toFixed(d)), d), win.unit, diff);
}
