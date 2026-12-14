import { describe, expect, it } from 'vitest';
import { buildPool, DAILY_ROUNDS, dailySet, hashSeed, MAX_PER_STAT, mulberry32 } from './pairs.ts';
import { answerEndless, challenger, rightAnswer, startEndless, withoutPrev } from './endless.ts';
import { familyKey, gap, isFair } from './questions.ts';
import { STAT_KEYS, type EndlessRun, type Pairing, type PubCar } from './types.ts';
import data from './cars.json';

const cars = data as PubCar[];
const pool = buildPool(cars);
const byId = (id: string) => pool.byId.get(id)!;
const rel = (r: Pairing) => gap(r.stat, byId(r.a), byId(r.b)).rel;
const DAYS = 1000;
const days = Array.from({ length: DAYS }, (_, i) => dailySet(cars, i + 1));

describe('seeded randomness', () => {
  it('is repeatable', () => {
    const a = mulberry32(7), b = mulberry32(7);
    for (let i = 0; i < 10; i++) expect(a()).toBe(b());
    expect(hashSeed('x')).toBe(hashSeed('x'));
    expect(hashSeed('x')).not.toBe(hashSeed('y'));
  });
});

describe('fair pairs', () => {
  it('exist for every stat', () => {
    for (const k of STAT_KEYS) expect(pool.pairs[k].length, k).toBeGreaterThan(300);
  });
});

describe(`daily sets, days 1..${DAYS}`, () => {
  it('generate without failure', () => {
    expect(days).toHaveLength(DAYS);
    for (const d of days) expect(d).toHaveLength(DAILY_ROUNDS);
  });
  it('are the same for the same day', () => {
    expect(dailySet(cars, 1)).toEqual(days[0]);
    expect(dailySet(cars, 500)).toEqual(days[499]);
    // A fresh copy of the data (no cached pool) gives the same deal.
    expect(dailySet(structuredClone(cars), 42)).toEqual(days[41]);
    expect(days[0]).not.toEqual(days[1]);
  });
  it('only ask fair questions', () => {
    for (const d of days) for (const r of d) expect(isFair(r.stat, byId(r.a), byId(r.b)), JSON.stringify(r)).toBe(true);
  });
  it('never show a car twice in one day, or two of one model and generation in a round', () => {
    for (const d of days) {
      const ids = d.flatMap((r) => [r.a, r.b]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const r of d) expect(familyKey(byId(r.a))).not.toBe(familyKey(byId(r.b)));
    }
  });
  it('ask each stat at most twice, and every stat at least once', () => {
    for (const d of days) {
      for (const k of STAT_KEYS) {
        const count = d.filter((r) => r.stat === k).length;
        expect(count).toBeGreaterThanOrEqual(1);
        expect(count).toBeLessThanOrEqual(MAX_PER_STAT);
      }
    }
  });
  it('never ask the same stat twice in a row', () => {
    for (const d of days) for (let i = 1; i < d.length; i++) expect(d[i].stat).not.toBe(d[i - 1].stat);
  });
  it('ramp from wide gaps to close calls', () => {
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const early = mean(days.flatMap((d) => d.slice(0, 3).map(rel)));
    const late = mean(days.flatMap((d) => d.slice(7).map(rel)));
    expect(early).toBeGreaterThan(late * 2);
    // Ease (the gap's rank within its stat) falls round by round on average.
    const ease = (r: Pairing) => pool.pairs[r.stat].find((p) => (p.a.id === r.a && p.b.id === r.b) || (p.a.id === r.b && p.b.id === r.a))!.ease;
    const byRound = Array.from({ length: DAILY_ROUNDS }, (_, i) => mean(days.slice(0, 200).map((d) => ease(d[i]))));
    for (let i = 1; i < DAILY_ROUNDS; i++) expect(byRound[i]).toBeLessThan(byRound[i - 1]);
  });
  it('put the right answer on both sides', () => {
    const left = days.flat().filter((r) => rightAnswer(cars, r) === 0).length;
    expect(left / (DAYS * DAILY_ROUNDS)).toBeGreaterThan(0.45);
    expect(left / (DAYS * DAILY_ROUNDS)).toBeLessThan(0.55);
  });
});

describe('keep arguing', () => {
  function play(seed: number, rounds: number) {
    let run = startEndless(cars, seed);
    const seen: EndlessRun[] = [run];
    for (let i = 0; i < rounds; i++) { run = answerEndless(cars, run, rightAnswer(cars, run.round)); seen.push(run); }
    return seen;
  }
  it('starts from the seed, repeatably', () => {
    expect(startEndless(cars, 99)).toEqual(startEndless(cars, 99));
    expect(play(5, 20)).toEqual(play(5, 20));
  });
  it('keeps the winner on, at the same side, with a new challenger and a fair question', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const runs = play(seed, 150);
      for (let i = 1; i < runs.length; i++) {
        const prev = runs[i - 1].round, now = runs[i].round;
        expect(isFair(now.stat, byId(now.a), byId(now.b)), JSON.stringify(now)).toBe(true);
        expect(runs[i].streak).toBe(i);
        const right = rightAnswer(cars, prev);
        const champ = right === 0 ? prev.a : prev.b, loser = right === 0 ? prev.b : prev.a;
        const newcomer = now.a === champ ? now.b : now.a;
        // The champion stays unless it has nobody fair left to face (then a fresh pair).
        if (now.a === champ || now.b === champ) {
          expect(right === 0 ? now.a : now.b).toBe(champ);
          expect(runs[i].champion).toBe(champ);
        } else expect(runs[i].champion).toBeUndefined();
        expect(newcomer).not.toBe(loser);
        expect(newcomer).not.toBe(champ);
      }
    }
  });
  it('changes the subject round to round when it can', () => {
    const runs = play(11, 200);
    const same = runs.slice(1).filter((r, i) => r.round.stat === runs[i].round.stat).length;
    expect(same / 200).toBeLessThan(0.1);
  });
  it('ends on the first wrong answer and stays ended', () => {
    const run = startEndless(cars, 3);
    const wrong = (1 - rightAnswer(cars, run.round)) as 0 | 1;
    const over = answerEndless(cars, run, wrong);
    expect(over.over).toBe(true);
    expect(over.streak).toBe(0);
    expect(over.last).toEqual({ pick: wrong, correct: false });
    expect(answerEndless(cars, over, 0)).toBe(over);
  });
  it('keeps the round just won (for its reveal) until the player moves on', () => {
    const run = startEndless(cars, 8);
    const won = answerEndless(cars, run, rightAnswer(cars, run.round));
    expect(won.prev).toEqual(run.round);
    expect(withoutPrev(won)).not.toHaveProperty('prev');
    expect({ ...withoutPrev(won), prev: won.prev }).toEqual(won);
    // Answering the next round replaces it; losing clears it.
    const again = answerEndless(cars, won, rightAnswer(cars, won.round));
    expect(again.prev).toEqual(won.round);
    const lost = answerEndless(cars, again, (1 - rightAnswer(cars, again.round)) as 0 | 1);
    expect(lost.over).toBe(true);
    expect(lost).not.toHaveProperty('prev');
  });
  it('finds a challenger even when everyone recent is banned', () => {
    const champion = 'bugatti-veyron';
    const recent = cars.map((c) => c.id).filter((id) => id !== champion);
    const r = challenger(cars, 1, 1, champion, 'ferrari-enzo', recent, 5);
    expect([r.a, r.b]).toContain(champion);
    expect([r.a, r.b]).not.toContain('ferrari-enzo');
    expect(isFair(r.stat, byId(r.a), byId(r.b))).toBe(true);
  });
});
