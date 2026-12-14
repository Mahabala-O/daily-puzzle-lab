import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { serialise, trimCars, type RawCar } from './trim.ts';
import { displayYears, GENERATION_NAMES, PLAYER_NOTES, WEIGHT_BASIS } from './curation.ts';
import shipped from './cars.json';

const root = resolve(import.meta.dirname, '../..');
const full = JSON.parse(readFileSync(resolve(root, 'data/car-specs/cars.json'), 'utf8')) as RawCar[];

describe('trimmed car data', () => {
  it('is in sync with data/car-specs/cars.json (run `node scripts/build_pub_data.ts`)', () => {
    expect(shipped).toEqual(trimCars(full));
    expect(readFileSync(resolve(root, 'src/pub/cars.json'), 'utf8')).toBe(serialise(trimCars(full)));
  });
  it('keeps only the fields the page needs, and never priceNew', () => {
    for (const car of trimCars(full)) {
      expect(Object.keys(car).sort()).toEqual(['generation', 'id', 'make', 'market', 'model', 'stats', 'variant', 'years']);
      expect(car.stats).not.toHaveProperty('priceNew');
      for (const s of Object.values(car.stats)) {
        for (const k of Object.keys(s)) expect(['value', 'unit', 'basis', 'note', 'url']).toContain(k);
        expect(s.url).toMatch(/^https:\/\/en\.wikipedia\.org\/w\/index\.php\?title=.+&oldid=\d+$/);
      }
    }
  });
  it('ships only short, player-facing notes, never the curators’ audit notes', () => {
    const cars = trimCars(full);
    const notes = cars.flatMap((c) => Object.values(c.stats).flatMap((s) => (s.note ? [s.note] : [])));
    expect(notes.length).toBe(Object.keys(PLAYER_NOTES).length);
    for (const note of notes) {
      expect(note.length, note).toBeLessThanOrEqual(90);
      expect(note, note).not.toMatch(/<|\{\{|table|infobox|line \d|prose|wikitext|\bref\b|cited|citation/i);
      expect(note, note).toMatch(/^[A-Z0-9].*\.$/);
    }
    // No audit note leaks through: every shipped note is the curated one for that figure.
    for (const c of cars) for (const [k, s] of Object.entries(c.stats)) expect(s.note, `${c.id}:${k}`).toBe(PLAYER_NOTES[`${c.id}:${k}`]);
  });
  it('keys every curated note, weight basis and generation to a real car and stat', () => {
    const byId = new Map(full.map((c) => [c.id, c]));
    for (const key of Object.keys(PLAYER_NOTES)) {
      const [id, stat] = key.split(':');
      expect(byId.get(id)?.stats[stat], key).toBeTruthy();
    }
    for (const id of Object.keys(WEIGHT_BASIS)) expect(byId.get(id)?.stats.curbWeight, id).toBeTruthy();
    for (const id of Object.keys(GENERATION_NAMES)) expect(byId.has(id), id).toBe(true);
  });
  it('marks weights whose own notes say the basis is unstated or a test weight', () => {
    for (const c of full) {
      const note = c.stats.curbWeight?.note ?? '';
      if (/basis[^.]*not stated|not say kerb|kerb vs\.? dry|kerb or dry|^magazine|test weight|cited to a motor trend test|first.drive|measured weight/i.test(note)) {
        expect(WEIGHT_BASIS[c.id], `${c.id}: ${note}`).toBeDefined();
      }
    }
    const shipped = trimCars(full);
    for (const c of shipped) if (c.stats.curbWeight?.basis) expect(['dry', 'unknown', 'measured']).toContain(c.stats.curbWeight.basis);
  });
  it('gives each card plain years, generation and market', () => {
    for (const c of trimCars(full)) {
      expect(c.years, c.id).toMatch(/^(\d{4}(–(\d{4}|present))?|\d{4}s)$/);
      for (const t of [c.generation, c.market]) {
        if (t === null) continue;
        expect(t, c.id).not.toMatch(/[()";]/);
        expect(t.length, c.id).toBeLessThanOrEqual(32);
        expect(t[0], c.id).toBe(t[0].toUpperCase());
      }
      // A generation that only repeats the years is dropped.
      if (c.generation) expect(c.generation, c.id).not.toContain(c.years);
    }
  });
  it('cleans source year strings into a range', () => {
    expect(displayYears('2009–2012 (V10 Coupé section); 525 PS listed 2009–2015')).toBe('2009–2012');
    expect(displayYears('Jun 2018 – Jan 2024 (discontinued-table column)')).toBe('2018–2024');
    expect(displayYears('October 1991 – 1992 (Evoluzione); Evoluzione II from 1993')).toBe('1991–1992');
    expect(displayYears('1971–73')).toBe('1971–1973');
    expect(displayYears('2019–')).toBe('2019–present');
    expect(displayYears('February 2020–present')).toBe('2020–present');
    expect(displayYears('March – August 1998')).toBe('1998');
    expect(displayYears('1964 model year')).toBe('1964');
    expect(displayYears('1960s')).toBe('1960s');
  });
  it('has unique ids', () => {
    expect(new Set(full.map((c) => c.id)).size).toBe(full.length);
  });
});
