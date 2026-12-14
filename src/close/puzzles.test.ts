import { describe, expect, it } from 'vitest';
import {
  bagOutcome, bestHaul, bestRoute, bustIndex, CRACK, dayPuzzles, generateAngle, generateBag, generateGlass,
  generateRoute, generateString, isFullRoute, canVisit, greedyRoute, levelFor, mulberry32, polylineLength, routeLength, sampleCurve,
  scoreAngle, scoreBag, scoreGlass, scoreRoute, scoreString, seedFor, shareText, STOP_COUNT, STRING_MAX, volumeTo,
  dist,
} from './puzzles.ts';

const DAYS = Array.from({ length: 200 }, (_, i) => i + 1);

describe('seeding', () => {
  it('gives the same day the same puzzles', () => {
    expect(dayPuzzles(7)).toEqual(dayPuzzles(7));
  });
  it('changes from day to day and round to round', () => {
    expect(dayPuzzles(7)).not.toEqual(dayPuzzles(8));
    expect(seedFor(7, 0)).not.toBe(seedFor(7, 1));
  });
  it('produces numbers in [0, 1)', () => {
    const r = mulberry32(42);
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('angle eye', () => {
  it('avoids near-right angles and stays in range', () => {
    for (const d of DAYS) {
      const p = generateAngle(mulberry32(seedFor(d, 0)));
      expect(p.angle).toBeGreaterThanOrEqual(12);
      expect(p.angle).toBeLessThanOrEqual(168);
      expect(Math.abs(p.angle - 90)).toBeGreaterThanOrEqual(5);
    }
  });
  it('takes 4 points per degree off', () => {
    const p = { rotation: 0, angle: 60 };
    expect(scoreAngle(p, 60)).toBe(100);
    expect(scoreAngle(p, 65)).toBe(80);
    expect(scoreAngle(p, 50)).toBe(60);
    expect(scoreAngle(p, 120)).toBe(0);
  });
});

describe('unroll the string', () => {
  it('fits on the ruler', () => {
    for (const d of DAYS) {
      const p = generateString(mulberry32(seedFor(d, 1)));
      expect(p.length).toBeGreaterThanOrEqual(300);
      expect(p.length).toBeLessThanOrEqual(Math.min(560, STRING_MAX));
      for (const [x, y] of sampleCurve(p.points)) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(640);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(232);
      }
    }
  });
  it('measures the curve the view draws', () => {
    const p = generateString(mulberry32(3));
    expect(Math.abs(polylineLength(sampleCurve(p.points, 60)) - p.length)).toBeLessThan(2);
  });
  it('takes 3 points per percent off', () => {
    const p = { points: [], length: 400 };
    expect(scoreString(p, 400)).toBe(100);
    expect(scoreString(p, 360)).toBe(70);
    expect(scoreString(p, 440)).toBe(70);
  });
});

describe('same drink, new glass', () => {
  it('keeps the volume when poured', () => {
    for (const d of DAYS) {
      const p = generateGlass(mulberry32(seedFor(d, 2)));
      expect(p.from.kind).not.toBe(p.to.kind);
      const v = volumeTo(p.from, p.fill);
      expect(Math.abs(volumeTo(p.to, p.answer) - v) / v).toBeLessThan(0.01);
      expect(p.answer).toBeGreaterThanOrEqual(p.to.height * 0.12 - 0.1);
      expect(p.answer).toBeLessThanOrEqual(p.to.height * 0.92 + 0.1);
    }
  });
  it('matches a cylinder by hand', () => {
    const g = { kind: 'jar', bottom: 10, top: 10, height: 100 };
    expect(volumeTo(g, 50)).toBeCloseTo(Math.PI * 100 * 50);
    expect(levelFor(g, Math.PI * 100 * 25)).toBeCloseTo(25);
  });
  it('matches a cone by hand', () => {
    const g = { kind: 'cone', bottom: 0, top: 30, height: 90 };
    // r = y/3, so V(y) = π y³ / 27.
    expect(volumeTo(g, 60)).toBeCloseTo((Math.PI * 60 ** 3) / 27);
  });
  it('takes 4 points per percent of the glass off', () => {
    const p = { from: { kind: 'jar', bottom: 10, top: 10, height: 100 }, fill: 50, to: { kind: 'jar', bottom: 10, top: 10, height: 200 }, answer: 100 };
    expect(scoreGlass(p, 100)).toBe(100);
    expect(scoreGlass(p, 110)).toBe(80);
  });
});

describe('bank or brave it', () => {
  it('holds 12 gems and 3 cracks, with a fair bust point', () => {
    for (const d of DAYS) {
      const p = generateBag(mulberry32(seedFor(d, 3)));
      expect(p.tokens.length).toBe(15);
      expect(p.tokens.filter((t) => t === CRACK).length).toBe(3);
      const b = bustIndex(p);
      expect(b).toBeGreaterThanOrEqual(4);
      expect(b).toBeLessThanOrEqual(11);
      expect(bestHaul(p)).toBeGreaterThan(0);
    }
  });
  it('busts on the second crack and scores against the best', () => {
    const p = { tokens: [2, 5, CRACK, 3, 1, CRACK, 2, CRACK, 1, 1, 1, 1, 2, 2, 3] };
    expect(bustIndex(p)).toBe(5);
    expect(bestHaul(p)).toBe(11);
    expect(bagOutcome(p, 3)).toEqual({ haul: 7, cracks: 1, busted: false });
    expect(bagOutcome(p, 6).busted).toBe(true);
    expect(scoreBag(p, 5)).toBe(100);
    expect(scoreBag(p, 2)).toBe(64);
    expect(scoreBag(p, 6)).toBe(0);
    expect(scoreBag(p, 0)).toBe(0);
  });
});

describe('courier run', () => {
  it('spaces the stops out on the map', () => {
    for (const d of DAYS.slice(0, 40)) {
      const p = generateRoute(mulberry32(seedFor(d, 4)));
      expect(p.stops.length).toBe(STOP_COUNT);
      const all = [p.depot, ...p.stops];
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(dist(all[i], all[j])).toBeGreaterThanOrEqual(62);
    }
  });
  it('enforces pickup first and a van of two', () => {
    expect(canVisit([], 5)).toEqual({ ok: false, reason: 'not-picked-up' });
    expect(canVisit([0, 1], 2)).toEqual({ ok: false, reason: 'van-full' });
    expect(canVisit([0, 1, 5], 2)).toEqual({ ok: true });
    expect(canVisit([0], 0)).toEqual({ ok: false, reason: 'visited' });
    expect(isFullRoute([0, 5, 1, 6, 2, 7, 3, 8, 4, 9])).toBe(true);
    expect(isFullRoute([0, 1, 2, 5, 6, 7, 3, 8, 4, 9])).toBe(false);
    expect(isFullRoute([5, 0, 1, 6, 2, 7, 3, 8, 4, 9])).toBe(false);
  });
  it('lets the last stop be taken back and replayed (F29)', () => {
    const order = [0, 1, 5];
    order.pop(); // undo the drop-off at A
    expect(canVisit(order, 2)).toEqual({ ok: false, reason: 'van-full' });
    expect(canVisit(order, 5)).toEqual({ ok: true });
    order.pop(); // undo the pickup at B
    expect(canVisit(order, 1)).toEqual({ ok: true });
    expect(canVisit(order, 6)).toEqual({ ok: false, reason: 'not-picked-up' });
  });
  it('finds a valid route that no other valid route beats', () => {
    for (const seed of [11, 12, 13]) {
      const p = generateRoute(mulberry32(seed));
      const best = bestRoute(p);
      expect(isFullRoute(best.order)).toBe(true);
      expect(routeLength(p, best.order)).toBeCloseTo(best.length);
      expect(scoreRoute(p, best.order)).toBe(100);
      // Random valid routes never come out shorter.
      const r = mulberry32(seed);
      for (let k = 0; k < 400; k++) {
        const order: number[] = [];
        while (order.length < STOP_COUNT) {
          const options = Array.from({ length: STOP_COUNT }, (_, i) => i).filter((i) => canVisit(order, i).ok);
          order.push(options[Math.floor(r() * options.length)]);
        }
        expect(routeLength(p, order)).toBeGreaterThanOrEqual(best.length - 1e-6);
      }
    }
  });
  it('matches brute force on a small case', () => {
    // Brute force over every valid order agrees with the solver.
    const p = generateRoute(mulberry32(99));
    let min = Infinity;
    const walk = (order: number[]) => {
      if (order.length === STOP_COUNT) return void (min = Math.min(min, routeLength(p, order)));
      for (let i = 0; i < STOP_COUNT; i++) if (canVisit(order, i).ok) walk([...order, i]);
    };
    walk([]);
    expect(bestRoute(p).length).toBeCloseTo(min);
  });
  it('makes the nearest-stop route clearly beatable', () => {
    for (const d of DAYS.slice(0, 20)) {
      const p = generateRoute(mulberry32(seedFor(d, 4)));
      expect(routeLength(p, greedyRoute(p)) / bestRoute(p).length).toBeGreaterThanOrEqual(1.08);
    }
  });
  it('scores 3 points per percent and rejects invalid routes', () => {
    const p = generateRoute(mulberry32(2));
    expect(scoreRoute(p, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])).toBe(0);
    expect(scoreRoute(p, [0, 0, 0])).toBe(0);
  });
});

describe('share text', () => {
  it('shows the total and one square per round', () => {
    expect(shareText(3, [95, 72, 50, 10, 100], 'https://x.test/close-enough/')).toBe(
      'Close Enough Nº 3 · 327/500\n🟧🟨⬜⬛🟧\nhttps://x.test/close-enough/',
    );
  });
});
