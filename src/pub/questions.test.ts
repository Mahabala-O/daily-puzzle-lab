import { describe, expect, it } from 'vitest';
import { answerable, comparable, EXCLUDE, familyKey, gap, grossEra, hasStat, isFair, minRelFor, questionText, STATS, winner } from './questions.ts';
import { fairPairs } from './pairs.ts';
import { STAT_KEYS, type PubCar, type StatKey, type StatValue } from './types.ts';
import data from './cars.json';

const cars = data as PubCar[];
let n = 0;
function car(stats: Partial<Record<StatKey, Omit<StatValue, 'url'>>>, extra: Partial<PubCar> = {}): PubCar {
  n++;
  const full: PubCar['stats'] = {};
  for (const [k, v] of Object.entries(stats)) full[k as StatKey] = { ...v, url: 'https://en.wikipedia.org/w/index.php?title=X&oldid=1' };
  return { id: `c${n}`, make: `Make${n}`, model: `Model${n}`, variant: 'v', generation: null, years: '2010–2015', market: null, stats: { cylinders: { value: 4, unit: 'count', url: '' }, ...full }, ...extra };
}

describe('direction', () => {
  const cases: [StatKey, Omit<StatValue, 'url'>, Omit<StatValue, 'url'>, 0 | 1][] = [
    ['power', { value: 300, unit: 'hp' }, { value: 200, unit: 'hp' }, 0],
    ['torque', { value: 300, unit: 'Nm' }, { value: 300, unit: 'lb-ft' }, 1],
    ['accel', { value: 4.0, unit: '0-60 mph' }, { value: 5.0, unit: '0-60 mph' }, 0],
    ['topSpeed', { value: 250, unit: 'km/h' }, { value: 200, unit: 'mph' }, 1],
    ['curbWeight', { value: 1500, unit: 'kg' }, { value: 3000, unit: 'lb' }, 1],
    ['displacement', { value: 5.0, unit: 'L' }, { value: 1998, unit: 'cc' }, 0],
    ['cylinders', { value: 8, unit: 'count' }, { value: 12, unit: 'count' }, 1],
    ['produced', { value: 500, unit: 'units' }, { value: 5000, unit: 'units' }, 1],
  ];
  for (const [stat, x, y, w] of cases) {
    it(`${stat}: ${STATS[stat].higherWins ? 'higher' : 'lower'} wins`, () => {
      const a = car({ [stat]: x }), b = car({ [stat]: y });
      expect(isFair(stat, a, b)).toBe(true);
      expect(winner(stat, a, b)).toBe(w);
      expect(winner(stat, b, a)).toBe(1 - w);
    });
  }
  it('lower wins only for acceleration and weight', () => {
    expect(STAT_KEYS.filter((k) => !STATS[k].higherWins)).toEqual(['accel', 'curbWeight']);
  });
});

describe('eligibility', () => {
  it('never mixes 0–60 mph with 0–100 km/h', () => {
    const a = car({ accel: { value: 3.0, unit: '0-60 mph' } }), b = car({ accel: { value: 6.0, unit: '0-100 km/h' } });
    expect(comparable('accel', a, b)).toBe(false);
    expect(isFair('accel', a, b)).toBe(false);
    for (const x of cars) for (const y of cars) {
      if (isFair('accel', x, y)) expect(x.stats.accel!.unit).toBe(y.stats.accel!.unit);
    }
  });
  it('words acceleration with its own unit', () => {
    expect(questionText('accel', { value: 4, unit: '0-60 mph', url: '' })).toBe('Which is quicker 0–60 mph?');
    expect(questionText('accel', { value: 4, unit: '0-100 km/h', url: '' })).toBe('Which is quicker 0–100 km/h?');
    for (const k of STAT_KEYS) expect(questionText(k)).toMatch(/^Which .+\?$/);
  });
  it('never mixes dry weight with curb weight', () => {
    const a = car({ curbWeight: { value: 1000, unit: 'kg', basis: 'dry' } }), b = car({ curbWeight: { value: 2000, unit: 'kg' } });
    const c = car({ curbWeight: { value: 1500, unit: 'kg', basis: 'dry' } });
    expect(comparable('curbWeight', a, b)).toBe(false);
    expect(isFair('curbWeight', a, c)).toBe(true);
    expect(questionText('curbWeight', a.stats.curbWeight)).toBe('Which is lighter (dry weight)?');
    for (const x of cars) for (const y of cars) {
      if (isFair('curbWeight', x, y)) expect(x.stats.curbWeight!.basis ?? '').toBe(y.stats.curbWeight!.basis ?? '');
    }
  });
  it('keeps electric cars out of engine size and cylinders', () => {
    const ev = car({ cylinders: { value: 0, unit: 'count' }, power: { value: 500, unit: 'kW' } });
    const v8 = car({ cylinders: { value: 8, unit: 'count' }, displacement: { value: 5.0, unit: 'L' } });
    expect(hasStat('cylinders', ev)).toBe(false);
    expect(hasStat('displacement', ev)).toBe(false);
    expect(isFair('cylinders', ev, v8)).toBe(false);
    const evs = cars.filter((c) => c.stats.cylinders?.value === 0);
    expect(evs.length).toBeGreaterThan(0);
    for (const e of evs) for (const y of cars) {
      expect(isFair('cylinders', e, y)).toBe(false);
      expect(isFair('displacement', e, y)).toBe(false);
    }
  });
  it('keeps rotaries (no cylinder count) out of engine size', () => {
    const rotary = car({ displacement: { value: 1308, unit: 'cc' } });
    delete rotary.stats.cylinders;
    expect(hasStat('displacement', rotary)).toBe(false);
  });
  it('needs different cylinder counts', () => {
    expect(isFair('cylinders', car({ cylinders: { value: 6, unit: 'count' } }), car({ cylinders: { value: 6, unit: 'count' } }))).toBe(false);
  });
  it('never pairs a car with itself or its own model and generation', () => {
    const a = car({ power: { value: 100, unit: 'hp' } }, { make: 'VW', model: 'Golf', generation: 'Mk7' });
    const b = car({ power: { value: 300, unit: 'hp' } }, { make: 'VW', model: 'Golf', generation: 'Mk7' });
    const c = car({ power: { value: 300, unit: 'hp' } }, { make: 'VW', model: 'Golf', generation: 'Mk8' });
    expect(isFair('power', a, a)).toBe(false);
    expect(isFair('power', a, b)).toBe(false);
    expect(isFair('power', a, c)).toBe(true);
    expect(familyKey(a)).toBe(familyKey(b));
  });
  it('treats the Shelby GT500 and Mustang GT as one S550 family', () => {
    const byId = new Map(cars.map((c) => [c.id, c]));
    const gt = byId.get('ford-mustang-gt-s550')!, gt500 = byId.get('ford-mustang-gt500-2020')!;
    expect(familyKey(gt)).toBe(familyKey(gt500));
    for (const stat of STAT_KEYS) expect(comparable(stat, gt, gt500)).toBe(false);
  });
  it('never asks weights whose basis is unknown or a magazine test weight', () => {
    const known = car({ curbWeight: { value: 1500, unit: 'kg' } });
    for (const basis of ['unknown', 'measured']) {
      const odd = car({ curbWeight: { value: 1000, unit: 'kg', basis } });
      expect(hasStat('curbWeight', odd)).toBe(false);
      expect(isFair('curbWeight', odd, known)).toBe(false);
      expect(isFair('curbWeight', odd, car({ curbWeight: { value: 2000, unit: 'kg', basis } }))).toBe(false);
    }
    const byId = new Map(cars.map((c) => [c.id, c]));
    // The Cobra's weight doesn't say kerb or dry; the LaFerrari's is a Motor Trend test weight.
    for (const id of ['ac-cobra-427', 'ferrari-laferrari', 'ferrari-enzo', 'lambo-aventador-lp700', 'chevy-corvette-c8', 'maserati-mc20', 'bmw-m3-e46', 'ferrari-458', 'mclaren-720s']) {
      expect(hasStat('curbWeight', byId.get(id)!), id).toBe(false);
    }
    for (const p of fairPairs(cars, 'curbWeight')) {
      for (const c of [p.a, p.b]) expect(['curb', 'dry']).toContain(c.stats.curbWeight!.basis ?? 'curb');
    }
  });
  it('never asks figures the source itself contradicts', () => {
    expect([...EXCLUDE].sort()).toEqual(['delorean-dmc12:topSpeed', 'tesla-model-s-plaid:topSpeed']);
    for (const key of EXCLUDE) {
      const [id, stat] = key.split(':') as [string, StatKey];
      for (const p of fairPairs(cars, stat)) expect([p.a.id, p.b.id]).not.toContain(id);
    }
  });
  it('rejects figures in units it cannot convert', () => {
    const a = car({ power: { value: 300, unit: 'horses' } }), b = car({ power: { value: 100, unit: 'hp' } });
    expect(hasStat('power', a)).toBe(false);
    expect(isFair('power', a, b)).toBe(false);
  });
});

describe('answerable (saved rounds)', () => {
  it('accepts a round the rules have since tightened against, but not one the page cannot draw', () => {
    const byId = new Map(cars.map((c) => [c.id, c]));
    const la = byId.get('ferrari-laferrari')!, cobra = byId.get('ac-cobra-427')!;
    expect(isFair('curbWeight', la, cobra)).toBe(false);
    expect(answerable('curbWeight', la, cobra)).toBe(true);
    // Neither car has a cylinder count.
    expect(answerable('cylinders', byId.get('ariel-atom-3'), byId.get('buick-gnx'))).toBe(false);
    expect(answerable('power', la, undefined)).toBe(false);
    expect(answerable('power', la, la)).toBe(false);
    const a = car({ accel: { value: 4, unit: '0-60 mph' } }), b = car({ accel: { value: 4, unit: '0-100 km/h' } });
    expect(answerable('accel', a, b)).toBe(false);
  });
});

describe('fairness gaps', () => {
  const pairOf = (stat: StatKey, x: Omit<StatValue, 'url'>, y: Omit<StatValue, 'url'>) => isFair(stat, car({ [stat]: x }), car({ [stat]: y }));
  it('needs 6% for power, torque, top speed, weight and engine size', () => {
    expect(pairOf('power', { value: 100, unit: 'kW' }, { value: 106.5, unit: 'kW' })).toBe(true);
    expect(pairOf('power', { value: 100, unit: 'kW' }, { value: 106, unit: 'kW' })).toBe(false);
    // 300 PS vs 300 hp is a 1.4% gap once converted.
    expect(pairOf('power', { value: 300, unit: 'PS' }, { value: 300, unit: 'hp' })).toBe(false);
    expect(pairOf('topSpeed', { value: 250, unit: 'km/h' }, { value: 155, unit: 'mph' })).toBe(false);
    expect(pairOf('curbWeight', { value: 1500, unit: 'kg' }, { value: 3500, unit: 'lb' })).toBe(false);
    expect(pairOf('displacement', { value: 5.0, unit: 'L' }, { value: 302, unit: 'cu in' })).toBe(false);
  });
  it('needs 15% for production numbers', () => {
    expect(pairOf('produced', { value: 1000, unit: 'units' }, { value: 1150, unit: 'units' })).toBe(false);
    expect(pairOf('produced', { value: 1000, unit: 'units' }, { value: 1200, unit: 'units' })).toBe(true);
  });
  it('needs 0.5 s (a magazine rollout and then some) and 5% for acceleration', () => {
    expect(pairOf('accel', { value: 3.0, unit: '0-60 mph' }, { value: 3.4, unit: '0-60 mph' })).toBe(false);
    expect(pairOf('accel', { value: 3.0, unit: '0-60 mph' }, { value: 3.5, unit: '0-60 mph' })).toBe(true);
    expect(pairOf('accel', { value: 9.0, unit: '0-100 km/h' }, { value: 9.4, unit: '0-100 km/h' })).toBe(false);
    // Enzo (3.14 s, Motor Trend with rollout) vs Camaro ZL1 (3.5 s claim): too close to call.
    const byId = new Map(cars.map((c) => [c.id, c]));
    expect(isFair('accel', byId.get('ferrari-enzo')!, byId.get('chevy-camaro-zl1-gen6')!)).toBe(false);
  });
  it('asks pre-1972 (gross) power and torque only against the same era, with a wider gap', () => {
    const old = car({ power: { value: 400, unit: 'hp' } }, { years: '1969–1970' });
    const modern = car({ power: { value: 200, unit: 'hp' } });
    expect(isFair('power', old, modern)).toBe(false);
    expect(comparable('power', old, modern)).toBe(false);
    const older = car({ power: { value: 270, unit: 'hp' } }, { years: '1965–1967' });
    expect(minRelFor('power', old, older)).toBe(0.2);
    expect(isFair('power', old, older)).toBe(true);
    expect(isFair('power', old, car({ power: { value: 340, unit: 'hp' } }, { years: '1964' }))).toBe(false);
    expect(minRelFor('topSpeed', old, modern)).toBe(0.06);
    // DB5: 282 bhp gross (210 net) never beats the Escort Cosworth's 227 PS net.
    const byId = new Map(cars.map((c) => [c.id, c]));
    expect(isFair('power', byId.get('aston-db5')!, byId.get('ford-escort-rs-cosworth')!)).toBe(false);
    for (const stat of ['power', 'torque'] as const) {
      for (const p of fairPairs(cars, stat)) expect(grossEra(p.a), `${p.a.id} v ${p.b.id}`).toBe(grossEra(p.b));
    }
  });
  it('every fair pair in the data clears its minimum', () => {
    for (const stat of STAT_KEYS) {
      for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        if (!isFair(stat, a, b)) continue;
        const g = gap(stat, a, b);
        expect(g.rel).toBeGreaterThanOrEqual(minRelFor(stat, a, b) - 1e-9);
        expect(g.abs).toBeGreaterThanOrEqual(STATS[stat].minAbs - 1e-9);
      }
    }
  });
});
