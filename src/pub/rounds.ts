/**
 * Pub Argument round kinds beyond plain higher-or-lower: pub claims, whose
 * spec sheet, put them in order, and guess the figure. Generators (seeded,
 * fair by the same rules as a higher-or-lower pair), grading, and the words
 * a claim or a sheet's era hint is shown in. Pure: no data import.
 *
 * Every comparison a round implies passes `isFair`: a claim's parts, each
 * adjacent pair of an order (and all four are mutually comparable), and at
 * least one shown stat between a spec sheet's answer and each decoy. No
 * round asks (or a sheet shows) a stat that a car's name on screen states
 * (`leaks`).
 */
import { convert, normalise } from './units.ts';
import { answerable, comparable, familyKey, firstYear, grossEra, hasStat, isFair, STATS, winner } from './questions.ts';
import { buildPool, pick, shuffle, type FairPair, type Rng } from './pairs.ts';
import { carClass, hardness, naivePicksA, naiveLean, sameBodyGroup, trick, type Trick } from './heuristics.ts';
import { namesStat } from './names.ts';
import {
  STAT_KEYS, type ClaimPart, type ClaimRound, type GuessRound, type HlRound, type OrderRound, type PubCar, type Round, type SheetRound, type StatKey,
} from './types.ts';

/* ------------------------------------------------------------- trick pool */

export interface TrickPair extends FairPair {
  t: Trick;
  /** 0 (a gimme) to 1 (a proper argument). */
  hard: number;
  /** Rank of `hard` among this stat's non-obvious pairs, 0 (easiest) to 1 (hardest); −1 for obvious pairs. */
  hq: number;
}

export interface TrickPool {
  /** Non-obvious fair pairs per stat, easiest first (neither car's name states the figure). */
  byStat: Readonly<Record<StatKey, readonly TrickPair[]>>;
  /** Every fair pair (obvious ones too), by `pairKey`. */
  all: ReadonlyMap<string, TrickPair>;
  /** Non-obvious pairs including this car, per stat. */
  partners: ReadonlyMap<string, Readonly<Partial<Record<StatKey, readonly TrickPair[]>>>>;
}

export const pairKey = (stat: StatKey, a: string, b: string) => (a < b ? `${stat}|${a}|${b}` : `${stat}|${b}|${a}`);

const leakCache = new WeakMap<PubCar, Map<StatKey, boolean>>();
/**
 * Whether anything the page shows of this car's name states (or looks like
 * it states) its figure for the stat: "Esprit V8" on cylinders, "LP 610-4"
 * on power. Such a car is never asked that stat, nor shown it on a sheet.
 */
export function leaks(c: PubCar, stat: StatKey): boolean {
  let m = leakCache.get(c);
  if (!m) leakCache.set(c, (m = new Map()));
  let v = m.get(stat);
  if (v === undefined) m.set(stat, (v = namesStat(c, stat, PUB_NAMES[c.id] ? [PUB_NAMES[c.id]] : [])));
  return v;
}

const trickPools = new WeakMap<readonly PubCar[], TrickPool>();
/** Every fair pair scored for trickiness, worked out once per car list. */
export function trickPool(cars: readonly PubCar[]): TrickPool {
  const cached = trickPools.get(cars);
  if (cached) return cached;
  const pool = buildPool(cars);
  const byStat = {} as Record<StatKey, TrickPair[]>;
  const all = new Map<string, TrickPair>();
  const partners = new Map<string, Partial<Record<StatKey, TrickPair[]>>>();
  for (const stat of STAT_KEYS) {
    const scored = pool.pairs[stat].map((p): TrickPair => {
      const t = trick(stat, p.a, p.b);
      return { ...p, t, hard: hardness(t, p.ease), hq: -1 };
    });
    for (const p of scored) all.set(pairKey(stat, p.a.id, p.b.id), p);
    const live = scored.filter((p) => !p.t.obvious && !leaks(p.a, stat) && !leaks(p.b, stat)).sort((x, y) => x.hard - y.hard || x.rel - y.rel || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1));
    live.forEach((p, k) => { p.hq = live.length > 1 ? k / (live.length - 1) : 1; });
    byStat[stat] = live;
    for (const p of live) {
      for (const c of [p.a, p.b]) {
        const m = partners.get(c.id) ?? {};
        (m[stat] ??= []).push(p);
        partners.set(c.id, m);
      }
    }
  }
  const out: TrickPool = { byStat, all, partners };
  trickPools.set(cars, out);
  return out;
}

/** What a generator may use: the seeded rng, the car list, and ids already used today. */
export interface GenCtx {
  cars: readonly PubCar[];
  rng: Rng;
  /** Car ids already in today's set; generators avoid them. */
  used: ReadonlySet<string>;
  /** How much each car has been seen lately (decayed count); near-ties go to the less seen. */
  recent?: ReadonlyMap<string, number>;
}

/** How far above the least-seen candidate a candidate may be and still count as a near-tie. */
const FRESH_SLACK = 0.1;
/** Of `xs`, those whose cars have been seen least lately (all of them without a history). */
export function freshest<T>(ctx: GenCtx, xs: readonly T[], ids: (x: T) => readonly string[]): T[] {
  const r = ctx.recent;
  if (!r || !r.size || xs.length < 2) return [...xs];
  const pen = xs.map((x) => ids(x).reduce((s, id) => s + (r.get(id) ?? 0), 0));
  const lo = Math.min(...pen);
  return xs.filter((_, i) => pen[i] <= lo + FRESH_SLACK);
}

/**
 * Rounds dealt below this difficulty (a day's first three) only use pairs
 * the rules of thumb don't settle: split, or pointing the wrong way.
 */
export const EARLY_D = 0.7;

const byIdCache = new WeakMap<readonly PubCar[], Map<string, PubCar>>();
export function carMap(cars: readonly PubCar[]): ReadonlyMap<string, PubCar> {
  let m = byIdCache.get(cars);
  if (!m) byIdCache.set(cars, (m = new Map(cars.map((c) => [c.id, c]))));
  return m;
}

/* ------------------------------------------------------------- higher or lower */

/** Share of two-car rounds where the rules of thumb do point the right way overall, so backing the underdog every time doesn't pay. */
export const RIGHT_SHARE = 0.4;

/**
 * The pairs a two-car round at difficulty `d` draws from. Early in the day
 * (d < EARLY_D) only pairs where the rules of thumb argue both ways, the
 * stronger side right (RIGHT_SHARE) or wrong on the toss of a coin. Later, a weighted coin: with
 * RIGHT_SHARE the pairs where they point the right way overall (all still
 * non-obvious: some rule dissents, or the agreeing ones are weak), else the
 * ones where some rule misleads and the naive call isn't right. Falls back
 * to looser sets, then every candidate, when the chosen kind has none.
 */
function trickSet(ctx: GenCtx, cands: TrickPair[], d: number): TrickPair[] {
  if (!cands.length) return cands;
  // Pairs where a rule of thumb misleads; early, ones where the rules argue both ways.
  const split = (p: TrickPair) => p.t.misleads && p.t.supports;
  const want = d < EARLY_D
    ? ctx.rng() < RIGHT_SHARE ? [(p: TrickPair) => split(p) && p.t.naive === 1, split] : [(p: TrickPair) => split(p) && p.t.naive < 1, split, (p: TrickPair) => p.t.naive < 1]
    : ctx.rng() < RIGHT_SHARE ? [(p: TrickPair) => p.t.naive === 1 && p.t.misleads, (p: TrickPair) => p.t.naive === 1] : [(p: TrickPair) => p.t.naive < 1 && p.t.misleads, (p: TrickPair) => p.t.naive < 1];
  // A kind with only a handful of pairs left (a stat where the rules rarely argue) would deal the
  // same few cars day after day: take the next kind instead.
  for (const f of want) {
    const xs = cands.filter(f);
    if (xs.length >= MIN_SET) return xs;
  }
  return cands;
}

/** The fewest pairs a kind of pair must offer before a round draws from it. */
const MIN_SET = 20;

/**
 * From a set of pairs, one at difficulty `d`: ranked by hardness within the
 * set (closer gaps, closer classes, more rules misleading), a window around
 * the rank `d` maps to (0.5 → easiest, 1 → hardest); cars not seen lately first.
 */
function pickHard(ctx: GenCtx, set: readonly TrickPair[], d: number): TrickPair {
  // Cars not seen lately first (when that leaves enough to choose from), then by hardness.
  const fresh = freshest(ctx, set, (x) => [x.a.id, x.b.id]);
  const sorted = [...(fresh.length >= 12 ? fresh : set)].sort((x, y) => x.hard - y.hard || x.rel - y.rel || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1));
  const q = Math.max(0, Math.min(1, (d - 0.5) / 0.5));
  const k = Math.round(q * (sorted.length - 1));
  const w = Math.max(5, Math.round(sorted.length * 0.08));
  const near = sorted.slice(Math.max(0, k - w), Math.min(sorted.length, k + w + 1));
  return pickSpread(ctx.rng, freshest(ctx, near, (x) => [x.a.id, x.b.id]));
}

/**
 * One pair, each weighted by how rarely its cars come up among the others,
 * so a car with dozens of pairs in the window (a pickup with a sports car's
 * power) is no likelier than one with a single pair.
 */
export function pickSpread<T extends { a: PubCar; b: PubCar }>(rng: Rng, xs: readonly T[]): T {
  const n = new Map<string, number>();
  for (const x of xs) for (const id of [x.a.id, x.b.id]) n.set(id, (n.get(id) ?? 0) + 1);
  const w = xs.map((x) => 1 / n.get(x.a.id)! + 1 / n.get(x.b.id)!);
  let r = rng() * w.reduce((s, v) => s + v, 0);
  for (let i = 0; i < xs.length; i++) { r -= w[i]; if (r < 0) return xs[i]; }
  return xs[xs.length - 1];
}

/** A higher-or-lower round at difficulty `d` (0 medium … 1 hardest), or null when the stat has nothing left. */
export function genHl(ctx: GenCtx, stat: StatKey, d: number): HlRound | null {
  const cands = trickPool(ctx.cars).byStat[stat].filter((p) => !ctx.used.has(p.a.id) && !ctx.used.has(p.b.id));
  if (!cands.length) return null;
  const p = pickHard(ctx, trickSet(ctx, cands, d), d);
  return ctx.rng() < 0.5 ? { type: 'hl', a: p.a.id, b: p.b.id, stat } : { type: 'hl', a: p.b.id, b: p.a.id, stat };
}

/* ------------------------------------------------------------- claims */

/** A claim template: `{A}`/`{a}` is car a with its article (capitalised or not), `{vp}` the comparison, `{b}` car b. */
export const CLAIM_TEMPLATES: readonly string[] = [
  '{A} {vp} than {b}.',
  'Trust me, {a} {vp} than {b}.',
  'I’m telling you, {a} {vp} than {b}.',
  'Bet you a pint {a} {vp} than {b}.',
  'Everyone knows {a} {vp} than {b}.',
  'Swear down: {a} {vp} than {b}.',
  'No contest. {A} {vp} than {b}.',
];

/**
 * The verb phrases for one part, ready for "than", three ways each (the
 * claim's `tpl` picks one): "has more power", "is slower to 60", ...
 */
const PHRASES: Readonly<Record<StatKey, { win: readonly string[]; lose: readonly string[] }>> = {
  power: { win: ['has more power', 'makes more power', 'is more powerful'], lose: ['has less power', 'makes less power', 'is less powerful'] },
  torque: { win: ['has more torque', 'makes more torque', 'has more grunt'], lose: ['has less torque', 'makes less torque', 'has less grunt'] },
  accel: { win: ['gets to {to} quicker', 'is quicker to {to}', 'is faster 0–{to}'], lose: ['is slower to {to}', 'takes longer to get to {to}', 'is slower 0–{to}'] },
  topSpeed: { win: ['has a higher top speed', 'is faster flat out', 'goes faster flat out'], lose: ['has a lower top speed', 'is slower flat out', 'tops out lower'] },
  curbWeight: { win: ['is lighter', 'weighs less', 'is lighter on the scales'], lose: ['is heavier', 'weighs more', 'is heavier on the scales'] },
  displacement: { win: ['has a bigger engine', 'has a larger engine', 'has more cubic capacity'], lose: ['has a smaller engine', 'has a smaller lump', 'has less cubic capacity'] },
  cylinders: { win: ['has more cylinders', 'has more pots', 'has more cylinders'], lose: ['has fewer cylinders', 'has fewer pots', 'has fewer cylinders'] },
  produced: { win: ['was built in bigger numbers', 'had a bigger production run', 'was made in bigger numbers'], lose: ['is rarer', 'had a smaller production run', 'was built in smaller numbers'] },
};
/** How many phrasings each stat has: a claim's `tpl` is template + TEMPLATES × phrasing. */
export const PHRASINGS = 3;

/** The verb phrase for one part, ready for "than": "has more power", "is slower to 60". `variant` picks the wording. */
export function claimPhrase(part: ClaimPart, a: PubCar, variant = 0): string {
  const set = PHRASES[part.stat][part.wins ? 'win' : 'lose'];
  const v = ((variant % set.length) + set.length) % set.length;
  if (part.stat === 'curbWeight' && a.stats.curbWeight?.basis === 'dry') return part.wins ? 'weighs less dry' : 'weighs more dry';
  const to = a.stats.accel?.unit === '0-60 mph' ? '60' : '100 km/h';
  return set[v].replace('{to}', to);
}

/**
 * What the pub calls a car where make and model alone would mislead (a
 * plain "Mercedes 190 E" is not an Evo II) or are ambiguous.
 */
export const PUB_NAMES: Readonly<Record<string, string>> = {
  'vw-golf-gti-mk2-16v': 'Volkswagen Golf GTI Mk2',
  'renault-clio-v6': 'Renault Clio V6',
  'tesla-model-s-plaid': 'Tesla Model S Plaid',
  'tesla-model-3-performance': 'Tesla Model 3 Performance',
  'jeep-trackhawk': 'Jeep Grand Cherokee Trackhawk',
  'dodge-challenger-hellcat': 'Dodge Challenger Hellcat',
  'dodge-charger-426-hemi': 'Dodge Charger 426 Hemi',
  'subaru-impreza-22b': 'Subaru Impreza 22B',
  'mercedes-190e-evo2': 'Mercedes 190 E Evo II',
  'porsche-taycan-turbo-s': 'Porsche Taycan Turbo S',
  'volvo-850-t5r': 'Volvo 850 T-5R',
  'range-rover-sport-svr': 'Range Rover Sport SVR',
  'land-rover-defender-l663-p400': 'Land Rover Defender P400',
  'chevy-camaro-z28-1969': 'Chevrolet Camaro Z/28',
  'chevy-corvette-c5-z06': 'Chevrolet Corvette C5 Z06',
  'toyota-supra-a80-turbo': 'Toyota Supra Mk4',
  'toyota-ae86-gts': 'Toyota Corolla AE86',
  'toyota-camry-v6-xv40': 'Toyota Camry V6',
  'honda-accord-v6-gen8': 'Honda Accord V6',
  'lambo-miura-sv': 'Lamborghini Miura SV',
  'lambo-countach-lp400': 'Lamborghini Countach LP400',
  'lambo-murcielago-lp640': 'Lamborghini Murciélago LP640',
  'audi-r8-v10-gen1': 'Audi R8 V10',
  'alfa-giulia-qv': 'Alfa Romeo Giulia Quadrifoglio',
  'porsche-992-carrera': 'Porsche 911 Carrera (992)',
  'porsche-930-33': 'Porsche 911 Turbo (930)',
  'fiat-nuova-500': 'Fiat Nuova 500',
  'mercedes-amg-gt-r': 'Mercedes-AMG GT R',
  'bmw-m2-comp-f87': 'BMW M2 Competition',
  'ford-mustang-gt-s550': 'Ford Mustang GT',
  'koenigsegg-agera-rs': 'Koenigsegg Agera RS',
  'kia-stinger-gt': 'Kia Stinger GT',
  'vw-up-gti': 'Volkswagen up! GTI',
  'caterham-620r': 'Caterham Seven 620R',
  'lancia-delta-evo': 'Lancia Delta Integrale Evo',
  'mitsubishi-evo-ix': 'Mitsubishi Evo IX',
  'ford-crown-vic-p71': 'Ford Crown Victoria Police Interceptor',
};

/** A short pub name: make and model, plus the generation (or variant) when the model alone is ambiguous: "BMW M3 E30", "Ferrari F40". */
export function pubName(c: PubCar, cars?: readonly PubCar[]): string {
  const named = PUB_NAMES[c.id];
  if (named) return named;
  const model = c.model.split(' / ')[0];
  const base = `${c.make} ${model}`;
  const shared = cars?.some((o) => o.id !== c.id && o.make === c.make && o.model === c.model);
  if (!shared) return base;
  const g = c.generation;
  if (g && g.length <= 6 && !/\s/.test(g) && !model.toLowerCase().includes(g.toLowerCase())) return `${base} ${g}`;
  const v = c.variant.replace(/\s*\([^)]*\)/g, '').split(',')[0].trim();
  return v.toLowerCase().startsWith(c.make.toLowerCase()) ? v : `${c.make} ${v}`;
}

/** "a Ferrari F40", "an Audi RS 2 Avant". */
export function withArticle(name: string): string {
  return `${/^[AEIOU]/i.test(name) ? 'an' : 'a'} ${name}`;
}

/** The claim as the mate at the bar says it. */
export function claimText(cars: readonly PubCar[], r: ClaimRound): string {
  const m = carMap(cars);
  const a = m.get(r.a)!, b = m.get(r.b)!;
  const T = CLAIM_TEMPLATES.length;
  const variant = Math.floor(r.tpl / T);
  // A two-part claim words its second part differently from its first ("makes more power and weighs less").
  const [first, second] = r.parts.map((p, i) => claimPhrase(p, a, variant + i));
  // "has more torque and a smaller lump", not "has more torque and has a smaller lump".
  const verb = /^(has|is) /.exec(first)?.[0];
  const vp = second === undefined ? first : `${first} and ${verb && second.startsWith(verb) ? second.slice(verb.length) : second}`;
  const an = withArticle(pubName(a, cars));
  const tpl = CLAIM_TEMPLATES[((r.tpl % T) + T) % T];
  return tpl.replace('{A}', an[0].toUpperCase() + an.slice(1)).replace('{a}', an).replace('{vp}', vp).replace('{b}', withArticle(pubName(b, cars)));
}

/** Whether one part of a claim holds. */
export function partTrue(cars: readonly PubCar[], r: Pick<ClaimRound, 'a' | 'b'>, part: ClaimPart): boolean {
  const m = carMap(cars);
  const aWins = winner(part.stat, m.get(r.a)!, m.get(r.b)!) === 0;
  return aWins === part.wins;
}

/** Whether the claim is true: every part holds. */
export function claimTruth(cars: readonly PubCar[], r: ClaimRound): boolean {
  return r.parts.every((p) => partTrue(cars, r, p));
}

/** The naive player's chance of believing one part. */
function naiveBelievesPart(a: PubCar, b: PubCar, part: ClaimPart): number {
  const pa = naivePicksA(part.stat, a, b);
  return part.wins ? pa : 1 - pa;
}

/** The naive player's chance of calling a claim right (believes it when every part sounds right). */
export function naiveClaim(cars: readonly PubCar[], r: ClaimRound): number {
  const m = carMap(cars);
  const a = m.get(r.a)!, b = m.get(r.b)!;
  const believe = r.parts.reduce((p, part) => p * naiveBelievesPart(a, b, part), 1);
  return claimTruth(cars, r) ? believe : 1 - believe;
}

/** Share of claims made with two parts ("more power and lighter"), when a fair second part exists. */
export const TWO_PART_SHARE = 0.35;

/**
 * A pub claim at difficulty `d`. `truth` is decided by the caller (a fair
 * coin) so true and false come up equally. `second` lists the stats a
 * second part may use (today's stat budget), empty for one part only.
 */
export function genClaim(ctx: GenCtx, stat: StatKey, d: number, truth: boolean, second: readonly StatKey[]): ClaimRound | null {
  const tp = trickPool(ctx.cars);
  const cands = tp.byStat[stat].filter((p) => !ctx.used.has(p.a.id) && !ctx.used.has(p.b.id));
  if (!cands.length) return null;
  // Counter-intuitive mostly: a pair the rules of thumb get wrong makes a true
  // claim sound false and a false one sound true (see trickSet).
  const p = pickHard(ctx, trickSet(ctx, cands, d), d);
  const [a, b] = ctx.rng() < 0.5 ? [p.a, p.b] : [p.b, p.a];
  const aWins = winner(stat, a, b) === 0;
  const tpl = Math.floor(ctx.rng() * CLAIM_TEMPLATES.length * PHRASINGS);
  const twoPart = second.length > 0 && ctx.rng() < TWO_PART_SHARE;
  if (twoPart) {
    // A second fair stat for the same two cars; prefer the one whose rules of thumb mislead most.
    const options = second.filter((s) => s !== stat && isFair(s, a, b) && !leaks(a, s) && !leaks(b, s))
      .map((s) => ({ s, wrong: tp.all.get(pairKey(s, a.id, b.id))!.t.wrong }))
      .sort((x, y) => y.wrong - x.wrong || (x.s < y.s ? -1 : 1));
    if (options.length) {
      const s2 = options[0].s;
      const a2 = winner(s2, a, b) === 0;
      // True: both parts hold. False: exactly one part is wrong, so it sounds half right.
      const falsePart = truth ? -1 : ctx.rng() < 0.5 ? 0 : 1;
      const parts: [ClaimPart, ClaimPart] = [
        { stat, wins: falsePart === 0 ? !aWins : aWins },
        { stat: s2, wins: falsePart === 1 ? !a2 : a2 },
      ];
      return { type: 'claim', a: a.id, b: b.id, parts, tpl };
    }
  }
  return { type: 'claim', a: a.id, b: b.id, parts: [{ stat, wins: truth ? aWins : !aWins }], tpl };
}

/* ------------------------------------------------------------- order */

/** The key four cars must share to be ordered together on one stat (beyond each having it). */
function groupKey(stat: StatKey, c: PubCar): string {
  if (stat === 'accel') return c.stats.accel!.unit;
  if (stat === 'curbWeight') return c.stats.curbWeight!.basis ?? 'curb';
  if (stat === 'power' || stat === 'torque') return grossEra(c) ? 'gross' : 'net';
  return '';
}

/** Best first: most power, quickest, lightest, most built. */
export function sortBest(stat: StatKey, cs: readonly PubCar[]): PubCar[] {
  const sign = STATS[stat].higherWins ? -1 : 1;
  return [...cs].sort((x, y) => sign * (normalise(x.stats[stat]!) - normalise(y.stats[stat]!)));
}

/** Whether four cars make a fair order: mutually comparable, and every neighbour in the true order a fair call. */
export function fairOrder(stat: StatKey, cs: readonly PubCar[]): boolean {
  if (cs.length !== 4) return false;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (!comparable(stat, cs[i], cs[j])) return false;
  const s = sortBest(stat, cs);
  for (let i = 0; i < 3; i++) if (!isFair(stat, s[i], s[i + 1])) return false;
  return true;
}

/** The true order of an order round, best first, as ids. */
export function trueOrder(cars: readonly PubCar[], r: Pick<OrderRound, 'cars' | 'stat'>): string[] {
  const m = carMap(cars);
  return sortBest(r.stat, r.cars.map((id) => m.get(id)!)).map((c) => c.id);
}

/** 1 exactly right, 0.5 one swap of neighbours away, else 0. */
export function orderScore(truth: readonly string[], given: readonly string[]): 0 | 0.5 | 1 {
  if (truth.length !== given.length) return 0;
  const diff = truth.map((id, i) => id !== given[i]);
  const n = diff.filter(Boolean).length;
  if (n === 0) return 1;
  if (n === 2) {
    const i = diff.indexOf(true);
    if (diff[i + 1] && truth[i] === given[i + 1] && truth[i + 1] === given[i]) return 0.5;
  }
  return 0;
}

/** The naive player's order: by how many rules of thumb favour each car against the others. */
export function naiveOrder(stat: StatKey, cs: readonly PubCar[]): string[] {
  const strength = cs.map((c) => cs.reduce((s, o) => (o === c ? s : s + naiveLean(stat, c, o)), 0));
  return cs.map((c, i) => ({ id: c.id, s: strength[i], i })).sort((x, y) => y.s - x.s || x.i - y.i).map((x) => x.id);
}

function orderHardness(stat: StatKey, tp: TrickPool, cs: readonly PubCar[]): number {
  const s = sortBest(stat, cs);
  const naive = orderScore(s.map((c) => c.id), naiveOrder(stat, cs));
  let wrong = 0, close = 0;
  for (let i = 0; i < 3; i++) {
    const p = tp.all.get(pairKey(stat, s[i].id, s[i + 1].id))!;
    wrong += p.t.wrong / 3; close += (1 - p.ease) / 3;
  }
  return 0.5 * (1 - naive) + 0.25 * wrong + 0.25 * close;
}

/** Put-them-in-order round: four cars of one stat, shown in a shuffled order. */
export function genOrder(ctx: GenCtx, stat: StatKey, d: number): OrderRound | null {
  const tp = trickPool(ctx.cars);
  const all = ctx.cars.filter((c) => hasStat(stat, c) && !ctx.used.has(c.id) && !leaks(c, stat));
  const groups = new Map<string, PubCar[]>();
  for (const c of all) { const k = groupKey(stat, c); groups.set(k, [...(groups.get(k) ?? []), c]); }
  const found: { cs: PubCar[]; h: number }[] = [];
  const seen = new Set<string>();
  // Start from cars not seen lately (most of the time), so the same few don't anchor every order.
  const freshAll = freshest(ctx, all, (c) => [c.id]);
  for (let tries = 0; tries < 400 && found.length < 45; tries++) {
    const anchor = pick(ctx.rng, tries % 4 === 3 ? all : freshAll);
    if (!anchor) return null;
    const group = groups.get(groupKey(stat, anchor))!;
    const fams = new Set([familyKey(anchor)]);
    const cs = [anchor];
    if (tries % 3 === 2) {
      // A tight chain: each next car only just clears the fair gap below the last.
      const sorted = sortBest(stat, group);
      let at = sorted.indexOf(anchor);
      while (cs.length < 4) {
        const last = cs[cs.length - 1];
        const next = sorted.slice(at + 1).filter((c) => !fams.has(familyKey(c)) && isFair(stat, last, c)).slice(0, 3);
        if (!next.length) break;
        const c = pick(ctx.rng, next);
        at = sorted.indexOf(c);
        cs.push(c); fams.add(familyKey(c));
      }
    } else {
      // Otherwise four at random, half the time from the anchor's class band so they look alike.
      const band = tries % 3 === 0 ? group.filter((c) => Math.abs(carClass(c) - carClass(anchor)) <= 1) : group;
      for (const c of shuffle(ctx.rng, band.filter((c) => c !== anchor)).sort((x, y) => (ctx.recent?.get(x.id) ?? 0) - (ctx.recent?.get(y.id) ?? 0))) {
        if (fams.has(familyKey(c))) continue;
        cs.push(c); fams.add(familyKey(c));
        if (cs.length === 4) break;
      }
    }
    if (cs.length < 4 || !fairOrder(stat, cs)) continue;
    const key = cs.map((c) => c.id).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ cs, h: orderHardness(stat, tp, cs) });
  }
  if (!found.length) return null;
  found.sort((x, y) => x.h - y.h);
  const k = Math.round(Math.max(0, Math.min(1, d)) * (found.length - 1));
  const lo = Math.max(0, k - 4), hi = Math.min(found.length, k + 5);
  const chosen = pick(ctx.rng, freshest(ctx, found.slice(lo, hi), (x) => x.cs.map((c) => c.id)));
  // Never deal them already in order (or exactly reversed).
  let shown = shuffle(ctx.rng, chosen.cs.map((c) => c.id));
  const truth = sortBest(stat, chosen.cs).map((c) => c.id);
  for (let i = 0; i < 10 && (shown.join() === truth.join() || shown.join() === [...truth].reverse().join()); i++) shown = shuffle(ctx.rng, shown);
  return { type: 'order', cars: shown as OrderRound['cars'], stat };
}

/** The order question: "Most power first", "Quickest 0–60 mph first". */
export function orderPrompt(stat: StatKey, unit?: string): string {
  switch (stat) {
    case 'power': return 'Most power first';
    case 'torque': return 'Most torque first';
    case 'accel': return unit === '0-60 mph' ? 'Quickest 0–60 mph first' : 'Quickest 0–100 km/h first';
    case 'topSpeed': return 'Highest top speed first';
    case 'curbWeight': return 'Lightest first';
    case 'displacement': return 'Biggest engine first';
    case 'cylinders': return 'Most cylinders first';
    case 'produced': return 'Most built first';
  }
}

/* ------------------------------------------------------------- spec sheet */

/** "Late 1980s", "1990s", "1980s–90s", "1990s–2000s": vague, and true of every year given. */
export function eraHint(years: readonly number[]): string {
  const ys = years.filter(Number.isFinite);
  if (!ys.length) return 'Any era';
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const d1 = Math.floor(lo / 10) * 10, d2 = Math.floor(hi / 10) * 10;
  if (d1 === d2) {
    const third = (y: number) => (y % 10 <= 3 ? 'Early' : y % 10 <= 6 ? 'Mid' : 'Late');
    return third(lo) === third(hi) ? `${third(lo)} ${d1}s` : `${d1}s`;
  }
  const short = Math.floor(d1 / 100) === Math.floor(d2 / 100) ? String(d2).slice(2) : String(d2);
  return `${d1}s–${short}s`;
}

/** The stats a sheet can show for a car (every one it can be asked about, unless its name states it). */
export function sheetStats(c: PubCar): StatKey[] {
  return STAT_KEYS.filter((k) => hasStat(k, c) && !leaks(c, k));
}

/** Which side of the Atlantic a unit reads as; litres, counts and units read as either. */
const UNIT_SYSTEM: Readonly<Record<string, 'imperial' | 'metric'>> = {
  hp: 'imperial', bhp: 'imperial', 'lb-ft': 'imperial', lb: 'imperial', mph: 'imperial', 'cu in': 'imperial', '0-60 mph': 'imperial',
  PS: 'metric', kW: 'metric', Nm: 'metric', kgm: 'metric', kg: 'metric', 'km/h': 'metric', cc: 'metric', '0-100 km/h': 'metric',
};

/**
 * The shown stats on which a decoy's own figure is quoted in the other
 * system of units from the sheet's (lb-ft against Nm): a decoy that the
 * units alone rule out ("only the American car would be in hp").
 */
export function unitMismatches(stats: readonly StatKey[], answer: PubCar, decoy: PubCar): StatKey[] {
  return stats.filter((k) => {
    const x = answer.stats[k], y = decoy.stats[k];
    if (!x || !y || !hasStat(k, decoy)) return false;
    const sx = UNIT_SYSTEM[x.unit], sy = UNIT_SYSTEM[y.unit];
    return !!sx && !!sy && sx !== sy;
  });
}

/** The shown stats on which a decoy is told apart from the answer by more than the fairness gap. */
export function tellsApart(stats: readonly StatKey[], answer: PubCar, decoy: PubCar): StatKey[] {
  return stats.filter((s) => isFair(s, answer, decoy));
}

/** How a casual player reads a sheet: a class from the headline figure. */
export function impliedClass(c: PubCar, stats: readonly StatKey[]): number | null {
  const band = (v: number, cuts: number[], up: boolean) => { let k = 0; for (const x of cuts) if (up ? v >= x : v <= x) k++; return k; };
  if (stats.includes('power')) return band(normalise(c.stats.power!), [75, 150, 300, 450], true);
  if (stats.includes('topSpeed')) return band(normalise(c.stats.topSpeed!), [190, 230, 280, 330], true);
  if (stats.includes('accel')) return band(c.stats.accel!.value + (c.stats.accel!.unit === '0-60 mph' ? 0.3 : 0), [9, 6.5, 4.8, 3.3], false);
  if (stats.includes('torque')) return band(normalise(c.stats.torque!), [150, 300, 500, 700], true);
  if (stats.includes('cylinders')) return band(c.stats.cylinders!.value, [5, 6, 8, 12], true);
  if (stats.includes('displacement')) return band(normalise(c.stats.displacement!), [1700, 2600, 4000, 6000], true);
  return null;
}

/** The naive player's chance of picking the right car off a sheet. */
export function naiveSheet(cars: readonly PubCar[], r: SheetRound): number {
  const m = carMap(cars);
  const ans = m.get(r.answer)!;
  const want = impliedClass(ans, r.stats);
  if (want === null) return 1 / 3;
  const dist = r.options.map((id) => Math.abs(carClass(m.get(id)!) - want));
  const best = Math.min(...dist);
  const tied = r.options.filter((_, i) => dist[i] === best);
  return tied.includes(r.answer) ? 1 / tied.length : 0;
}

/** Whether a sheet is fair: every decoy differs from the answer by a fair gap on some shown stat, no two options share a family. */
export function fairSheet(cars: readonly PubCar[], r: SheetRound): boolean {
  const m = carMap(cars);
  const ans = m.get(r.answer);
  const opts = r.options.map((id) => m.get(id));
  if (!ans || opts.some((o) => !o) || !r.options.includes(r.answer) || new Set(r.options).size !== 3) return false;
  if (new Set(opts.map((o) => familyKey(o!))).size !== 3) return false;
  if (r.stats.length < 3 || r.stats.length > 5 || !r.stats.every((s) => hasStat(s, ans))) return false;
  if (eraHint(opts.map((o) => firstYear(o!))) !== r.era) return false;
  // No option's name may state a shown figure (that would rule it in or out by reading).
  if (opts.some((o) => r.stats.some((k) => leaks(o!, k)))) return false;
  return opts.every((o) => o === ans || tellsApart(r.stats, ans, o!).length > 0);
}

/** How many years apart a spec sheet's decoy and answer may be, where the pool allows. */
const ERA_SPAN = 15;

/** Whose-spec-sheet round at difficulty `d`: the answer's sheet, two plausible decoys. */
export function genSheet(ctx: GenCtx, d: number): SheetRound | null {
  const free = ctx.cars.filter((c) => !ctx.used.has(c.id));
  const answers = free.filter((c) => sheetStats(c).length >= 4);
  // The least-seen answers first, then any.
  const fresh = freshest(ctx, answers, (c) => [c.id]);
  for (let tries = 0; tries < 40; tries++) {
    const ans = pick(ctx.rng, tries < 20 ? fresh : answers);
    if (!ans) return null;
    const avail = sheetStats(ans);
    const n = Math.min(avail.length, d < 0.7 ? 5 : d < 0.85 ? 4 : 3);
    const shown = shuffle(ctx.rng, [...avail]).slice(0, n);
    const stats = STAT_KEYS.filter((k) => shown.includes(k));
    const y = firstYear(ans), cls = carClass(ans);
    // Plausible decoys only: the same kind of car (no limousine for a hot hatch), a class apart at most,
    // and no name that states a shown figure.
    const all = free.filter((c) => c.id !== ans.id && familyKey(c) !== familyKey(ans) && sameBodyGroup(ans, c) && Math.abs(carClass(c) - cls) <= 1 && !stats.some((k) => leaks(c, k)))
      .map((c) => {
        const apart = tellsApart(stats, ans, c);
        const units = unitMismatches(stats, ans, c).length;
        const dy = Math.abs(firstYear(c) - y);
        // Lower is more plausible: same class, same era, same units, told apart by as little as possible, not seen lately.
        const far = Math.abs(carClass(c) - cls) + (Number.isFinite(dy) ? dy / 6 : 3) + (dy > 9 ? 6 : 0) + 0.3 * (apart.length - 1) + 2 * units + 3 * (ctx.recent?.get(c.id) ?? 0);
        return { c, apart, units, far };
      })
      .filter((x) => x.apart.length > 0)
      .sort((p, q) => p.far - q.far || (p.c.id < q.c.id ? -1 : 1));
    // Decoys quoted in the sheet's own units when there are enough of them, so the units don't point to the answer.
    // And from the same era (within ERA_SPAN years) when there are enough of those too.
    const sameUnits = all.filter((x) => x.units === 0);
    const units = sameUnits.length >= 2 ? sameUnits : all;
    const sameEra = units.filter((x) => Math.abs(firstYear(x.c) - y) <= ERA_SPAN);
    const decoys = sameEra.length >= 2 ? sameEra : units;
    // Harder: choose from the closest few; medium: from a wider band.
    const k = Math.max(4, Math.round(24 * (1 - d)) + 4);
    const band = decoys.slice(0, k);
    const chosen: PubCar[] = [];
    for (const x of shuffle(ctx.rng, [...band])) {
      if (chosen.some((c) => familyKey(c) === familyKey(x.c))) continue;
      chosen.push(x.c);
      if (chosen.length === 2) break;
    }
    if (chosen.length < 2) continue;
    const options = shuffle(ctx.rng, [ans.id, chosen[0].id, chosen[1].id]) as SheetRound['options'];
    const era = eraHint([ans, ...chosen].map(firstYear));
    return { type: 'sheet', answer: ans.id, options, stats, era };
  }
  return null;
}

/* ------------------------------------------------------------- guess */

/** Stats a figure can be guessed for (cylinders is too easy to land exactly). */
export const GUESS_STATS: readonly StatKey[] = ['power', 'torque', 'accel', 'topSpeed', 'curbWeight', 'displacement', 'produced'];

export interface GuessScale {
  /** Slider ends, in the car's own unit. */
  min: number;
  max: number;
  /** Smallest step for the number input and arrow keys. */
  step: number;
  /** True when the slider should move on a log scale. */
  log: boolean;
  /** Labelled ticks along the slider, in the same unit. */
  ticks: number[];
}

/** The slider for a stat in a unit: wide enough for every car, labelled at round numbers. */
export function guessScale(stat: StatKey, unit: string): GuessScale {
  const S = (min: number, max: number, step: number, log: boolean, ticks: number[]): GuessScale => ({ min, max, step, log, ticks });
  switch (stat) {
    case 'power':
      return unit === 'kW' ? S(5, 1500, 1, true, [10, 50, 100, 250, 500, 1000]) : S(5, 2000, 1, true, [10, 50, 100, 250, 500, 1000, 2000]);
    case 'torque':
      if (unit === 'lb-ft') return S(20, 1800, 1, true, [25, 50, 100, 250, 500, 1000]);
      if (unit === 'kgm') return S(3, 250, 0.1, true, [5, 10, 25, 50, 100, 250]);
      return S(30, 2500, 1, true, [50, 100, 250, 500, 1000, 2000]);
    case 'accel': return S(1.5, 20, 0.1, false, [2, 5, 10, 15, 20]);
    case 'topSpeed': return unit === 'mph' ? S(30, 300, 1, false, [50, 100, 150, 200, 250, 300]) : S(50, 500, 1, false, [100, 200, 300, 400, 500]);
    case 'curbWeight': return unit === 'lb' ? S(900, 6600, 10, false, [1000, 2000, 3000, 4000, 5000, 6000]) : S(400, 3000, 5, false, [500, 1000, 1500, 2000, 2500, 3000]);
    case 'displacement':
      if (unit === 'L') return S(0.4, 9, 0.1, true, [0.5, 1, 2, 4, 8]);
      if (unit === 'cu in') return S(25, 550, 1, true, [50, 100, 200, 400]);
      return S(400, 9000, 1, true, [500, 1000, 2000, 4000, 8000]);
    case 'cylinders': return S(1, 16, 1, false, [2, 4, 6, 8, 12, 16]);
    case 'produced': return S(10, 20_000_000, 1, true, [10, 100, 1000, 10_000, 100_000, 1_000_000, 10_000_000]);
  }
}

/** Slider position (0..1) for a value on the scale, linear or log. */
export function toSlider(sc: GuessScale, v: number): number {
  const x = Math.min(sc.max, Math.max(sc.min, v));
  return sc.log ? Math.log(x / sc.min) / Math.log(sc.max / sc.min) : (x - sc.min) / (sc.max - sc.min);
}
/** The value at a slider position (0..1), snapped to the scale's step. */
export function fromSlider(sc: GuessScale, t: number): number {
  const u = Math.min(1, Math.max(0, t));
  const raw = sc.log ? sc.min * Math.pow(sc.max / sc.min, u) : sc.min + u * (sc.max - sc.min);
  return snap(sc, raw);
}
/** A value clamped to the scale and rounded to its step (no float dust: 4.300000001 → 4.3). */
export function snap(sc: GuessScale, v: number): number {
  const x = Math.min(sc.max, Math.max(sc.min, v));
  const n = Math.round(x / sc.step) * sc.step;
  const dec = sc.step < 1 ? Math.ceil(-Math.log10(sc.step)) : 0;
  return Math.min(sc.max, Math.max(sc.min, Number(n.toFixed(dec))));
}
/** Where the slider starts: the middle of the scale (geometric middle on a log scale). */
export function guessStart(sc: GuessScale): number {
  return fromSlider(sc, 0.5);
}

/** A figure solid enough to be guessed: askable, no footnote (test, limiter, estimate, gross), curb weight only, inside its slider. */
export function guessable(c: PubCar, stat: StatKey): boolean {
  if (!GUESS_STATS.includes(stat) || !hasStat(stat, c)) return false;
  const s = c.stats[stat]!;
  if (s.note) return false;
  if (stat === 'curbWeight' && (s.basis ?? 'curb') !== 'curb') return false;
  if ((stat === 'power' || stat === 'torque') && grossEra(c)) return false;
  const sc = guessScale(stat, s.unit);
  return s.value >= sc.min && s.value <= sc.max;
}

/**
 * The scoring bands for a guess: within `full` scores a point, within
 * `half` half a point. Seconds for acceleration; a ratio for production
 * runs (×1.15 either way, on a log scale where a share of the figure is
 * too fine); otherwise a share of the actual figure.
 */
export function guessBands(stat: StatKey): { kind: 'abs' | 'ratio' | 'rel'; full: number; half: number } {
  if (stat === 'accel') return { kind: 'abs', full: 0.2, half: 0.5 };
  if (stat === 'produced') return { kind: 'ratio', full: 1.15, half: 1.35 };
  return { kind: 'rel', full: 0.05, half: 0.12 };
}

/** The range [lo, hi] around the actual figure that scores at least `which`. */
export function guessBand(stat: StatKey, actual: number, which: 'full' | 'half'): [number, number] {
  const b = guessBands(stat), x = b[which];
  if (b.kind === 'abs') return [actual - x, actual + x];
  if (b.kind === 'ratio') return [actual / x, actual * x];
  return [actual * (1 - x), actual * (1 + x)];
}

/** 1 within 5% (accel 0.2 s; production ×1.15), 0.5 within 12% (accel 0.5 s; production ×1.35), else 0. */
export function guessScore(stat: StatKey, actual: number, guess: number): 0 | 0.5 | 1 {
  if (!Number.isFinite(guess)) return 0;
  const EPS = 1e-9;
  const off = Math.abs(guess - actual);
  if (stat === 'accel') return off <= 0.2 + EPS ? 1 : off <= 0.5 + EPS ? 0.5 : 0;
  if (stat === 'produced') {
    if (guess <= 0 || actual <= 0) return 0;
    const ratio = Math.max(guess / actual, actual / guess);
    return ratio <= 1.15 + EPS ? 1 : ratio <= 1.35 + EPS ? 0.5 : 0;
  }
  const rel = actual > 0 ? off / actual : Infinity;
  return rel <= 0.05 + EPS ? 1 : rel <= 0.12 + EPS ? 0.5 : 0;
}

/** How far off a guess was, for the reveal: signed, in the unit, and as a share of the actual figure. */
export function guessOff(actual: number, guess: number): { diff: number; rel: number } {
  return { diff: guess - actual, rel: actual > 0 ? (guess - actual) / actual : 0 };
}

/** A casual player's guess: the middle figure among cars of the same class (and accel unit), in this car's unit. */
export function naiveGuess(cars: readonly PubCar[], c: PubCar, stat: StatKey): number {
  const s = c.stats[stat]!;
  const peers = cars.filter((o) => o !== c && hasStat(stat, o) && carClass(o) === carClass(c) && (stat !== 'accel' || o.stats.accel!.unit === s.unit));
  const pool = peers.length >= 3 ? peers : cars.filter((o) => o !== c && hasStat(stat, o) && (stat !== 'accel' || o.stats.accel!.unit === s.unit));
  const vs = pool.map((o) => normalise(o.stats[stat]!)).sort((x, y) => x - y);
  const mid = vs.length ? vs[Math.floor(vs.length / 2)] : normalise(s);
  return stat === 'accel' ? mid : convert({ value: mid, unit: baseUnit(stat) }, s.unit);
}

/** The common unit `normalise` returns for a stat. */
function baseUnit(stat: StatKey): string {
  return { power: 'kW', torque: 'Nm', accel: '0-100 km/h', topSpeed: 'km/h', curbWeight: 'kg', displacement: 'cc', cylinders: 'count', produced: 'units' }[stat];
}

/** Guess-the-figure round at difficulty `d`: harder when the class-typical guess is further off. */
export function genGuess(ctx: GenCtx, stat: StatKey, d: number): GuessRound | null {
  // Not a car whose name states the figure, nor one an untouched slider would already score.
  const cands = ctx.cars.filter((c) => !ctx.used.has(c.id) && guessable(c, stat) && !leaks(c, stat) &&
    guessScore(stat, c.stats[stat]!.value, guessStart(guessScale(stat, c.stats[stat]!.unit))) === 0)
    .map((c) => {
      const actual = c.stats[stat]!.value;
      const g = naiveGuess(ctx.cars, c, stat);
      const off = stat === 'accel' ? Math.abs(g - actual) / 2 : Math.abs(Math.log(Math.max(g, 1e-6) / actual));
      return { c, off };
    })
    .sort((x, y) => x.off - y.off || (x.c.id < y.c.id ? -1 : 1));
  if (!cands.length) return null;
  const k = Math.round(Math.max(0, Math.min(1, d)) * (cands.length - 1));
  const near = cands.slice(Math.max(0, k - 3), Math.min(cands.length, k + 4));
  return { type: 'guess', car: pick(ctx.rng, freshest(ctx, near, (x) => [x.c.id])).c.id, stat };
}

/* ------------------------------------------------------------- checks for saves */

const readable = (c: PubCar | undefined, stat: StatKey) => {
  const s = c?.stats[stat];
  return !!s && Number.isFinite(s.value) && s.value >= 0;
};

/**
 * Whether a saved round can still be drawn and scored with this car list.
 * Loose on purpose (as `answerable`): tighter fairness rules don't void a
 * round already dealt; only data that would break the page does.
 */
export function playable(cars: readonly PubCar[], r: Round): boolean {
  const m = carMap(cars);
  switch (r.type) {
    case 'hl': return answerable(r.stat, m.get(r.a), m.get(r.b));
    case 'claim': return r.parts.every((p) => answerable(p.stat, m.get(r.a), m.get(r.b)));
    case 'sheet': return r.options.every((id) => m.has(id)) && r.stats.every((s) => readable(m.get(r.answer), s));
    case 'order': {
      const cs = r.cars.map((id) => m.get(id));
      return cs.every((c) => readable(c, r.stat)) && (r.stat !== 'accel' || new Set(cs.map((c) => c!.stats.accel!.unit)).size === 1);
    }
    case 'guess': return readable(m.get(r.car), r.stat);
  }
}

/** Every car id a round shows. */
export function roundCars(r: Round): string[] {
  switch (r.type) {
    case 'hl': case 'claim': return [r.a, r.b];
    case 'sheet': return [...r.options];
    case 'order': return [...r.cars];
    case 'guess': return [r.car];
  }
}

/** Every stat a round compares (a sheet's shown stats are not comparisons, so none). */
export function roundStats(r: Round): StatKey[] {
  switch (r.type) {
    case 'hl': case 'order': case 'guess': return [r.stat];
    case 'claim': return r.parts.map((p) => p.stat);
    case 'sheet': return [];
  }
}
