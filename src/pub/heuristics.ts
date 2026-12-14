/**
 * Pub Argument trick pairs: how a casual player guesses, and how often that
 * guess is wrong. A question is obvious when every rule of thumb a
 * non-enthusiast reaches for points at the right car (a Fiat 500 against a
 * 190E Evo II on engine size), whatever the gap. A good question is one
 * where those rules of thumb disagree, or all point the wrong way.
 *
 * The naive player knows only what a casual pub-goer knows: roughly how
 * posh or sporty a car is (its class), how old it is, its headline power,
 * and roughly how big its engine is (cylinders, litres). Pure: no data
 * import.
 */
import { normalise } from './units.ts';
import { firstYear, hasStat, STATS } from './questions.ts';
import type { PubCar, StatKey } from './types.ts';

/* ------------------------------------------------------------- class */

/**
 * How a casual player ranks a car: 0 everyday, 1 warm/hot hatch or sporty,
 * 2 performance car or muscle, 3 supercar or icon, 4 hypercar. This is the
 * pub's impression, not a measurement: it is meant to be wrong sometimes.
 */
const MAKE_CLASS: Readonly<Record<string, number>> = {
  Bugatti: 4, Koenigsegg: 4, Pagani: 4, Rimac: 4,
  Ferrari: 3, Lamborghini: 3, McLaren: 3, 'Aston Martin': 3,
  Porsche: 2, 'Mercedes-AMG': 2, Jaguar: 2, Dodge: 2, TVR: 2, Bentley: 2, Lotus: 2, 'Rolls-Royce': 2,
  Maserati: 2, Caterham: 2, Ariel: 2, 'AC / Shelby': 2,
  BMW: 1, Audi: 1, 'Mercedes-Benz': 1, Nissan: 1, Mazda: 1, Chevrolet: 1, 'Land Rover': 1, Tesla: 1,
  'Alfa Romeo': 1, Abarth: 1, Lexus: 1, Cadillac: 1, Subaru: 1, Mitsubishi: 1, Pontiac: 1, DMC: 1, Lancia: 1,
};
const CAR_CLASS: Readonly<Record<string, number>> = {
  'porsche-918': 4, 'porsche-carrera-gt': 4, 'ferrari-enzo': 4, 'ferrari-laferrari': 4, 'ferrari-f40': 4, 'ferrari-f50': 4,
  'mclaren-f1': 4, 'mclaren-p1': 4, 'jaguar-xj220': 4,
  'porsche-959': 3, 'porsche-991-gt3-rs': 3, 'porsche-996-gt3': 3, 'lexus-lfa': 3, 'ford-gt-2005': 3, 'mercedes-sls-amg': 3,
  'mercedes-amg-gt-r': 3, 'audi-r8-v10-gen1': 3, 'dodge-viper-rt10': 3, 'nissan-gtr-r35-2009': 3, 'honda-nsx-na1': 3,
  'lancia-stratos': 3, 'ac-cobra-427': 3, 'lambo-urus': 2,
  'nissan-skyline-gtr-r32': 2, 'nissan-skyline-gtr-r34': 2, 'toyota-supra-a80-turbo': 2, 'toyota-gr-supra-30': 2, 'mazda-rx7-fd': 2,
  'ford-mustang-gt-s550': 2, 'ford-mustang-gt500-2020': 2, 'ford-mustang-boss-302': 2,
  'bmw-m5-e60': 2, 'bmw-m5-e39': 2, 'bmw-m3-e30': 2, 'bmw-m3-e46': 2, 'bmw-m3-e92': 2, 'bmw-m3-g80-comp': 2, 'bmw-m2-comp-f87': 2, 'bmw-1m': 2,
  'audi-rs2': 2, 'audi-rs6-c7': 2, 'audi-rs3-8v': 2, 'audi-quattro': 2, 'audi-sport-quattro': 2,
  'chevy-corvette-c8': 2, 'chevy-corvette-c5-z06': 2, 'chevy-corvette-c2-fuelie': 2, 'chevy-camaro-zl1-gen6': 2, 'chevy-camaro-z28-1969': 2,
  'mercedes-c63-w204': 2, 'tesla-model-s-plaid': 2, 'range-rover-sport-svr': 2, 'mercedes-g63-w463-2019': 2, 'jeep-trackhawk': 2,
  'cadillac-cts-v-gen2': 2, 'alfa-giulia-qv': 2, 'alfa-4c': 2, 'subaru-impreza-22b': 2, 'pontiac-gto-1964': 2,
  'vw-golf-gti-mk1': 1, 'vw-golf-gti-mk2-16v': 1, 'vw-golf-gti-mk5': 1, 'vw-golf-r-mk7': 1, 'vw-golf-r32-mk4': 1, 'vw-corrado-vr6': 1, 'vw-up-gti': 1,
  'honda-civic-type-r-ek9': 1, 'honda-civic-type-r-fk8': 1, 'honda-civic-type-r-fl5': 1, 'honda-integra-type-r-dc2': 1, 'honda-s2000-ap1': 1,
  'ford-focus-rs-mk3': 1, 'ford-fiesta-st-mk7': 1, 'ford-escort-rs-cosworth': 1, 'ford-sierra-rs-cosworth': 1, 'ford-f150-raptor-gen2': 1,
  'toyota-gr86': 1, 'toyota-gr-yaris': 1, 'toyota-ae86-gts': 1, 'mini-cooper-s-r53': 1, 'mini-cooper-s-1275': 1, 'peugeot-205-gti-19': 1,
  'renault-clio-v6': 1, 'hyundai-i30-n': 1, 'kia-stinger-gt': 1, 'volvo-850-t5r': 1, 'buick-gnx': 1, 'gmc-syclone': 1,
  'mercedes-190e-evo2': 1, 'tesla-model-3-performance': 1, 'land-rover-defender-l663-p400': 1,
  'nissan-leaf-ze0': 0, 'ford-model-t': 0,
};

/** The pub's sense of a car's class, 0 (everyday) to 4 (hypercar). */
export function carClass(car: Pick<PubCar, 'id' | 'make'>): number {
  return CAR_CLASS[car.id] ?? MAKE_CLASS[car.make] ?? 0;
}

/* ------------------------------------------------------------- votes */

/** A rule of thumb a casual player uses for one stat. */
export type HeuristicId = 'class' | 'newer' | 'power' | 'engine' | 'cylinders' | 'mundane' | 'lessPower';

/**
 * The rules of thumb per stat, with weights. Each votes for the car it
 * thinks *wins* the stat (more power, quicker, lighter, bigger, more built).
 */
export const HEURISTICS: Readonly<Record<StatKey, readonly { id: HeuristicId; w: number; sense: 1 | -1 }[]>> = {
  // "Supercars and newer cars have more power; a big V12 beats a four-pot."
  power: [{ id: 'class', w: 1.2, sense: 1 }, { id: 'newer', w: 0.8, sense: 1 }, { id: 'engine', w: 1, sense: 1 }, { id: 'cylinders', w: 0.8, sense: 1 }],
  torque: [{ id: 'power', w: 1.2, sense: 1 }, { id: 'class', w: 1, sense: 1 }, { id: 'engine', w: 1, sense: 1 }, { id: 'newer', w: 0.6, sense: 1 }],
  // "More power is quicker; supercars are quicker; newer is quicker."
  accel: [{ id: 'power', w: 1.2, sense: 1 }, { id: 'class', w: 1, sense: 1 }, { id: 'newer', w: 0.8, sense: 1 }],
  topSpeed: [{ id: 'power', w: 1.2, sense: 1 }, { id: 'class', w: 1, sense: 1 }, { id: 'newer', w: 0.6, sense: 1 }],
  // "The heavier car is the one with the bigger engine; sports cars are light."
  curbWeight: [{ id: 'engine', w: 1, sense: -1 }, { id: 'cylinders', w: 0.8, sense: -1 }, { id: 'class', w: 0.8, sense: 1 }],
  // "More cylinders and more power mean a bigger engine; posh cars have big engines."
  displacement: [{ id: 'cylinders', w: 1.2, sense: 1 }, { id: 'power', w: 1, sense: 1 }, { id: 'class', w: 0.8, sense: 1 }],
  cylinders: [{ id: 'engine', w: 1.2, sense: 1 }, { id: 'power', w: 1, sense: 1 }, { id: 'class', w: 0.8, sense: 1 }],
  // "Ordinary, cheaper, less powerful cars sell in bigger numbers."
  produced: [{ id: 'mundane', w: 1.2, sense: 1 }, { id: 'lessPower', w: 1, sense: 1 }],
};

const kW = (c: PubCar) => (c.stats.power && c.stats.power.value > 0 ? normalise(c.stats.power) : NaN);
const cc = (c: PubCar) => (hasStat('displacement', c) ? normalise(c.stats.displacement!) : NaN);
const cyl = (c: PubCar) => (hasStat('cylinders', c) ? c.stats.cylinders!.value : NaN);

/** +1 when the feature says `a` is bigger, −1 for `b`, 0 when it can't tell. */
function bigger(x: number, y: number, rel: number): -1 | 0 | 1 {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
  const hi = Math.max(x, y);
  if (hi <= 0 || (hi - Math.min(x, y)) / hi < rel) return 0;
  return x > y ? 1 : -1;
}

/** What one rule of thumb says: +1 for `a` bigger on its feature, −1 for `b`, 0 no opinion. */
export function feature(id: HeuristicId, a: PubCar, b: PubCar): -1 | 0 | 1 {
  switch (id) {
    case 'class': { const d = carClass(a) - carClass(b); return d > 0 ? 1 : d < 0 ? -1 : 0; }
    case 'mundane': { const d = carClass(b) - carClass(a); return d > 0 ? 1 : d < 0 ? -1 : 0; }
    case 'newer': { const d = firstYear(a) - firstYear(b); return !Number.isFinite(d) || Math.abs(d) < 4 ? 0 : d > 0 ? 1 : -1; }
    case 'power': return bigger(kW(a), kW(b), 0.1);
    case 'lessPower': return (-bigger(kW(a), kW(b), 0.1)) as -1 | 0 | 1;
    case 'engine': return bigger(cc(a), cc(b), 0.1);
    case 'cylinders': return bigger(cyl(a), cyl(b), 0.01);
  }
}

export interface Vote { id: HeuristicId; w: number; /** 0 = a, 1 = b, null = no opinion. */ for: 0 | 1 | null }

/** Every rule of thumb's vote on "which wins this stat", a or b. */
export function votes(stat: StatKey, a: PubCar, b: PubCar): Vote[] {
  return HEURISTICS[stat].map(({ id, w, sense }) => {
    const f = feature(id, a, b) * sense;
    return { id, w, for: f > 0 ? 0 : f < 0 ? 1 : null };
  });
}

/** The naive player's lean: > 0 for `a`, < 0 for `b`, 0 a coin toss. */
export function naiveLean(stat: StatKey, a: PubCar, b: PubCar): number {
  return votes(stat, a, b).reduce((s, v) => s + (v.for === 0 ? v.w : v.for === 1 ? -v.w : 0), 0);
}

/** The chance the naive player picks car `a` as the winner: 1, 0.5 or 0. */
export function naivePicksA(stat: StatKey, a: PubCar, b: PubCar): number {
  const s = naiveLean(stat, a, b);
  return Math.abs(s) < 1e-9 ? 0.5 : s > 0 ? 1 : 0;
}

/** The true winner, 0 for a and 1 for b (as questions.winner, without the fairness check). */
function truth(stat: StatKey, a: PubCar, b: PubCar): 0 | 1 {
  const x = normalise(a.stats[stat]!), y = normalise(b.stats[stat]!);
  return (STATS[stat].higherWins ? x > y : x < y) ? 0 : 1;
}

/** The naive player's chance of calling this pair right: 1, 0.5 or 0. */
export function naiveRight(stat: StatKey, a: PubCar, b: PubCar): number {
  const pa = naivePicksA(stat, a, b);
  return truth(stat, a, b) === 0 ? pa : 1 - pa;
}

export interface Trick {
  /** Naive player's chance of being right: 1, 0.5 or 0. */
  naive: number;
  /** Weighted share of rules of thumb that point the wrong way (abstentions count half). */
  wrong: number;
  /** 1 when the two cars are the same class, falling to 0 three classes apart. */
  sameClass: number;
  /** Obvious by class alone: the class rule is right and the classes are two or more apart, or every rule agrees and is right. */
  obvious: boolean;
}

/** How tricky a pair is for someone guessing by rule of thumb. */
export function trick(stat: StatKey, a: PubCar, b: PubCar): Trick {
  const t = truth(stat, a, b);
  const vs = votes(stat, a, b);
  const total = vs.reduce((s, v) => s + v.w, 0);
  const wrong = vs.reduce((s, v) => s + (v.for === null ? v.w / 2 : v.for !== t ? v.w : 0), 0) / total;
  const dc = Math.abs(carClass(a) - carClass(b));
  const cls = vs.find((v) => v.id === 'class' || v.id === 'mundane');
  const voting = vs.filter((v) => v.for !== null);
  const obvious = (!!cls && cls.for === t && dc >= 2) || (voting.length >= 2 && voting.length === vs.length && voting.every((v) => v.for === t));
  return { naive: naiveRight(stat, a, b), wrong, sameClass: Math.max(0, 1 - dc / 3), obvious };
}

/**
 * One hardness figure for a fair pair, 0 (a gimme) to 1 (a proper
 * argument): mostly whether the naive guess is wrong, then how many rules
 * of thumb mislead, then how close the gap is (`ease`, 1 = widest gap of
 * that stat) and how alike the cars' classes are.
 */
export function hardness(t: Trick, ease: number): number {
  return 0.4 * (1 - t.naive) + 0.2 * t.wrong + 0.3 * (1 - ease) + 0.1 * t.sameClass;
}
