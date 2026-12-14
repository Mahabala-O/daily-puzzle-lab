/**
 * Pub Argument questions: what each stat asks, which way wins, which pairs of
 * cars can be asked at all, and how far apart two figures must be before the
 * question is fair. Pure: no data import, so it is cheap to test.
 */
import { isKnownUnit, normalise } from './units.ts';
import type { PubCar, StatKey, StatValue } from './types.ts';

export interface StatDef {
  key: StatKey;
  /** Short name for the stat, e.g. on the stats page or a card label. */
  label: string;
  /** True when the bigger figure wins (power); false when the smaller does (0–60, weight). */
  higherWins: boolean;
  /** Minimum relative gap, (big − small) / big, after converting to a common unit. */
  minRel: number;
  /** Minimum absolute gap in the common unit (accel only: seconds). */
  minAbs: number;
}

export const STATS: Readonly<Record<StatKey, StatDef>> = {
  power: { key: 'power', label: 'Power', higherWins: true, minRel: 0.06, minAbs: 0 },
  torque: { key: 'torque', label: 'Torque', higherWins: true, minRel: 0.06, minAbs: 0 },
  // 0.5 s, not 0.3: many figures are magazine tests that drop a ~0.3 s rollout,
  // so a 0.3 s gap against a factory claim is inside the method difference.
  accel: { key: 'accel', label: 'Acceleration', higherWins: false, minRel: 0.05, minAbs: 0.5 },
  topSpeed: { key: 'topSpeed', label: 'Top speed', higherWins: true, minRel: 0.06, minAbs: 0 },
  curbWeight: { key: 'curbWeight', label: 'Weight', higherWins: false, minRel: 0.06, minAbs: 0 },
  displacement: { key: 'displacement', label: 'Engine size', higherWins: true, minRel: 0.06, minAbs: 0 },
  cylinders: { key: 'cylinders', label: 'Cylinders', higherWins: true, minRel: 0, minAbs: 1 },
  produced: { key: 'produced', label: 'Built', higherWins: true, minRel: 0.15, minAbs: 0 },
};

/**
 * Power and torque quoted before 1972 are usually gross ratings (no
 * accessories, no exhaust), which read up to 25% or more above net figures.
 * Those cars are only asked against each other, and then with a wider gap,
 * since gross and DIN figures still mix within the era.
 */
export const GROSS_ERA_BEFORE = 1972;
export const GROSS_ERA_MIN_REL = 0.2;

/** Weight bases that can be asked (each only against itself). */
const ASKED_WEIGHT_BASES = ['curb', 'dry'];

/**
 * Single figures never asked, as `${id}:${stat}`: claims the sourced page
 * itself contradicts. The Model S Plaid as delivered was limited well short
 * of 200 mph; the DeLorean's 130 mph claim was tested at 110 mph.
 */
export const EXCLUDE: ReadonlySet<string> = new Set(['tesla-model-s-plaid:topSpeed', 'delorean-dmc12:topSpeed']);

/**
 * Second figures a player-facing note gives for the same car (another
 * rating, a mode, a magazine test, a later rating), as `${id}:${stat}`. A
 * pair is only fair when it stays fair, the same way round, whichever of a
 * car's figures is used; so is every step of an order and every stat that
 * tells a spec sheet's decoy apart. Options sold separately (a Tri-Power
 * GTO, a semi-competition Cobra) are other cars, not alternatives.
 */
export const ALT_FIGURES: Readonly<Record<string, { value: number; unit: string }>> = {
  'tvr-griffith-500:torque': { value: 320, unit: 'lb-ft' },
  'porsche-taycan-turbo-s:power': { value: 460, unit: 'kW' },
  'volvo-850-t5r:power': { value: 225, unit: 'PS' },
  'bmw-m5-e60:power': { value: 294, unit: 'kW' },
  'buick-gnx:power': { value: 300, unit: 'bhp' },
  'buick-gnx:torque': { value: 420, unit: 'lb-ft' },
  'delorean-dmc12:accel': { value: 10.5, unit: '0-60 mph' },
  'peugeot-205-gti-19:power': { value: 122, unit: 'PS' },
  'toyota-supra-a80-turbo:power': { value: 280, unit: 'PS' },
  'chevy-corvette-c8:power': { value: 495, unit: 'hp' },
  'mini-cooper-s-r53:power': { value: 125, unit: 'kW' },
  'mini-cooper-s-r53:torque': { value: 220, unit: 'Nm' },
  'aston-db5:power': { value: 210, unit: 'bhp' },
  'mazda-rx7-fd:power': { value: 280, unit: 'PS' },
  'mitsubishi-evo-ix:power': { value: 280, unit: 'PS' },
  'abarth-500:torque': { value: 206, unit: 'Nm' },
  'ferrari-enzo:accel': { value: 3.3, unit: '0-60 mph' },
  'mazda-mx5-na-16:accel': { value: 9.2, unit: '0-60 mph' },
  'dodge-viper-rt10:accel': { value: 4.4, unit: '0-60 mph' },
  'jaguar-etype-s1-38:topSpeed': { value: 149.1, unit: 'mph' },
  'lambo-countach-lp400:topSpeed': { value: 315, unit: 'km/h' },
  'bugatti-veyron:topSpeed': { value: 343, unit: 'km/h' },
  'mclaren-f1:produced': { value: 106, unit: 'units' },
  'pontiac-gto-1964:produced': { value: 32450, unit: 'units' },
  'koenigsegg-agera-rs:produced': { value: 25, unit: 'units' },
};

/** Every figure a car has for a stat, in the common unit: the headline, then any alternative from its note. */
export function figuresOf(stat: StatKey, car: PubCar): number[] {
  const head = normalise(car.stats[stat]!);
  const alt = ALT_FIGURES[`${car.id}:${stat}`];
  return alt ? [head, normalise(alt)] : [head];
}

/**
 * One model and generation spelled as two models in the data. Both share the
 * family named here, so they are never asked against each other.
 */
export const FAMILY: Readonly<Record<string, string>> = {
  'ford-mustang-gt500-2020': 'ford|mustang|s550',
};

/** The question as asked. Acceleration names its own unit: the two are never mixed. */
export function questionText(stat: StatKey, a?: StatValue): string {
  switch (stat) {
    case 'power': return 'Which has more power?';
    case 'torque': return 'Which has more torque?';
    case 'accel': return a?.unit === '0-60 mph' ? 'Which is quicker 0–60 mph?' : 'Which is quicker 0–100 km/h?';
    case 'topSpeed': return 'Which has the higher top speed?';
    case 'curbWeight': return a?.basis === 'dry' ? 'Which is lighter (dry weight)?' : 'Which is lighter?';
    case 'displacement': return 'Which has the bigger engine?';
    case 'cylinders': return 'Which has more cylinders?';
    case 'produced': return 'Which was built in bigger numbers?';
  }
}

/** First four-digit year in "1976–1983", or NaN. */
export function firstYear(car: Pick<PubCar, 'years'>): number {
  const m = /\d{4}/.exec(car.years);
  return m ? Number(m[0]) : NaN;
}

/** Two variants of one model and generation are never asked against each other. */
export function familyKey(car: Pick<PubCar, 'id' | 'make' | 'model' | 'generation'>): string {
  return FAMILY[car.id] ?? `${car.make}|${car.model}|${car.generation ?? ''}`.toLowerCase();
}

/** A figure the engine can read at all: a finite, non-negative value in a known unit. */
function readable(stat: StatKey, s: StatValue | undefined): s is StatValue {
  return !!s && Number.isFinite(s.value) && s.value >= 0 && isKnownUnit(stat, s.unit);
}

/** Whether a car can be asked about this stat at all, on its own. */
export function hasStat(stat: StatKey, car: PubCar): boolean {
  const s = car.stats[stat];
  if (!readable(stat, s) || EXCLUDE.has(`${car.id}:${stat}`)) return false;
  if (stat === 'curbWeight' && !ASKED_WEIGHT_BASES.includes(s.basis ?? 'curb')) return false;
  if (stat === 'displacement' || stat === 'cylinders') {
    // Combustion engines with a cylinder count only: no electrics, and no rotaries
    // (a Wankel's quoted capacity is not comparable with a piston engine's).
    const cyl = car.stats.cylinders?.value ?? 0;
    return cyl > 0 && (stat === 'cylinders' || s.value > 0);
  }
  return s.value > 0;
}

/**
 * Whether the two figures measure the same thing: acceleration in the same
 * unit, weight on the same basis, and never the same car or family.
 */
export function comparable(stat: StatKey, a: PubCar, b: PubCar): boolean {
  if (a.id === b.id || familyKey(a) === familyKey(b)) return false;
  if (!hasStat(stat, a) || !hasStat(stat, b)) return false;
  const sa = a.stats[stat]!, sb = b.stats[stat]!;
  if (stat === 'accel' && sa.unit !== sb.unit) return false;
  if (stat === 'curbWeight' && (sa.basis ?? 'curb') !== (sb.basis ?? 'curb')) return false;
  if ((stat === 'power' || stat === 'torque') && grossEra(a) !== grossEra(b)) return false;
  return true;
}

/**
 * Whether a saved round can still be shown and scored: both cars have a
 * readable figure for the stat (in the same unit for acceleration). Looser
 * than `comparable` on purpose: a round already dealt stays playable when
 * the fairness rules tighten; only data that would break the page fails.
 */
export function answerable(stat: StatKey, a: PubCar | undefined, b: PubCar | undefined): boolean {
  if (!a || !b || a.id === b.id) return false;
  const sa = a.stats[stat], sb = b.stats[stat];
  if (!readable(stat, sa) || !readable(stat, sb)) return false;
  return stat !== 'accel' || sa.unit === sb.unit;
}

/** Whether a car's power and torque figures come from the gross-rating era. */
export function grossEra(car: Pick<PubCar, 'years'>): boolean {
  return firstYear(car) < GROSS_ERA_BEFORE;
}

const EPS = 1e-9;

export interface Gap { abs: number; rel: number }

/** The gap between two figures in the stat's common unit. */
export function gap(stat: StatKey, a: PubCar, b: PubCar): Gap {
  const x = normalise(a.stats[stat]!), y = normalise(b.stats[stat]!);
  const hi = Math.max(x, y), lo = Math.min(x, y);
  return { abs: hi - lo, rel: hi > 0 ? (hi - lo) / hi : 0 };
}

/** The relative gap a pair must clear, after the gross-era widening. */
export function minRelFor(stat: StatKey, a: PubCar, b: PubCar): number {
  const def = STATS[stat];
  if ((stat === 'power' || stat === 'torque') && (grossEra(a) || grossEra(b))) {
    return Math.max(def.minRel, GROSS_ERA_MIN_REL);
  }
  return def.minRel;
}

/** Whether two figures (common unit) are far enough apart for this pair. */
function clears(stat: StatKey, a: PubCar, b: PubCar, x: number, y: number): boolean {
  const hi = Math.max(x, y), lo = Math.min(x, y);
  if (hi - lo <= 0) return false;
  const rel = hi > 0 ? (hi - lo) / hi : 0;
  // A hair of tolerance so 3.3 − 3.0 counts as the 0.3 s it is.
  return rel >= minRelFor(stat, a, b) - EPS && hi - lo >= STATS[stat].minAbs - EPS;
}

/**
 * A fair question: comparable, and far enough apart that source noise can't
 * flip it, with the headline figures and with any alternative figure a
 * note gives (the same way round every time).
 */
export function isFair(stat: StatKey, a: PubCar, b: PubCar): boolean {
  if (!comparable(stat, a, b)) return false;
  const fa = figuresOf(stat, a), fb = figuresOf(stat, b);
  const up = fa[0] > fb[0];
  for (const x of fa) for (const y of fb) if (!clears(stat, a, b, x, y) || (x > y) !== up) return false;
  return true;
}

/** 0 when `a` is the right answer, 1 when `b` is. Only meaningful for a fair pair. */
export function winner(stat: StatKey, a: PubCar, b: PubCar): 0 | 1 {
  const x = normalise(a.stats[stat]!), y = normalise(b.stats[stat]!);
  return (STATS[stat].higherWins ? x > y : x < y) ? 0 : 1;
}
