import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import bank from './cars.json';
import modelNames from './vehicles.json';
import { availablePoints, dailyCars, exactMake, exactVehicle, expireRound, freshRound, guessMake, guessVehicle, legacyCars, remainingMs, selectCars, shareText, startRound, suggestMakes, suggestVehicleMatches, suggestVehicles, vehicleCatalogue, vehicleKey, vehicleLabel, VARIETY_START_DAY, type Car, type Round, type Vehicle } from './game.ts';
import clueProfiles from './clues.json';
import { CATEGORIES, clueFor, cropRect, useClueProfiles } from './clues.ts';
import { PHOTO_WIDTHS, photoSrcset, photoVariant } from './photos.ts';
import { dayNumber, firstVisit, loadProgress, loadStats, recordFinish, saveProgress } from './store.ts';

const cars = bank as Car[];
// main.ts loads clues.json lazily and hands it over the same way.
useClueProfiles(clueProfiles);
const makes = [...new Set(cars.map(c => c.make))];
const catalogue = vehicleCatalogue(cars);
const expandedCatalogue = vehicleCatalogue<Vehicle>([...cars, ...modelNames]);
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

describe('model identification', () => {
  it('recognizes researched U.S. models without putting unphotographed cars in sets', () => {
    expect(expandedCatalogue.length).toBeGreaterThan(700);
    expect(vehicleLabel(exactVehicle('Ford F-150', expandedCatalogue)!)).toBe('Ford F-150');
    expect(vehicleLabel(exactVehicle('AMC Gremlin', expandedCatalogue)!)).toBe('AMC Gremlin');
    expect(vehicleLabel(exactVehicle('Mercury Cougar', expandedCatalogue)!)).toBe('Mercury Cougar');
    expect(vehicleLabel(exactVehicle('Chevrolet Silverado', expandedCatalogue)!)).toBe('Chevrolet Silverado');
    expect(vehicleLabel(exactVehicle('Chevrolet Silverado HD', expandedCatalogue)!)).toBe('Chevrolet Silverado');
    expect(vehicleLabel(exactVehicle('GMC Yukon XL', expandedCatalogue)!)).toBe('GMC Yukon');
    expect(exactVehicle('Packard', expandedCatalogue)).toBeUndefined();
    expect(vehicleLabel(exactVehicle('Testarossa', expandedCatalogue)!)).toBe('Ferrari Testarossa');
    expect(expandedCatalogue.some(c => c.make === 'J.K. Motors')).toBe(false);
    expect(expandedCatalogue.some(c => c.make === 'McLaren Automotive')).toBe(false);
    for (const model of ['Range Rover Velar', 'Range Rover Sport', 'Range Rover Evoque', 'Discovery Sport']) {
      expect(exactVehicle(`Land Rover ${model}`, expandedCatalogue)?.model).toBe(model);
    }
    for (const car of expandedCatalogue) expect(exactVehicle(vehicleLabel(car), expandedCatalogue)?.id).toBe(car.id);
    const round = freshRound(); startRound(round, 0);
    expect(guessVehicle(round, exactVehicle('Ford F-150', expandedCatalogue)!, cars[0], 1)).toBe('wrong');
    expect(round.guesses).toEqual(['Ford F-150']);
    expect(selectCars(cars, 42).every(c => existsSync(resolve('public', c.image.slice(1))))).toBe(true);
    expect(selectCars(cars, 42).every(c => cars.some(photo => photo.id === c.id))).toBe(true);
  });
  it('can select every canonical make and model in the expanded catalogue', () => {
    for (const car of catalogue) {
      expect(exactVehicle(vehicleLabel(car), catalogue)?.id).toBe(car.id);
      expect(suggestVehicles(vehicleLabel(car), catalogue)[0]?.id).toBe(car.id);
    }
  });
  it('accepts a unique model, a full name, aliases and punctuation', () => {
    expect(vehicleLabel(exactVehicle('911', catalogue)!)).toBe('Porsche 911');
    expect(vehicleLabel(exactVehicle('VW Golf', catalogue)!)).toBe('Volkswagen Golf');
    expect(vehicleLabel(exactVehicle('Mazda MX5', catalogue)!)).toBe('Mazda MX-5');
    expect(vehicleLabel(exactVehicle('RX-7 Mazda', catalogue)!)).toBe('Mazda RX-7');
    expect(exactVehicle('Porsche', catalogue)).toBeUndefined();
    expect(exactVehicle('VW', catalogue)).toBeUndefined();
    expect(exactVehicle('', catalogue)).toBeUndefined();
    expect(vehicleLabel(suggestVehicles('Volkswagon Golf', catalogue)[0])).toBe('Volkswagen Golf');
    expect(vehicleLabel(suggestVehicles('Testarosa', catalogue)[0])).toBe('Ferrari Testarossa');
    expect(vehicleLabel(suggestVehicles('911 Carrera', catalogue)[0])).toBe('Porsche 911');
    expect(vehicleLabel(suggestVehicles('Toyota Supra Mk4', catalogue)[0])).toBe('Toyota Supra');
  });
  it('ranks make and model prefixes before aliases, and names the alias it matched', () => {
    const labels = (q: string) => suggestVehicleMatches(q, expandedCatalogue).map(m => vehicleLabel(m.car));
    // "Mor" starts the Morris and Morgan makes; Kia's Picanto is only "Morning" elsewhere.
    const mor = labels('Mor');
    expect(mor[0]).toMatch(/^Mor(gan|ris) /);
    const kia = mor.indexOf('Kia Picanto');
    if (kia >= 0) expect(mor.slice(0, kia).every(label => label.startsWith('Mor'))).toBe(true);
    const morn = suggestVehicleMatches('Morni', expandedCatalogue);
    expect(vehicleLabel(morn[0].car)).toBe('Kia Picanto');
    expect(morn[0].alias).toBe('Morning');
    expect(suggestVehicleMatches('Morning', expandedCatalogue)[0]).toMatchObject({ alias: 'Morning' });
    // Make typed in full, model begun, comes first.
    expect(labels('Ford Fie')[0]).toBe('Ford Fiesta');
    expect(suggestVehicleMatches('Ford Fie', expandedCatalogue)[0].alias).toBeUndefined();
  });
  it('orders the tiers: make+model prefix, model prefix, make prefix, alias, fuzzy', () => {
    const v = (id: string, make: string, model: string, aliases: string[] = []): Vehicle => ({ id, make, model, aliases });
    const pool = [
      v('alias', 'Zeta', 'Quiet', ['Abacus']),
      v('make', 'Abacor', 'One'),
      v('model', 'Other', 'Abacon'),
      v('full', 'Aba', 'Cab'),
      v('typo', 'Nine', 'Abxac'),
    ];
    expect(suggestVehicleMatches('Abac', pool).map(m => m.car.id)).toEqual(['full', 'model', 'make', 'alias', 'typo']);
    expect(suggestVehicleMatches('Abac', pool)[3].alias).toBe('Abacus');
  });
  it('keeps different photographs out of the answer list and disambiguates shared names', () => {
    const one = { ...cars[0], model: 'Shared', aliases: ['First'] };
    const same = { ...one, id: 'extra-part', aliases: ['Second'] };
    const two = { ...cars[1], make: 'Other maker', model: 'Shared', aliases: [] };
    const choices = vehicleCatalogue([one, same, two]);
    expect(choices).toHaveLength(2);
    expect(exactVehicle('Shared', choices)).toBeUndefined();
    expect(exactVehicle(`${one.make} Shared`, choices)?.make).toBe(one.make);
    expect(exactVehicle('Second', choices)?.make).toBe(one.make);
    const canonical = { ...two, model: 'Second' };
    const aliased = vehicleCatalogue([one, same, canonical]);
    expect(exactVehicle('Second', aliased)?.make).toBe(canonical.make);
    expect(exactVehicle(`${canonical.make} Second`, aliased)?.make).toBe(canonical.make);
  });
  it('requires the correct model, even when the maker is right', () => {
    const porsche = cars.find(c => c.make === 'Porsche' && c.model === '911')!;
    const cayman = cars.find(c => c.make === 'Porsche' && c.model === 'Cayman')!;
    const round = freshRound(); startRound(round, 0);
    expect(guessVehicle(round, cayman, porsche, 1)).toBe('wrong');
    expect(round.guesses).toEqual(['Porsche Cayman']);
    expect(guessVehicle(round, porsche, porsche, 2)).toBe('correct');
    expect(round.score).toBe(70);
    const variant = { ...porsche, id: '911-tail' };
    const another = freshRound(); startRound(another, 0);
    expect(guessVehicle(another, porsche, variant, 1)).toBe('correct');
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
  it('gives relaxed practice rounds no practical time limit, in the same saved format', () => {
    const memory = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) });
    const p = loadProgress('relaxed-7', ['a', 'b', 'c', 'd', 'e']);
    startRound(p.rounds[0], 1_000, true);
    const dayLater = 1_000 + 86_400_000;
    expect(expireRound(p.rounds[0], dayLater)).toBe(false);
    expect(guessMake(p.rounds[0], 'Toyota', 'Toyota', dayLater)).toBe('correct');
    saveProgress('relaxed-7', p);
    expect(memory.has('in-detail:v1:relaxed-7')).toBe(true);
    expect(loadProgress('relaxed-7', ['a', 'b', 'c', 'd', 'e']).rounds[0]).toEqual(p.rounds[0]);
    expect(shareText(1, p.rounds, 'https://x.test/', true, true)).toContain('Relaxed practice');
    expect(shareText(1, p.rounds, 'https://x.test/')).toContain('Thirty seconds each.');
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
  it('ships an expanded model library with varied, attributed part photographs', () => {
    expect(cars.length).toBeGreaterThanOrEqual(380);
    expect(new Set(cars.map(c => c.id)).size).toBe(cars.length);
    expect(catalogue.length).toBeGreaterThanOrEqual(300);
    for (const car of cars) {
      expect(existsSync(resolve('public', car.image.slice(1)))).toBe(true);
      expect(car.author.length).toBeGreaterThan(0);
      expect(car.sourceUrl).toMatch(/^https:\/\/commons.wikimedia.org\//);
      expect(car.licenseUrl).toMatch(/^https:\//);
      expect(car.license).toMatch(/CC|Public domain|^Attribution$/i);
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
      expect(new Set(set.map(vehicleKey)).size).toBe(5);
      expect(new Set(set.map(c => clueFor(c).category)).size).toBe(5);
      expect(set.filter(c => clueFor(c).difficulty === 'easy')).toHaveLength(2);
      expect(set.filter(c => clueFor(c).difficulty === 'medium')).toHaveLength(2);
      expect(set.filter(c => clueFor(c).difficulty === 'hard')).toHaveLength(1);
      expect(new Set(set.map(c => clueFor(c).segment)).size).toBe(3);
      expect(new Set(set.map(c => clueFor(c).era)).size).toBe(2);
      expect(set).toEqual(selectCars(cars, day));
    }
    expect(dayNumber(new Date(2026, 11, 4, 0, 0))).toBe(1);
    expect(dayNumber(new Date(2026, 11, 5, 0, 0))).toBe(2);
  });
  it('keeps the already-playable daily unchanged and cuts over on 5 December', () => {
    expect(dailyCars(cars, 1).map(c => c.id)).toEqual(['car-008', 'car-081', 'car-021', 'car-075', 'car-099']);
    expect(dailyCars(cars, 1)).toEqual(legacyCars(cars.filter(c => /^car-\d{3}$/.test(c.id) && Number(c.id.slice(4)) <= 100), 1));
    expect(VARIETY_START_DAY).toBe(dayNumber(new Date(2026, 11, 5)));
    expect(dailyCars(cars, 2).map(c => c.id)).toEqual(['car-063', 'car-022-seat', 'car-075', 'car-177', 'car-021']);
    expect(dailyCars(cars, 2)).toEqual(selectCars(cars.filter(c => /^car-\d{3}(?:-|$)/.test(c.id)), 2));
    expect(dailyCars(cars, 3)).toEqual(selectCars(cars, 3));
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
    const seen = new Set<string>(), details = new Set<string>();
    for (let seed = 1; seed <= 3000; seed++) selectCars(cars, seed).forEach(c => { seen.add(vehicleKey(c)); details.add(c.id); });
    expect(seen.size).toBe(catalogue.length);
    expect(details.size).toBe(cars.length);
    for (const car of cars) {
      expect(CATEGORIES).toContain(clueFor(car).category);
      expect(['everyday', 'performance', 'special']).toContain(clueFor(car).segment);
      expect(['classic', 'modern']).toContain(clueFor(car).era);
    }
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
  it('keeps the Morris Minor wider crop left of the "Minor 1000" script on the bonnet', () => {
    const minor = cars.find(c => c.id === 'car-177')!;
    const [x, , w] = cropRect(minor, true);
    expect((x + w) * minor.width).toBeLessThan(615); // The script starts at about x = 630px.
  });
  it('credits photographers by name, without file names or upload boilerplate', () => {
    for (const car of cars) {
      expect(car.author, car.id).not.toMatch(/\.(jpe?g|png|webp|gif|tiff?|svg)\b/i);
      expect(car.author, car.id).not.toMatch(/derivative work|original uploader|\(talk\)|\n/i);
      expect(car.author.trim(), car.id).not.toBe('');
    }
  });
  it('resumes a v1 practice set with its saved cars, attempts and deadline, under the model rules', () => {
    const memory = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) });
    const oldIds = legacyCars(cars, 10_000_123).map(c => c.id);
    const saved = loadProgress('practice-123', oldIds);
    delete saved.answerMode; // A real v1 save predates the answer-mode field.
    startRound(saved.rounds[0], 1_000); saved.rounds[0].guesses = ['Ford'];
    saveProgress('practice-123', saved);
    const resumed = loadProgress('practice-123', selectCars(cars, 10_000_123).map(c => c.id), cars.map(c => c.id));
    expect(resumed).toEqual({ ...saved, answerMode: 'model' });
    saveProgress('practice-123', { ...saved, answerMode: 'make' });
    expect(loadProgress('practice-123', oldIds).answerMode).toBe('model');
    const fresh = loadProgress('practice-new', selectCars(cars, 999).map(c => c.id), cars.map(c => c.id));
    expect(fresh.answerMode).toBe('model');
  });
});

describe('responsive photos', () => {
  it('has every smaller copy that srcset lists, with the photo’s own shape', () => {
    for (const car of cars) {
      const set = photoSrcset(car).split(', ');
      expect(set.at(-1)).toBe(`${car.image} ${car.width}w`);
      for (const w of PHOTO_WIDTHS.filter(w => w < car.width)) {
        expect(set).toContain(`${photoVariant(car.image, w)} ${w}w`);
        expect(existsSync(resolve('public', photoVariant(car.image, w).slice(1)))).toBe(true);
      }
    }
  });

  it('never lists a copy wider than the original', () => {
    expect(photoSrcset({ image: '/cars/x.webp', width: 600 })).toBe('/cars/x-320w.webp 320w, /cars/x.webp 600w');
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
  it('opens How to play on the first visit only, under the in-detail:v1: prefix', () => {
    const memory = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) });
    expect(firstVisit()).toBe(true);
    expect(memory.get('in-detail:v1:help-seen')).toBe('true');
    expect(firstVisit()).toBe(false);
  });
  it('keeps How to play shut for a returning player whose saves predate the flag', () => {
    const memory = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v) });
    recordFinish(3, done());
    expect(firstVisit()).toBe(false);
    expect(memory.get('in-detail:v1:help-seen')).toBe('true');
  });
});
