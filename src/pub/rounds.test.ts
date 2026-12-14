import { describe, expect, it } from 'vitest';
import { bodyOf, carClass, naivePicksA, naiveRight, sameBodyGroup, trick, votes } from './heuristics.ts';
import {
  claimPhrase, claimText, eraHint, fairOrder, fairSheet, fromSlider, guessable, guessBand, guessScale, guessScore, guessStart, leaks, pairKey, playable, PUB_NAMES, pubName,
  snap, toSlider, trickPool, unitMismatches,
} from './rounds.ts';
import { answerEndless, endlessTarget, MAX_WINS, rightAnswer, startEndless } from './endless.ts';
import { namesStat } from './names.ts';
import { ALT_FIGURES, hasStat, isFair } from './questions.ts';
import { STAT_KEYS, type ClaimRound, type EndlessRun, type PubCar, type SheetRound } from './types.ts';
import data from './cars.json';

const cars = data as PubCar[];
const byId = new Map(cars.map((c) => [c.id, c]));
const car = (id: string) => byId.get(id)!;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('rules of thumb', () => {
  it('call a class mismatch the way a casual player would', () => {
    const fiat = car('fiat-nuova-500'), evo = car('mercedes-190e-evo2');
    expect(naivePicksA('displacement', evo, fiat)).toBe(1);
    expect(trick('displacement', evo, fiat).obvious).toBe(true);
    expect(carClass(car('bugatti-chiron'))).toBeGreaterThan(carClass(car('vw-golf-gti-mk1')));
  });
  it('get a trick pair wrong: the old V12 against the modern turbo four', () => {
    // A Countach's 1970s V12 against a Golf R: the pub says Countach; the Golf R is quicker.
    const countach = car('lambo-countach-lp400'), golf = car('vw-golf-r-mk7');
    const vs = votes('torque', countach, golf);
    expect(vs.some((v) => v.for === 0)).toBe(true);
    expect(naiveRight('torque', countach, golf)).toBeLessThan(1);
  });
  it('know a pickup is heavier than a saloon, and a Rolls is posh rather than quick', () => {
    const tesla = car('tesla-model-3-performance'), raptor = car('ford-f150-raptor-gen2');
    expect(bodyOf(raptor)).toBe('truck');
    expect(trick('curbWeight', tesla, raptor).obvious).toBe(true);
    expect(naiveRight('curbWeight', tesla, raptor)).toBe(1);
    expect(carClass(car('rolls-phantom-vii'))).toBeLessThan(2);
    expect(bodyOf(car('rolls-phantom-vii'))).toBe('luxury');
    expect(sameBodyGroup(car('subaru-impreza-22b'), car('rolls-phantom-vii'))).toBe(false);
    expect(sameBodyGroup(car('lambo-urus'), car('rolls-phantom-vii'))).toBe(true);
  });
  it('call a pair obvious when every rule that votes is right, however many abstain', () => {
    // Close in years, so "newer" has no opinion; power and class both back the 918 on top speed.
    const sls = car('mercedes-sls-amg'), p918 = car('porsche-918');
    const t = trick('topSpeed', sls, p918);
    expect(votes('topSpeed', sls, p918).some((v) => v.for === null)).toBe(true);
    expect(t.naive).toBe(1);
    expect(t.misleads).toBe(false);
    expect(t.obvious).toBe(true);
  });
  it('leave only fair, non-obvious pairs in the trick pool, many of them traps', () => {
    const tp = trickPool(cars);
    for (const k of STAT_KEYS) {
      const live = tp.byStat[k];
      expect(live.length, k).toBeGreaterThan(200);
      for (const p of live) {
        expect(isFair(k, p.a, p.b)).toBe(true);
        expect(p.t.obvious).toBe(false);
        expect(leaks(p.a, k) || leaks(p.b, k), `${k} ${p.a.id} ${p.b.id}`).toBe(false);
      }
      // Ranked easiest to hardest, and the hard end is mostly traps.
      const top = live.slice(-Math.ceil(live.length / 10));
      expect(mean(top.map((p) => p.t.naive)), k).toBeLessThan(0.5);
      expect(tp.all.get(pairKey(k, live[0].b.id, live[0].a.id))).toBe(live[0]);
    }
  });
});

describe('claims', () => {
  it('word each stat a few ways, in the car’s own acceleration unit', () => {
    const sixty = cars.find((c) => c.stats.accel?.unit === '0-60 mph')!, hundred = cars.find((c) => c.stats.accel?.unit === '0-100 km/h')!;
    expect(claimPhrase({ stat: 'accel', wins: true }, sixty)).toBe('gets to 60 quicker');
    expect(claimPhrase({ stat: 'accel', wins: false }, hundred)).toBe('is slower to 100 km/h');
    expect(claimPhrase({ stat: 'power', wins: true }, sixty, 1)).toBe('makes more power');
    const phrasings = new Set([0, 1, 2].map((v) => claimPhrase({ stat: 'topSpeed', wins: true }, sixty, v)));
    expect(phrasings.size).toBe(3);
    const dry = cars.find((c) => c.stats.curbWeight?.basis === 'dry');
    if (dry) expect(claimPhrase({ stat: 'curbWeight', wins: true }, dry)).toBe('weighs less dry');
  });
  it('reads like the pub', () => {
    const r: ClaimRound = { type: 'claim', a: 'vw-golf-r-mk7', b: 'ferrari-testarossa', parts: [{ stat: 'accel', wins: true }], tpl: 0 };
    expect(claimText(cars, r)).toBe('A Volkswagen Golf R gets to 100 km/h quicker than a Ferrari Testarossa.');
    const two: ClaimRound = { type: 'claim', a: 'lambo-miura-sv', b: 'toyota-gr-yaris', parts: [{ stat: 'power', wins: true }, { stat: 'cylinders', wins: true }], tpl: 7 * 1 + 3 };
    expect(claimText(cars, two)).toBe('Bet you a pint a Lamborghini Miura SV makes more power and has more cylinders than a Toyota GR Yaris.');
  });
  it('doesn’t repeat the verb in a two-part claim', () => {
    const r: ClaimRound = { type: 'claim', a: 'bmw-m5-e39', b: 'chevy-corvette-c5-z06', parts: [{ stat: 'torque', wins: true }, { stat: 'displacement', wins: false }], tpl: 1 };
    expect(claimText(cars, r)).toBe('Trust me, a BMW M5 E39 has more torque and a smaller lump than a Chevrolet Corvette C5 Z06.');
    const q: ClaimRound = { type: 'claim', a: 'toyota-gr-yaris', b: 'porsche-930-33', parts: [{ stat: 'topSpeed', wins: false }, { stat: 'cylinders', wins: false }], tpl: 0 };
    expect(claimText(cars, q)).toBe('A Toyota GR Yaris has a lower top speed and fewer pots than a Porsche 911 Turbo (930).');
    const lighter: ClaimRound = { type: 'claim', a: 'toyota-gr-yaris', b: 'porsche-930-33', parts: [{ stat: 'curbWeight', wins: true }, { stat: 'accel', wins: false }], tpl: 0 };
    expect(claimText(cars, lighter)).not.toMatch(/ and (is|has) /);
  });
  it('names every car distinctly, and only real cars', () => {
    for (const id of Object.keys(PUB_NAMES)) expect(byId.has(id), id).toBe(true);
    const names = cars.map((c) => pubName(c, cars));
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('spec sheets', () => {
  const sheet: SheetRound = { type: 'sheet', answer: 'subaru-wrx-sti-gr', options: ['ford-fiesta-st-mk7', 'subaru-wrx-sti-gr', 'mitsubishi-evo-ix'], stats: ['power', 'displacement', 'cylinders'], era: '2000s–10s' };
  const hot: SheetRound = { type: 'sheet', answer: 'ford-focus-rs-mk3', options: ['hyundai-i30-n', 'honda-civic-type-r-fk8', 'ford-focus-rs-mk3'], stats: ['power', 'displacement', 'cylinders'], era: '2010s' };
  it('accepts decoys that one shown stat rules out', () => {
    expect(fairSheet(cars, hot)).toBe(true);
  });
  it('rejects a sheet where an option’s name states a shown figure', () => {
    // "2.5 EJ257" in the STI's variant says 2.5 litres: the sheet would be read off the names.
    expect(fairSheet(cars, sheet)).toBe(false);
    expect(fairSheet(cars, { ...hot, options: ['hyundai-i30-n', 'subaru-wrx-sti-gr', 'ford-focus-rs-mk3'] })).toBe(false);
  });
  it('rejects a decoy no shown stat rules out, a family decoy, or a wrong era', () => {
    // Power alone: the Evo IX's 291 PS is too close to the STI's 300 PS to tell apart.
    expect(fairSheet(cars, { ...sheet, stats: ['power', 'cylinders', 'torque'] })).toBe(false);
    expect(fairSheet(cars, { ...sheet, options: ['nissan-skyline-gtr-r32', 'nissan-skyline-gtr-r34', 'mitsubishi-evo-ix'], answer: 'nissan-skyline-gtr-r32', stats: ['power', 'torque', 'cylinders'], era: '1980s–2000s' })).toBe(false);
    expect(fairSheet(cars, { ...sheet, era: 'Late 1980s' })).toBe(false);
  });
  it('gives a vague era true of every option', () => {
    expect(eraHint([1987, 1988])).toBe('Late 1980s');
    expect(eraHint([1981, 1988])).toBe('1980s');
    expect(eraHint([1985, 1993])).toBe('1980s–90s');
    expect(eraHint([1995, 2004])).toBe('1990s–2000s');
    expect(eraHint([2001, 2002])).toBe('Early 2000s');
  });
});

describe('names that give the figure away', () => {
  it('spot litres, cylinder counts, power figures and cubic inches in a name', () => {
    expect(namesStat(car('vw-corrado-vr6'), 'cylinders')).toBe(true);
    expect(namesStat(car('lotus-esprit-v8'), 'cylinders')).toBe(true);
    expect(namesStat(car('dodge-viper-rt10'), 'cylinders')).toBe(true);
    expect(namesStat(car('volvo-850-t5r'), 'displacement')).toBe(true);
    expect(namesStat(car('bmw-m3-e92'), 'displacement')).toBe(true);
    expect(namesStat(car('land-rover-defender-l663-p400'), 'power')).toBe(true);
    expect(namesStat(car('lambo-huracan-lp610'), 'power')).toBe(true);
    expect(namesStat(car('abarth-500'), 'power')).toBe(true);
    expect(namesStat(car('chevy-corvette-c5-z06'), 'power')).toBe(true);
    expect(namesStat(car('ac-cobra-427'), 'displacement')).toBe(true);
    expect(namesStat(car('ford-mustang-boss-302'), 'displacement')).toBe(true);
    expect(namesStat(car('honda-s2000-ap1'), 'displacement')).toBe(true);
    expect(namesStat(car('mini-cooper-s-1275'), 'displacement')).toBe(true);
    expect(namesStat(car('pagani-zonda-c12s'), 'cylinders')).toBe(true);
    expect(namesStat(car('ferrari-458'), 'cylinders')).toBe(true);
    // Years are not figures, and a name that says nothing about a stat isn't flagged.
    expect(namesStat(car('vw-golf-r-mk7'), 'displacement')).toBe(false);
    expect(namesStat(car('ferrari-f40'), 'power')).toBe(false);
    expect(namesStat(car('vw-corrado-vr6'), 'power')).toBe(false);
    expect(leaks(car('vw-corrado-vr6'), 'cylinders')).toBe(true);
  });
});

describe('alternative figures in notes', () => {
  it('only belong to cars whose note gives them', () => {
    for (const key of Object.keys(ALT_FIGURES)) {
      const [id, stat] = key.split(':') as [string, keyof PubCar['stats']];
      expect(car(id)?.stats[stat]?.note, key).toBeDefined();
      expect(ALT_FIGURES[key].unit === car(id).stats[stat]!.unit || stat !== 'accel').toBe(true);
    }
  });
  it('make a pair unfair when the alternative closes the gap', () => {
    // 350 lb-ft against 310 is a fair gap; the Griffith's catalysed 320 lb-ft against 310 is not.
    expect(isFair('torque', car('tvr-griffith-500'), car('porsche-cayman-gt4-981'))).toBe(false);
  });
});

describe('spec-sheet units', () => {
  it('tell when a decoy’s figures are quoted in the other system', () => {
    const raptor = car('ford-f150-raptor-gen2'), golf = car('vw-golf-r-mk7');
    expect(unitMismatches(['power', 'torque', 'curbWeight'], raptor, golf).length).toBeGreaterThan(0);
    expect(unitMismatches(['cylinders'], raptor, golf)).toEqual([]);
  });
});

describe('orders', () => {
  it('needs four comparable cars, fair at every step', () => {
    const quick = ['ferrari-f40', 'porsche-959', 'bmw-m3-e30', 'vw-golf-gti-mk1'].map(car);
    // Mixed acceleration units can never be ordered together.
    const units = new Set(quick.map((c) => c.stats.accel?.unit));
    if (units.size > 1) expect(fairOrder('accel', quick)).toBe(false);
    expect(fairOrder('cylinders', ['bugatti-chiron', 'ferrari-enzo', 'bmw-m3-e92', 'vw-golf-r-mk7'].map(car))).toBe(true);
    // 12 and 12: not a fair step.
    expect(fairOrder('cylinders', ['lambo-diablo', 'ferrari-enzo', 'bmw-m3-e92', 'vw-golf-r-mk7'].map(car))).toBe(false);
  });
});

describe('guess the figure', () => {
  it('has a slider that covers every guessable figure, round-trips and snaps', () => {
    let n = 0;
    for (const c of cars) {
      for (const k of STAT_KEYS) {
        if (!guessable(c, k)) continue;
        n++;
        const s = c.stats[k]!, sc = guessScale(k, s.unit);
        expect(s.value).toBeGreaterThanOrEqual(sc.min);
        expect(s.value).toBeLessThanOrEqual(sc.max);
        expect(Math.abs(fromSlider(sc, toSlider(sc, s.value)) - s.value) / s.value).toBeLessThan(0.02);
        for (const t of sc.ticks) { expect(t).toBeGreaterThanOrEqual(sc.min); expect(t).toBeLessThanOrEqual(sc.max); }
        const g = guessStart(sc);
        expect(g).toBeGreaterThan(sc.min);
        expect(g).toBeLessThan(sc.max);
      }
    }
    expect(n).toBeGreaterThan(300);
    const acc = guessScale('accel', '0-60 mph');
    expect(snap(acc, 4.349999)).toBe(4.3);
    expect(snap(acc, 99)).toBe(acc.max);
    expect(guessScale('produced', 'units').log).toBe(true);
  });
  it('scores a production run on a ratio: ×1.15 either way for a point, ×1.35 for half', () => {
    expect(guessScore('produced', 1237, 1237 * 1.15)).toBe(1);
    expect(guessScore('produced', 1237, 1237 / 1.15)).toBe(1);
    expect(guessScore('produced', 1237, 1237 * 1.2)).toBe(0.5);
    expect(guessScore('produced', 1237, 1237 / 1.35)).toBe(0.5);
    expect(guessScore('produced', 1237, 1237 * 1.4)).toBe(0);
    expect(guessScore('produced', 1237, 0)).toBe(0);
    const [lo, hi] = guessBand('produced', 1000, 'half');
    expect(lo).toBeCloseTo(1000 / 1.35);
    expect(hi).toBeCloseTo(1350);
    expect(guessBand('power', 100, 'full')).toEqual([95, 105]);
    expect(guessBand('accel', 5, 'half')).toEqual([4.5, 5.5]);
  });
  it('never asks a figure with a footnote, a non-curb weight, a gross rating or a cylinder count', () => {
    for (const c of cars) {
      for (const k of STAT_KEYS) {
        if (!guessable(c, k)) continue;
        expect(hasStat(k, c)).toBe(true);
        expect(c.stats[k]!.note).toBeUndefined();
        expect(k).not.toBe('cylinders');
        if (k === 'curbWeight') expect(c.stats[k]!.basis ?? 'curb').toBe('curb');
      }
    }
    expect(guessable(car('tesla-model-s-plaid'), 'topSpeed')).toBe(false);
    expect(guessable(car('dodge-charger-426-hemi'), 'power')).toBe(false);
  });
});

describe('saved rounds', () => {
  it('are playable only while their cars and figures exist', () => {
    expect(playable(cars, { type: 'guess', car: 'ferrari-f40', stat: 'power' })).toBe(true);
    expect(playable(cars, { type: 'guess', car: 'nope', stat: 'power' })).toBe(false);
    expect(playable(cars, { type: 'order', cars: ['ferrari-f40', 'porsche-959', 'bmw-m3-e30', 'nope'], stat: 'power' })).toBe(false);
    expect(playable(cars, { type: 'claim', a: 'ferrari-f40', b: 'nissan-leaf-ze0', parts: [{ stat: 'cylinders', wins: true }], tpl: 0 })).toBe(true);
    expect(playable(cars, { type: 'sheet', answer: 'ferrari-f40', options: ['ferrari-f40', 'porsche-959', 'nope'], stats: ['power', 'torque', 'cylinders'], era: '1980s' })).toBe(false);
  });
});

describe('keep arguing with trick pairs', () => {
  it('keeps the rules of thumb near a coin toss at every streak, so neither backing the obvious one nor the underdog pays', () => {
    const tp = trickPool(cars);
    const R = 120, L = 30;
    const naive = Array.from({ length: L }, () => [] as number[]);
    const ease = Array.from({ length: L }, () => [] as number[]);
    const stats = new Map<string, number>();
    let obvious = 0, total = 0, expected = 0, longest = 0;
    for (let seed = 1; seed <= R; seed++) {
      let run: EndlessRun = startEndless(cars, seed);
      let surv = 1, held = 0;
      for (let i = 0; i < L; i++) {
        const { a, b, stat } = run.round;
        const n = naiveRight(stat, car(a), car(b));
        naive[i].push(n);
        surv *= n; expected += surv;
        const p = tp.all.get(pairKey(stat, a, b))!;
        expect(p, `${stat} ${a} ${b}`).toBeDefined();
        expect(isFair(stat, car(a), car(b))).toBe(true);
        expect(leaks(car(a), stat) || leaks(car(b), stat)).toBe(false);
        ease[i].push(p.ease);
        if (p.t.obvious) obvious++;
        stats.set(stat, (stats.get(stat) ?? 0) + 1);
        total++;
        const before = run.champion;
        run = answerEndless(cars, run, rightAnswer(cars, run.round));
        held = run.champion && run.champion === before ? held + 1 : run.champion ? 1 : 0;
        longest = Math.max(longest, held);
      }
    }
    expected /= R;
    const bucket = (xs: number[][], from: number, to: number) => mean(xs.slice(from, to).flat());
    console.log(`keep arguing: naive right ${[0, 5, 10, 15, 20, 25].map((k) => `${(bucket(naive, k, k + 5) * 100).toFixed(0)}%`).join(' ')} by five-round block; ` +
      `ease ${bucket(ease, 0, 5).toFixed(2)} → ${bucket(ease, 20, 30).toFixed(2)}; naive expected streak ${expected.toFixed(2)}; obvious ${obvious}/${total}; ` +
      `cylinders ${((stats.get('cylinders') ?? 0) / total * 100).toFixed(0)}%, engine size ${((stats.get('displacement') ?? 0) / total * 100).toFixed(0)}%; longest reign ${longest} wins`);
    // Every stretch of the run: the rules of thumb right about half the time (so the contrarian is too).
    for (let k = 0; k < L; k += 5) {
      expect(bucket(naive, k, k + 5)).toBeGreaterThan(0.35);
      expect(bucket(naive, k, k + 5)).toBeLessThan(0.65);
    }
    // Harder as it goes: closer gaps.
    expect(bucket(ease, 20, 30)).toBeLessThan(bucket(ease, 0, 5) - 0.1);
    expect(obvious).toBe(0);
    expect(expected).toBeLessThan(3);
    // Not a night of counting cylinders.
    expect((stats.get('cylinders') ?? 0) / total).toBeLessThanOrEqual(0.12);
    expect((stats.get('displacement') ?? 0) / total).toBeLessThanOrEqual(0.12);
    // A champion retires after MAX_WINS in a row.
    expect(longest).toBeLessThanOrEqual(MAX_WINS);
    expect(endlessTarget(0)).toBeLessThan(endlessTarget(10));
  });
});
