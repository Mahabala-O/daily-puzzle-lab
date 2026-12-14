import { beforeAll, describe, expect, it } from 'vitest';
import { DAILY_ROUNDS, dailyRounds, difficulty, gradeClaim, gradeGuess, gradeHl, gradeOrder, gradeSheet, MAX_PER_STAT, MIX, naiveScore, oracleAnswer, randomScore, ROUND_LABELS } from './daily.ts';
import {
  claimText, claimTruth, fairOrder, fairSheet, guessable, guessScale, guessStart, leaks, orderScore, pairKey, partTrue, playable, roundCars, roundStats, sortBest, tellsApart, trickPool, trueOrder,
  unitMismatches,
} from './rounds.ts';
import { comparable, familyKey, figuresOf, hasStat, isFair, minRelFor, STATS, winner } from './questions.ts';
import { carClass, sameBodyGroup, votes } from './heuristics.ts';
import { answerScore, dayScore } from './store.ts';
import { ROUND_TYPES, type PubCar, type Round, type RoundType, type StatKey } from './types.ts';
import data from './cars.json';

const cars = data as PubCar[];
const byId = new Map(cars.map((c) => [c.id, c]));
const car = (id: string) => byId.get(id)!;
const DAYS = 1000;
let days: Round[][] = [];
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

beforeAll(() => {
  days = Array.from({ length: DAYS }, (_, i) => dailyRounds(cars, i + 1));
}, 300_000);

/** Every pairwise comparison a round asks the player to make, as [stat, a, b]. */
function comparisons(r: Round): [StatKey, PubCar, PubCar][] {
  switch (r.type) {
    case 'hl': return [[r.stat, car(r.a), car(r.b)]];
    case 'claim': return r.parts.map((p) => [p.stat, car(r.a), car(r.b)]);
    case 'order': { const s = sortBest(r.stat, r.cars.map(car)); return [0, 1, 2].map((i) => [r.stat, s[i], s[i + 1]]); }
    default: return [];
  }
}

describe(`v2 daily sets, days 1..${DAYS}`, () => {
  it('generate ten rounds every day, in the agreed mix', () => {
    expect(days).toHaveLength(DAYS);
    for (const d of days) {
      expect(d).toHaveLength(DAILY_ROUNDS);
      for (const t of ROUND_TYPES) expect(d.filter((r) => r.type === t).length, t).toBe(MIX[t]);
      expect(d[0].type).toBe('hl');
    }
  });
  it('never deal the same kind of round twice in a row', () => {
    for (const d of days) for (let i = 1; i < d.length; i++) expect(d[i].type).not.toBe(d[i - 1].type);
  });
  it('are the same for the same day, whoever deals them', () => {
    expect(dailyRounds(cars, 1)).toEqual(days[0]);
    expect(dailyRounds(cars, 777)).toEqual(days[776]);
    expect(dailyRounds(structuredClone(cars), 42)).toEqual(days[41]);
    expect(days[0]).not.toEqual(days[1]);
  });
  it('pass every fairness rule for every comparison they imply', () => {
    for (const d of days) {
      for (const r of d) {
        for (const [stat, a, b] of comparisons(r)) expect(isFair(stat, a, b), `${stat} ${a.id} ${b.id} in ${JSON.stringify(r)}`).toBe(true);
        expect(playable(cars, r)).toBe(true);
      }
    }
  });
  it('never deal a higher-or-lower or claim pair that class alone settles', () => {
    const tp = trickPool(cars);
    for (const d of days) {
      for (const r of d) {
        if (r.type === 'hl') expect(tp.all.get(pairKey(r.stat, r.a, r.b))!.t.obvious, JSON.stringify(r)).toBe(false);
        if (r.type === 'claim') expect(tp.all.get(pairKey(r.parts[0].stat, r.a, r.b))!.t.obvious, JSON.stringify(r)).toBe(false);
      }
    }
  });
  it('make claims whose truth is the truth of every part, worded from the data', () => {
    for (const d of days) {
      for (const r of d) {
        if (r.type !== 'claim') continue;
        expect(claimTruth(cars, r)).toBe(r.parts.every((p) => partTrue(cars, r, p)));
        if (r.parts.length === 2) {
          expect(r.parts[0].stat).not.toBe(r.parts[1].stat);
          // A false two-part claim is half right: exactly one part fails.
          if (!claimTruth(cars, r)) expect(r.parts.filter((p) => partTrue(cars, r, p))).toHaveLength(1);
        }
        const text = claimText(cars, r);
        expect(text).not.toMatch(/\{|\}|undefined/);
        expect(text.length).toBeLessThan(160);
      }
    }
  });
  it('balance true and false claims', () => {
    const claims = days.flat().filter((r): r is Extract<Round, { type: 'claim' }> => r.type === 'claim');
    const share = claims.filter((r) => claimTruth(cars, r)).length / claims.length;
    console.log(`claims: ${claims.length}, true share ${(share * 100).toFixed(1)}%, two-part ${(claims.filter((r) => r.parts.length === 2).length / claims.length * 100).toFixed(1)}%`);
    expect(share).toBeGreaterThan(0.4);
    expect(share).toBeLessThan(0.6);
    // Every block of 100 days stays near even too.
    for (let i = 0; i < DAYS; i += 100) {
      const block = days.slice(i, i + 100).flat().filter((r): r is Extract<Round, { type: 'claim' }> => r.type === 'claim');
      const s = block.filter((r) => claimTruth(cars, r)).length / block.length;
      expect(s).toBeGreaterThan(0.35);
      expect(s).toBeLessThan(0.65);
    }
    // Both wordings of a part ("more" and "less") come up.
    const wins = claims.flatMap((r) => r.parts).filter((p) => p.wins).length / claims.flatMap((r) => r.parts).length;
    expect(wins).toBeGreaterThan(0.35);
    expect(wins).toBeLessThan(0.65);
  });
  it('make orders of four mutually comparable cars, fair at every step, dealt out of order', () => {
    for (const d of days) {
      for (const r of d) {
        if (r.type !== 'order') continue;
        const cs = r.cars.map(car);
        expect(fairOrder(r.stat, cs)).toBe(true);
        for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) expect(comparable(r.stat, cs[i], cs[j])).toBe(true);
        const truth = trueOrder(cars, r);
        expect(r.cars.join()).not.toBe(truth.join());
        expect(r.cars.join()).not.toBe([...truth].reverse().join());
      }
    }
  });
  it('make spec sheets with plausible decoys that the sheet still rules out', () => {
    for (const d of days) {
      for (const r of d) {
        if (r.type !== 'sheet') continue;
        expect(fairSheet(cars, r), JSON.stringify(r)).toBe(true);
        const ans = car(r.answer);
        expect(r.stats.length).toBeGreaterThanOrEqual(3);
        expect(r.stats.length).toBeLessThanOrEqual(5);
        for (const s of r.stats) expect(hasStat(s, ans)).toBe(true);
        expect(new Set(r.options.map((id) => familyKey(car(id)))).size).toBe(3);
        for (const id of r.options) {
          if (id === r.answer) continue;
          const apart = tellsApart(r.stats, ans, car(id));
          expect(apart.length, `${id} vs ${r.answer}`).toBeGreaterThan(0);
          // The telling stat is one the decoy has, in a comparable unit and basis, beyond the fair gap.
          for (const s of apart) { expect(comparable(s, ans, car(id))).toBe(true); expect(isFair(s, ans, car(id))).toBe(true); }
        }
        expect(r.era).toMatch(/^(Early |Mid |Late )?\d{4}s(–(\d{2}|\d{4})s)?$/);
      }
    }
  });
  it('only ask for figures that are solid enough to guess, inside the slider', () => {
    for (const d of days) {
      for (const r of d) {
        if (r.type !== 'guess') continue;
        const c = car(r.car), s = c.stats[r.stat]!;
        expect(guessable(c, r.stat)).toBe(true);
        expect(s.note).toBeUndefined();
        const sc = guessScale(r.stat, s.unit);
        expect(s.value).toBeGreaterThanOrEqual(sc.min);
        expect(s.value).toBeLessThanOrEqual(sc.max);
      }
    }
  });
  it('compare each stat at most twice a day, and never show a car twice', () => {
    let reused = 0;
    for (const d of days) {
      const counts = new Map<string, number>();
      for (const k of d.flatMap(roundStats)) counts.set(k, (counts.get(k) ?? 0) + 1);
      for (const [k, n] of counts) expect(n, k).toBeLessThanOrEqual(MAX_PER_STAT);
      const ids = d.flatMap(roundCars);
      reused += ids.length - new Set(ids).size;
    }
    expect(reused).toBe(0);
  });
  it('have an answer key the oracle scores 10/10 with, and a naive player well below', () => {
    const naiveByType: Record<string, number[]> = {}, randomByType: Record<string, number[]> = {};
    const byIndex = Array.from({ length: DAILY_ROUNDS }, () => [] as number[]);
    const naiveDays: number[] = [];
    for (const d of days) {
      expect(dayScore({ answers: d.map((r) => oracleAnswer(cars, r)) })).toBe(10);
      let total = 0;
      d.forEach((r, i) => {
        const n = naiveScore(cars, r);
        (naiveByType[r.type] ??= []).push(n);
        (randomByType[r.type] ??= []).push(randomScore(r));
        byIndex[i].push(n);
        total += n;
      });
      naiveDays.push(total);
    }
    const report = (Object.keys(naiveByType) as RoundType[]).map((t) => `${ROUND_LABELS[t]}: naive ${mean(naiveByType[t]).toFixed(3)} (random ${mean(randomByType[t]).toFixed(3)}), oracle 1`).join('\n  ');
    const hlClaim = [...naiveByType.hl, ...naiveByType.claim];
    console.log(`naive player, per round type:\n  ${report}\nnaive per round index: ${byIndex.map((xs) => mean(xs).toFixed(2)).join(' ')}\nnaive day mean ${mean(naiveDays).toFixed(2)}/10 (min ${Math.min(...naiveDays)}, max ${Math.max(...naiveDays)}); oracle 10/10; naive on hl+claim ${(mean(hlClaim) * 100).toFixed(1)}%`);
    expect(mean(naiveDays)).toBeLessThan(6);
    expect(mean(naiveDays)).toBeGreaterThan(2.5);
    // Rules of thumb get about half the two-car calls right: not a gimme, not a coin toss rigged against them.
    expect(mean(hlClaim)).toBeGreaterThan(0.4);
    expect(mean(hlClaim)).toBeLessThan(0.65);
    // The first round is no gimme: at medium, the rules of thumb can't settle it.
    expect(mean(byIndex[0])).toBeLessThanOrEqual(0.6);
    // The day still gets harder for them (later two-car rounds keep a share where the
    // rules of thumb are right, so backing the underdog every time doesn't pay either).
    expect(mean(byIndex.slice(0, 3).flat())).toBeGreaterThan(mean(byIndex.slice(7).flat()) + 0.07);
  });
  it('never show a car whose name states the figure being asked or shown', () => {
    // "Corrado VR6" on a sheet of six cylinders, "Huracán LP 610-4" on power, "Cobra 427" on engine size.
    let leaked = 0;
    for (const d of days.slice(0, 365)) {
      for (const r of d) {
        const shown = r.type === 'sheet' ? r.stats : roundStats(r);
        for (const id of roundCars(r)) for (const k of shown) if (leaks(car(id), k)) { leaked++; console.log('leak', k, id, JSON.stringify(r)); }
      }
    }
    expect(leaked).toBe(0);
  });
  it('make spec sheets whose units don’t give the answer away, with decoys of the same kind of car', () => {
    let told = 0, sheets = 0;
    for (const d of days.slice(0, 365)) {
      for (const r of d) {
        if (r.type !== 'sheet') continue;
        sheets++;
        const ans = car(r.answer);
        const decoys = r.options.filter((id) => id !== r.answer).map(car);
        // Told by units: every decoy quotes some shown stat in the other system (hp against PS, lb-ft against Nm).
        if (decoys.every((c) => unitMismatches(r.stats, ans, c).length > 0)) told++;
        for (const c of decoys) {
          expect(sameBodyGroup(ans, c), `${c.id} for ${ans.id}`).toBe(true);
          expect(Math.abs(carClass(c) - carClass(ans))).toBeLessThanOrEqual(1);
        }
      }
    }
    console.log(`spec sheets told apart by units alone: ${told}/${sheets}`);
    expect(told / sheets).toBeLessThan(0.05);
  });
  it('open the day at medium: few two-car rounds the rules of thumb all call right', () => {
    let none = 0, hl = 0;
    for (const d of days) {
      for (const r of d) {
        if (r.type !== 'hl') continue;
        hl++;
        const t = winner(r.stat, car(r.a), car(r.b));
        if (votes(r.stat, car(r.a), car(r.b)).every((v) => v.for === null || v.for === t)) none++;
      }
    }
    console.log(`hl rounds with no rule of thumb pointing the wrong way: ${none}/${hl}`);
    expect(none / hl).toBeLessThanOrEqual(0.15);
  });
  it('keep comparisons fair with a note’s alternative figure too', () => {
    for (const d of days) {
      for (const r of d) {
        for (const [stat, a, b] of comparisons(r)) {
          const up = winner(stat, a, b) === 0;
          for (const x of figuresOf(stat, a)) {
            for (const y of figuresOf(stat, b)) {
              const hi = Math.max(x, y), lo = Math.min(x, y);
              expect((hi - lo) / hi, `${stat} ${a.id} ${b.id}`).toBeGreaterThanOrEqual(minRelFor(stat, a, b) - 1e-9);
              expect(hi - lo).toBeGreaterThanOrEqual(STATS[stat].minAbs - 1e-9);
              expect(STATS[stat].higherWins ? x > y : x < y, `${stat} ${a.id} ${b.id} flips`).toBe(up);
            }
          }
        }
      }
    }
  });
  it('deal one true and one false claim every day', () => {
    for (const d of days) {
      const truths = d.filter((r): r is Extract<Round, { type: 'claim' }> => r.type === 'claim').map((r) => claimTruth(cars, r));
      expect(truths.sort()).toEqual([false, true]);
    }
  });
  it('never start a guess where the untouched slider would already score', () => {
    for (const d of days) {
      for (const r of d) {
        if (r.type !== 'guess') continue;
        const s = car(r.car).stats[r.stat]!;
        expect(gradeGuess(cars, r, guessStart(guessScale(r.stat, s.unit))).score, JSON.stringify(r)).toBe(0);
      }
    }
  });
  it('spread the cars around: none on more than a quarter of the days in a year', () => {
    const seen = new Map<string, number>();
    for (const d of days.slice(0, 365)) for (const id of new Set(d.flatMap(roundCars))) seen.set(id, (seen.get(id) ?? 0) + 1);
    const top = [...seen].sort((x, y) => y[1] - x[1]);
    console.log(`cars per year: ${seen.size} used; most seen ${top.slice(0, 3).map(([id, n]) => `${id} ${n}`).join(', ')}`);
    expect(top[0][1] / 365).toBeLessThanOrEqual(0.25);
    expect(seen.size).toBeGreaterThan(cars.length * 0.9);
  });
  it('ramp difficulty from medium to hard', () => {
    expect(difficulty(0)).toBeGreaterThanOrEqual(0.5);
    for (let i = 1; i < DAILY_ROUNDS; i++) expect(difficulty(i)).toBeGreaterThan(difficulty(i - 1));
    expect(difficulty(DAILY_ROUNDS - 1)).toBeLessThanOrEqual(1);
  });
});

describe('grading', () => {
  const day = () => days[3];
  it('grades higher-or-lower and claims', () => {
    for (const r of days.slice(0, 50).flat()) {
      if (r.type === 'hl') {
        const w = winner(r.stat, car(r.a), car(r.b));
        expect(gradeHl(cars, r, w)).toEqual({ pick: w, correct: true, score: 1 });
        expect(gradeHl(cars, r, (1 - w) as 0 | 1)).toEqual({ pick: 1 - w, correct: false, score: 0 });
      }
      if (r.type === 'claim') {
        const t = claimTruth(cars, r);
        expect(gradeClaim(cars, r, t ? 1 : 0).score).toBe(1);
        expect(gradeClaim(cars, r, t ? 0 : 1).score).toBe(0);
      }
    }
  });
  it('grades a spec sheet by the option picked', () => {
    const r = day().find((x) => x.type === 'sheet') as Extract<Round, { type: 'sheet' }>;
    const k = r.options.indexOf(r.answer) as 0 | 1 | 2;
    expect(gradeSheet(r, k)).toEqual({ pick: k, correct: true, score: 1 });
    expect(gradeSheet(r, ((k + 1) % 3) as 0 | 1 | 2).score).toBe(0);
  });
  it('gives an order one point exact, half for one neighbour swap, else none', () => {
    expect(orderScore(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd'])).toBe(1);
    expect(orderScore(['a', 'b', 'c', 'd'], ['b', 'a', 'c', 'd'])).toBe(0.5);
    expect(orderScore(['a', 'b', 'c', 'd'], ['a', 'c', 'b', 'd'])).toBe(0.5);
    expect(orderScore(['a', 'b', 'c', 'd'], ['a', 'b', 'd', 'c'])).toBe(0.5);
    expect(orderScore(['a', 'b', 'c', 'd'], ['c', 'b', 'a', 'd'])).toBe(0);
    expect(orderScore(['a', 'b', 'c', 'd'], ['b', 'a', 'd', 'c'])).toBe(0);
    expect(orderScore(['a', 'b', 'c', 'd'], ['d', 'c', 'b', 'a'])).toBe(0);
    const r = day().find((x) => x.type === 'order') as Extract<Round, { type: 'order' }>;
    const t = trueOrder(cars, r);
    expect(gradeOrder(cars, r, t)).toEqual({ order: t, correct: true, score: 1 });
    expect(gradeOrder(cars, r, [t[1], t[0], t[2], t[3]]).score).toBe(0.5);
    expect(gradeOrder(cars, r, [t[0], t[0], t[2], t[3]]).score).toBe(0);
    expect(gradeOrder(cars, r, ['x', t[1], t[2], t[3]]).score).toBe(0);
  });
  it('gives a guess a point within 5% (0.2 s), half within 12% (0.5 s)', () => {
    const r = { type: 'guess' as const, car: 'ferrari-f40', stat: 'power' as const };
    const v = car(r.car).stats.power!.value; // 478 PS
    expect(gradeGuess(cars, r, v).score).toBe(1);
    expect(gradeGuess(cars, r, v * 1.05).score).toBe(1);
    expect(gradeGuess(cars, r, v * 0.95).score).toBe(1);
    expect(gradeGuess(cars, r, v * 1.06).score).toBe(0.5);
    expect(gradeGuess(cars, r, v * 0.88).score).toBe(0.5);
    expect(gradeGuess(cars, r, v * 1.13).score).toBe(0);
    expect(gradeGuess(cars, r, Number.NaN).score).toBe(0);
    const a = cars.find((c) => guessable(c, 'accel'))!;
    const ra = { type: 'guess' as const, car: a.id, stat: 'accel' as const };
    const av = a.stats.accel!.value;
    expect(gradeGuess(cars, ra, av + 0.2).score).toBe(1);
    expect(gradeGuess(cars, ra, av - 0.3).score).toBe(0.5);
    expect(gradeGuess(cars, ra, av + 0.5).score).toBe(0.5);
    expect(gradeGuess(cars, ra, av + 0.6).score).toBe(0);
    expect(gradeGuess(cars, ra, av).correct).toBe(true);
  });
  it('scores answers in halves', () => {
    expect(answerScore({ correct: true })).toBe(1);
    expect(answerScore({ correct: false })).toBe(0);
    expect(answerScore({ correct: false, score: 0.5 })).toBe(0.5);
  });
});
