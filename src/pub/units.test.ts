import { describe, expect, it } from 'vitest';
import { STAT_KEYS } from './types.ts';
import { convert, FACTORS, formatConverted, formatFigure, isKnownUnit, marginText, normalise, revealText, sameScale, STAT_UNITS } from './units.ts';
import cars from './cars.json';
import type { PubCar } from './types.ts';

describe('conversion factors', () => {
  it('uses the exact definitions', () => {
    expect(FACTORS.hp).toBe(0.745699872);
    expect(FACTORS.bhp).toBe(0.745699872);
    expect(FACTORS.PS).toBe(0.73549875);
    expect(FACTORS['lb-ft']).toBe(1.3558179483);
    expect(FACTORS.kgm).toBe(9.80665);
    expect(FACTORS.mph).toBe(1.609344);
    expect(FACTORS.lb).toBe(0.45359237);
    expect(FACTORS.L).toBe(1000);
    expect(FACTORS['cu in']).toBe(16.387064);
    for (const u of ['kW', 'Nm', 'km/h', 'kg', 'cc']) expect(FACTORS[u]).toBe(1);
  });
  it('normalises to the common unit', () => {
    expect(normalise({ value: 100, unit: 'PS' })).toBeCloseTo(73.549875, 9);
    expect(normalise({ value: 320, unit: 'hp' })).toBeCloseTo(238.624, 3);
    expect(normalise({ value: 100, unit: 'lb-ft' })).toBeCloseTo(135.58179483, 9);
    expect(normalise({ value: 60, unit: 'mph' })).toBeCloseTo(96.56064, 9);
    expect(normalise({ value: 2.0, unit: 'L' })).toBe(2000);
    expect(normalise({ value: 427, unit: 'cu in' })).toBeCloseTo(6997.276, 3);
    expect(() => normalise({ value: 1, unit: 'furlongs' })).toThrow();
  });
  it('round-trips between units', () => {
    expect(convert({ value: 1000, unit: 'kg' }, 'lb')).toBeCloseTo(2204.62262, 4);
    expect(convert({ value: 300, unit: 'PS' }, 'hp')).toBeCloseTo(295.896, 3);
    expect(convert(({ value: 31, unit: 'kgm' }), 'Nm')).toBeCloseTo(304.006, 3);
  });
  it('knows every unit in the data', () => {
    for (const car of cars as PubCar[]) {
      for (const k of STAT_KEYS) {
        const s = car.stats[k];
        if (s) { expect(isKnownUnit(k, s.unit), `${car.id} ${k} ${s.unit}`).toBe(true); expect(Number.isFinite(normalise(s))).toBe(true); }
      }
    }
    for (const k of STAT_KEYS) for (const u of STAT_UNITS[k]) expect(FACTORS[u]).toBeGreaterThan(0);
  });
});

describe('formatting', () => {
  it('writes figures as people read them', () => {
    expect(formatFigure('power', { value: 320, unit: 'hp' })).toBe('320\u00a0hp');
    expect(formatFigure('curbWeight', { value: 1234, unit: 'kg' })).toBe('1,234\u00a0kg');
    expect(formatFigure('curbWeight', { value: 5525, unit: 'lb' })).toBe('5,525\u00a0lb');
    expect(formatFigure('accel', { value: 4.5, unit: '0-100 km/h' })).toBe('4.5\u00a0s');
    expect(formatFigure('accel', { value: 1.98, unit: '0-60 mph' })).toBe('1.98\u00a0s');
    expect(formatFigure('topSpeed', { value: 116.8, unit: 'mph' })).toBe('116.8\u00a0mph');
    expect(formatFigure('displacement', { value: 5, unit: 'L' })).toBe('5.0\u00a0L');
    expect(formatFigure('displacement', { value: 4.6, unit: 'L' })).toBe('4.6\u00a0L');
    expect(formatFigure('displacement', { value: 427, unit: 'cu in' })).toBe('427\u00a0cu\u00a0in');
    expect(formatFigure('cylinders', { value: 8, unit: 'count' })).toBe('8\u00a0cylinders');
    expect(formatFigure('cylinders', { value: 0, unit: 'count' })).toBe('Electric');
    expect(formatFigure('produced', { value: 181036, unit: 'units' })).toBe('181,036\u00a0built');
  });
  it('never lets a line break split a number from its unit', () => {
    for (const t of [formatFigure('displacement', { value: 427, unit: 'cu in' }), formatConverted('power', { value: 320, unit: 'hp' }, 'kW'), marginText('displacement', { value: 4000, unit: 'cc' }, { value: 2016, unit: 'cc' })]) {
      expect(t).not.toContain(' ');
    }
  });
  it('rounds converted figures', () => {
    expect(formatConverted('power', { value: 320, unit: 'hp' }, 'kW')).toBe('239\u00a0kW');
    expect(formatConverted('displacement', { value: 1998, unit: 'cc' }, 'L')).toBe('2.0\u00a0L');
    expect(formatConverted('curbWeight', { value: 3450, unit: 'lb' }, 'kg')).toBe('1,565\u00a0kg');
  });
  it('adds the other side’s unit only when the units differ', () => {
    expect(revealText('power', { value: 320, unit: 'hp' }, { value: 250, unit: 'kW' })).toBe('320\u00a0hp · 239\u00a0kW');
    expect(revealText('power', { value: 250, unit: 'kW' }, { value: 320, unit: 'hp' })).toBe('250\u00a0kW · 335\u00a0hp');
    expect(revealText('power', { value: 320, unit: 'hp' }, { value: 300, unit: 'hp' })).toBe('320\u00a0hp');
    expect(revealText('power', { value: 320, unit: 'hp' }, { value: 300, unit: 'bhp' })).toBe('320\u00a0hp');
    expect(revealText('accel', { value: 4.5, unit: '0-60 mph' }, { value: 5.5, unit: '0-60 mph' })).toBe('4.5\u00a0s');
    expect(sameScale('hp', 'bhp')).toBe(true);
    expect(sameScale('hp', 'PS')).toBe(false);
  });
});

describe('marginText', () => {
  it('gives the gap in the winner’s unit', () => {
    expect(marginText('power', { value: 478, unit: 'hp' }, { value: 280, unit: 'hp' })).toBe('198\u00a0hp');
    expect(marginText('power', { value: 300, unit: 'kW' }, { value: 300, unit: 'hp' })).toBe('76\u00a0kW');
    expect(marginText('curbWeight', { value: 1000, unit: 'kg' }, { value: 2400, unit: 'lb' })).toBe('89\u00a0kg');
    expect(marginText('displacement', { value: 5.0, unit: 'L' }, { value: 1998, unit: 'cc' })).toBe('3.0\u00a0L');
  });
  it('keeps seconds, cylinders and production counts readable', () => {
    expect(marginText('accel', { value: 3.3, unit: '0-60 mph' }, { value: 4.2, unit: '0-60 mph' })).toBe('0.9\u00a0s');
    expect(marginText('accel', { value: 3.14, unit: '0-100 km/h' }, { value: 4.6, unit: '0-100 km/h' })).toBe('1.46\u00a0s');
    expect(marginText('cylinders', { value: 12, unit: 'count' }, { value: 8, unit: 'count' })).toBe('4\u00a0cylinders');
    expect(marginText('cylinders', { value: 5, unit: 'count' }, { value: 4, unit: 'count' })).toBe('1\u00a0cylinder');
    expect(marginText('produced', { value: 20000, unit: 'units' }, { value: 8975, unit: 'units' })).toBe('11,025\u00a0cars');
  });
});
