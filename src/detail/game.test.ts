import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import bank from './cars.json';
import { availablePoints, exactMake, expireRound, freshRound, guessMake, remainingMs, selectCars, shareText, startRound, suggestMakes, type Car, type Round } from './game.ts';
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
      expect(set).toEqual(selectCars(cars, day));
    }
    expect(dayNumber(new Date(2026, 11, 4, 0, 0))).toBe(1);
    expect(dayNumber(new Date(2026, 11, 5, 0, 0))).toBe(2);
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
