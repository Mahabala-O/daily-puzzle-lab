/**
 * Pub Argument "Keep arguing": winner-stays-on higher-or-lower. Challengers
 * come from the trick pool (pairs a casual player's rules of thumb don't
 * settle), and get harder as the streak grows: from medium at the start to
 * the hardest calls by about a dozen in a row. Pure and seeded.
 */
import { STAT_KEYS, type EndlessRun, type Pairing, type PubCar, type StatKey } from './types.ts';
import { winner } from './questions.ts';
import { buildPool, hashSeed, mulberry32, nearEase, orient, pick } from './pairs.ts';
import { nearQ, trickPool, type TrickPair } from './rounds.ts';

/** How many recent ids a new challenger avoids. */
export const RECENT = 12;
/** Target trick rank (0 easiest … 1 hardest non-obvious pair): from START, up by STEP a round, to MAX. */
export const ENDLESS_START = 0.3;
export const ENDLESS_STEP = 0.055;
export const ENDLESS_MAX = 0.97;

export function endlessTarget(streak: number): number {
  return Math.min(ENDLESS_MAX, ENDLESS_START + streak * ENDLESS_STEP);
}

const stepRng = (seed: number, step: number) => mulberry32(hashSeed(`pub-argument:endless:${seed}:${step}`));

/** A fresh seed for a new run (not for the daily: that comes from the day number). */
export function newSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}

/** The first round of a run: a non-obvious pair at a medium trick rank. */
export function startEndless(cars: readonly PubCar[], seed: number): EndlessRun {
  const tp = trickPool(cars);
  const rng = stepRng(seed, 0);
  const stat = pick(rng, STAT_KEYS.filter((k) => tp.byStat[k].length));
  const p = pick(rng, nearQ(tp.byStat[stat], (x) => x.hq, endlessTarget(0)));
  const round = orient(rng, p);
  return { seed, step: 0, streak: 0, round, recent: [round.a, round.b], over: false };
}

/**
 * The next challenger for `champion`: a random stat the champion can be asked
 * about fairly (and not obviously), a challenger that is neither the
 * champion nor `previous` (the car just beaten) nor recently seen. Falls
 * back to looser exclusions, then to obvious pairs, then to a fresh pair, so
 * a run can always continue.
 */
export function challenger(cars: readonly PubCar[], seed: number, step: number, champion: string, previous: string, recent: readonly string[], streak: number, lastStat?: StatKey): Pairing {
  const pool = buildPool(cars);
  const tp = trickPool(cars);
  const rng = stepRng(seed, step);
  const other = (p: { a: PubCar; b: PubCar }) => (p.a.id === champion ? p.b.id : p.a.id);
  const target = endlessTarget(streak);
  const tiers = [new Set([champion, previous, ...recent]), new Set([champion, previous])];
  // Tricky partners first; a champion with none left may face an obvious one.
  const tricky = tp.partners.get(champion) ?? {}, any = pool.partners.get(champion) ?? {};
  for (const loose of [false, true]) {
    for (const banned of tiers) {
      const options = STAT_KEYS.map((k) => [k, ((loose ? any[k] : tricky[k]) ?? []).filter((p) => !banned.has(other(p)))] as const).filter(([, ps]) => ps.length);
      if (!options.length) continue;
      // Change the subject when possible.
      const fresh = options.filter(([k]) => k !== lastStat);
      const [stat, ps] = pick(rng, fresh.length ? fresh : options);
      const p = loose ? pick(rng, nearEase(ps, 1 - target)) : pick(rng, nearQ(ps as unknown as readonly TrickPair[], (x) => x.hq, target));
      return { a: champion, b: other(p), stat };
    }
  }
  // The champion has no fair partner left: retire it and deal a fresh pair.
  const banned = new Set([champion, previous]);
  const stat = pick(rng, STAT_KEYS.filter((k) => tp.byStat[k].some((p) => !banned.has(p.a.id) && !banned.has(p.b.id))));
  const ps = tp.byStat[stat].filter((p) => !banned.has(p.a.id) && !banned.has(p.b.id));
  return orient(rng, pick(rng, nearQ(ps, (x) => x.hq, target)));
}

/** The right card of a round: 0 for `a`, 1 for `b`. */
export function rightAnswer(cars: readonly PubCar[], round: Pairing): 0 | 1 {
  const pool = buildPool(cars);
  return winner(round.stat, pool.byId.get(round.a)!, pool.byId.get(round.b)!);
}

/** The run with the last reveal dismissed (the player pressed Next). */
export function withoutPrev(run: EndlessRun): EndlessRun {
  if (run.prev === undefined) return run;
  const { prev: _, ...rest } = run;
  return rest;
}

/**
 * Plays one pick in a run. Right: the winner stays on (same side), a new
 * challenger comes in, the streak grows. Wrong: the run is over.
 */
export function answerEndless(cars: readonly PubCar[], run: EndlessRun, pick: 0 | 1): EndlessRun {
  if (run.over) return run;
  run = withoutPrev(run);
  const right = rightAnswer(cars, run.round);
  const correct = pick === right;
  if (!correct) return { ...run, over: true, last: { pick, correct } };
  const champion = right === 0 ? run.round.a : run.round.b;
  const loser = right === 0 ? run.round.b : run.round.a;
  const step = run.step + 1, streak = run.streak + 1;
  const next = challenger(cars, run.seed, step, champion, loser, run.recent, streak, run.round.stat);
  // Keep the champion where it was sitting.
  const round = next.a === champion && right === 1 ? { a: next.b, b: champion, stat: next.stat }
    : next.b === champion && right === 0 ? { a: champion, b: next.a, stat: next.stat } : next;
  const recent = [...run.recent, round.a, round.b].filter((id, i, xs) => xs.lastIndexOf(id) === i).slice(-RECENT);
  const stays = round.a === champion || round.b === champion;
  return { seed: run.seed, step, streak, round, recent, over: false, last: { pick, correct }, prev: run.round, ...(stays ? { champion } : {}) };
}
