import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import bank from './cars.json';
import { availablePoints, dailyCars, exactMake, expireRound, freshRound, guessMake, legacyCars, remainingMs, selectCars, shareText, startRound, suggestMakes, VARIETY_START_DAY, type Car, type Round } from './game.ts';
import { CATEGORIES, clueFor, cropRect } from './clues.ts';
import { dayNumber, loadProgress, loadStats, recordFinish, saveProgress } from './store.ts';

const cars = bank as Car[];
const makes = [...new Set(cars.map(c => c.make))];
afterEach(() => vi.unstubAllGlobals());

describe('make completion', () => {
  it('completes prefixes, aliases, missing accents and adjacent swapped letters', () => {
    expect(suggestMakes('Volkswagon', makes)[0]).toBe('Volkswagen');
    expect(suggestMakes('Bentely', makes)[0]).toBe('Bentley');
    expect(suggestMakes('Toy', makes)[0]).toBe('Toyota');
    expect(suggestMakes('Mercades', makes)[0]).toBe('Mercedes-Benz');
    expect(exactMake('VW', makes)).toBe('Volkswagen');
    expect(exactMake('Mercedes', makes)).toBe('Mercedes-Benz');
    expect(exactMake('citroen', makes)).toBe('Citroën');
    expect(exactMake('b.m.w.', makes)).toBe('BMW');
    expect(suggestMakes('xyzxyz', makes)).toEqual([]);
    expect(exactMake('Toy', makes)).toBeUndefined();
  });
});

describe('thirty-second rounds', () => {
  it('starts only once, and computes elapsed wall time independently of ticks', () => {
    const r = freshRound();
    expect(remainingMs(r, 100_000)).toBe(30_000);
    startRound(r, 1_000);
    startRound(r, 10_000);
    expect(r.deadline).toBe(31_000);
    expect(remainingMs(r, 26_000)).toBe(5_000);
    expect(guessMake(r, 'Toyota', 'Toyota', 31_000)).toBe('closed');
    expect(r.outcome).toBe('timeout');
    expect(r.score).toBe(0);
  });
  it('keeps guesses, wider crop and deadline through a saved reload', () => {
    const memory = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) });
    const ids = ['1', '2', '3', '4', '5'];
    const p = loadProgress('day-1', ids);
    startRound(p.rounds[0], 1_000);
    guessMake(p.rounds[0], 'Ford', 'Toyota', 2_000);
    p.rounds[0].wider = true;
    saveProgress('day-1', p);
    const reloaded = loadProgress('day-1', ids);
    expect(reloaded.rounds[0].guesses).toEqual(['Ford']);
    expect(reloaded.rounds[0].wider).toBe(true);
    expect(remainingMs(reloaded.rounds[0], 25_000)).toBe(6_000);
    expect(expireRound(reloaded.rounds[0], 50_000)).toBe(true);
  });
  it('scores actual wrong makes, rejects duplicates and closes after three guesses', () => {
    const r = freshRound(); startRound(r, 0);
    expect(guessMake(r, 'Ford', 'Toyota', 1)).toBe('wrong');
    expect(guessMake(r, 'Ford', 'Toyota', 2)).toBe('duplicate');
    expect(availablePoints(r)).toBe(70);
    r.wider = true;
    expect(guessMake(r, 'BMW', 'Toyota', 3)).toBe('wrong');
    expect(availablePoints(r)).toBe(20);
    expect(guessMake(r, 'Toyota', 'Toyota', 4)).toBe('correct');
    expect(r.score).toBe(20);
    expect(guessMake(r, 'Audi', 'Toyota', 5)).toBe('closed');
    const missed = freshRound(); startRound(missed, 0);
    for (const make of ['Ford', 'BMW', 'Audi']) guessMake(missed, make, 'Toyota', 1);
    expect(missed.outcome).toBe('missed');
    expect(missed.score).toBe(0);
  });
});

describe('bank and daily sets', () => {
  it('ships 100 distinct locally hosted, attributed photographs with valid square crops', () => {
    expect(cars).toHaveLength(100);
    expect(new Set(cars.map(c => c.id)).size).toBe(100);
    expect(new Set(cars.map(c => c.make + c.model)).size).toBe(100);
    for (const car of cars) {
      expect(existsSync(resolve('public', car.image.slice(1)))).toBe(true);
      expect(car.author.length).toBeGreaterThan(0);
      expect(car.sourceUrl).toMatch(/^https:\/\/commons.wikimedia.org\//);
      expect(car.licenseUrl).toMatch(/^https:\//);
      expect(car.license).toMatch(/CC|Public domain/i);
      const [x, y, w, h] = car.crop;
      expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeGreaterThanOrEqual(0);
      expect(w).toBeGreaterThan(0); expect(h).toBeGreaterThan(0);
      expect(x + w).toBeLessThanOrEqual(1.000001); expect(y + h).toBeLessThanOrEqual(1.000001);
      expect(Math.abs(w * car.width - h * car.height)).toBeLessThan(2);
    }
  });
  it('always chooses five distinct makes reproducibly, with no index failures', () => {
    for (let day = 1; day <= 400; day++) {
      const set = selectCars(cars, day);
      expect(set).toHaveLength(5);
      expect(new Set(set.map(c => c.make)).size).toBe(5);
      expect(new Set(set.map(c => clueFor(c).category)).size).toBe(5);
      expect(set.filter(c => clueFor(c).difficulty === 'easy')).toHaveLength(2);
      expect(set.filter(c => clueFor(c).difficulty === 'medium')).toHaveLength(2);
      expect(set.filter(c => clueFor(c).difficulty === 'hard')).toHaveLength(1);
      expect(set).toEqual(selectCars(cars, day));
    }
    expect(dayNumber(new Date(2026, 11, 4, 0, 0))).toBe(1);
    expect(dayNumber(new Date(2026, 11, 5, 0, 0))).toBe(2);
  });
  it('keeps the already-playable daily unchanged and cuts over on 5 December', () => {
    expect(dailyCars(cars, 1).map(c => c.id)).toEqual(['car-008', 'car-081', 'car-021', 'car-075', 'car-099']);
    expect(dailyCars(cars, 1)).toEqual(legacyCars(cars, 1));
    expect(VARIETY_START_DAY).toBe(dayNumber(new Date(2026, 11, 5)));
    expect(dailyCars(cars, 2)).toEqual(selectCars(cars, 2));
    expect(selectCars([...cars].reverse(), 2)).toEqual(selectCars(cars, 2));
  });
  it('relaxes difficulty before repeating a category in a limited bank', () => {
    const small = cars.filter(c => ['car-005', 'car-007', 'car-025', 'car-053', 'car-057'].includes(c.id));
    const set = selectCars(small, 12);
    expect(set).toHaveLength(5);
    expect(new Set(set.map(c => c.make)).size).toBe(5);
    expect(new Set(set.map(c => clueFor(c).category)).size).toBe(5);
    const onlyLights = selectCars(cars.filter(c => clueFor(c).category === 'lighting'), 12);
    expect(onlyLights).toHaveLength(5);
    expect(new Set(onlyLights.map(c => c.make)).size).toBe(5);
  });
  it('keeps every car eligible across seeds and authors a complete clue profile', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 2000; seed++) selectCars(cars, seed).forEach(c => seen.add(c.id));
    expect(seen.size).toBe(100);
    for (const car of cars) expect(CATEGORIES).toContain(clueFor(car).category);
  });
  it('keeps wider crops square, in bounds and inclusive of the original detail', () => {
    for (const car of cars) {
      const [x, y, w, h] = cropRect(car, true), [cx, cy, cw, ch] = car.crop;
      expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(1.00001); expect(y + h).toBeLessThanOrEqual(1.00001);
      expect(Math.abs(w * car.width - h * car.height)).toBeLessThan(2);
      expect(x).toBeLessThanOrEqual(cx + 0.001); expect(y).toBeLessThanOrEqual(cy + 0.001);
      expect(x + w).toBeGreaterThanOrEqual(cx + cw - 0.001); expect(y + h).toBeGreaterThanOrEqual(cy + ch - 0.001);
    }
    expect(cropRect(cars[98], true)[2]).toBeGreaterThan(cars[98].crop[2] * 2);
  });
  it('resumes a v1 practice set with its saved cars, attempts and deadline', () => {
    const memory = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) });
    const oldIds = legacyCars(cars, 10_000_123).map(c => c.id);
    const saved = loadProgress('practice-123', oldIds);
    startRound(saved.rounds[0], 1_000); saved.rounds[0].guesses = ['Ford'];
    saveProgress('practice-123', saved);
    const resumed = loadProgress('practice-123', selectCars(cars, 10_000_123).map(c => c.id), cars.map(c => c.id));
    expect(resumed).toEqual(saved);
  });
});

describe('statistics', () => {
  const done = (): Round[] => Array.from({ length: 5 }, (_, i) => ({ ...freshRound(), guesses: ['Toyota'], outcome: i < 3 ? 'correct' : 'timeout', score: i < 3 ? 100 : 0 }));
  it('counts finished dailies once, tracks streaks and distribution, and ignores incomplete games', () => {
    const memory = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) });
    recordFinish(1, [freshRound()]); expect(loadStats().played).toBe(0);
    recordFinish(1, done()); recordFinish(1, done());
    expect(loadStats()).toMatchObject({ played: 1, totalScore: 300, correct: 3, streak: 1, bestScore: 300 });
    recordFinish(2, done()); expect(loadStats().streak).toBe(2);
    recordFinish(4, done()); expect(loadStats()).toMatchObject({ played: 3, streak: 1, bestStreak: 2, distribution: [0, 0, 0, 3, 0, 0] });
    expect(shareText(4, done(), 'https://example.com')).not.toContain('Toyota');
  });
  it('works without storage and rejects malformed saved progress', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{bad JSON', setItem: () => { throw new Error('blocked'); } });
    expect(loadStats().played).toBe(0);
    expect(loadProgress('day-1', ['a', 'b', 'c', 'd', 'e']).rounds.every(r => r.deadline === null)).toBe(true);
    expect(saveProgress('day-1', loadProgress('day-1', []))).toBe(false);
    expect(() => recordFinish(1, done())).not.toThrow();
  });
});
