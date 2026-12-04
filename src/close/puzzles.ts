/**
 * Close Enough: the five daily rounds. Everything here is pure: each round is
 * generated from a seeded random source (so every player gets the same puzzle
 * on the same day) and scored 0–100 by how close the answer was.
 */

export type Rng = () => number;
export type Pt = [number, number];

/** Small, fast seeded generator (mulberry32). */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A different, stable seed for every (day, round) pair. */
export function seedFor(day: number, round: number): number {
  let h = 2166136261 ^ day;
  h = Math.imul(h ^ (round + 0x9e37), 16777619);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

const between = (rng: Rng, a: number, b: number) => a + (b - a) * rng();
const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

/** Clamp to a whole 0–100 score. */
export const points = (x: number) => Math.max(0, Math.min(100, Math.round(x)));

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/* ------------------------------------------------------------------ */
/* 1 · Angle eye                                                       */
/* ------------------------------------------------------------------ */

export interface AnglePuzzle {
  /** Direction of the first line, degrees counter-clockwise from east. */
  rotation: number;
  /** The angle to guess, whole degrees. */
  angle: number;
}

export function generateAngle(rng: Rng): AnglePuzzle {
  let angle = 90;
  // Right angles are too easy to spot; reroll anything close to one.
  while (Math.abs(angle - 90) < 5) angle = Math.round(between(rng, 12, 168));
  return { rotation: Math.round(between(rng, 0, 360)), angle };
}

/** 4 points off per degree. */
export const scoreAngle = (p: AnglePuzzle, guess: number) => points(100 - 4 * Math.abs(guess - p.angle));

/* ------------------------------------------------------------------ */
/* 2 · Unroll the string                                               */
/* ------------------------------------------------------------------ */

export interface StringPuzzle {
  /** Control points of a smooth curve through them (stage units). */
  points: Pt[];
  /** Length of the sampled curve, rounded. */
  length: number;
}

export const STRING_MAX = 600;

/** Catmull-Rom spline through the points, as a dense polyline. */
export function sampleCurve(pts: Pt[], perSegment = 40): Pt[] {
  const out: Pt[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 1; s <= perSegment; s++) {
      const t = s / perSegment, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

export function polylineLength(line: Pt[]): number {
  let total = 0;
  for (let i = 1; i < line.length; i++) total += dist(line[i - 1], line[i]);
  return total;
}

export function generateString(rng: Rng): StringPuzzle {
  for (;;) {
    const n = 5 + Math.floor(rng() * 3);
    const pts: Pt[] = [];
    let x = between(rng, 70, 130);
    for (let i = 0; i < n; i++) {
      pts.push([Math.round(x), Math.round(between(rng, 35, 215))]);
      // Mostly left to right, with the odd step back to make a curl.
      x += between(rng, -30, 150);
      x = Math.min(570, Math.max(70, x));
    }
    const length = Math.round(polylineLength(sampleCurve(pts)));
    if (length >= 300 && length <= 560) return { points: pts, length };
  }
}

/** 3 points off per percent. */
export const scoreString = (p: StringPuzzle, guess: number) =>
  points(100 - 300 * (Math.abs(guess - p.length) / p.length));

/* ------------------------------------------------------------------ */
/* 3 · Same drink, new glass                                           */
/* ------------------------------------------------------------------ */

/** A round glass: a cone frustum. Radii and height in stage units. */
export interface Glass {
  kind: string;
  bottom: number;
  top: number;
  height: number;
}

export interface GlassPuzzle {
  from: Glass;
  /** Level of the drink in `from`. */
  fill: number;
  to: Glass;
  /** Level the same drink reaches in `to`. */
  answer: number;
}

const GLASSES: { kind: string; bottom: [number, number]; top: [number, number]; height: [number, number] }[] = [
  { kind: 'tumbler', bottom: [32, 38], top: [40, 46], height: [110, 135] },
  { kind: 'flute', bottom: [12, 16], top: [20, 26], height: [175, 200] },
  { kind: 'bowl', bottom: [14, 20], top: [62, 72], height: [70, 88] },
  { kind: 'cone', bottom: [2, 4], top: [52, 62], height: [85, 105] },
  { kind: 'carafe', bottom: [48, 56], top: [22, 28], height: [125, 150] },
  { kind: 'jar', bottom: [44, 52], top: [44, 52], height: [80, 100] },
];

/** Volume held up to level y (π∫r² dy for a linearly changing radius). */
export function volumeTo(g: Glass, y: number): number {
  const k = (g.top - g.bottom) / g.height;
  return Math.PI * (g.bottom ** 2 * y + g.bottom * k * y ** 2 + (k ** 2 * y ** 3) / 3);
}

export function levelFor(g: Glass, volume: number): number {
  let lo = 0, hi = g.height;
  if (volumeTo(g, hi) <= volume) return hi;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (volumeTo(g, mid) < volume) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Radius of the glass at level y. */
export const radiusAt = (g: Glass, y: number) => g.bottom + ((g.top - g.bottom) * y) / g.height;

function makeGlass(rng: Rng, t: (typeof GLASSES)[number]): Glass {
  const bottom = Math.round(between(rng, ...t.bottom));
  const top = t.kind === 'jar' ? bottom : Math.round(between(rng, ...t.top));
  return { kind: t.kind, bottom, top, height: Math.round(between(rng, ...t.height)) };
}

export function generateGlass(rng: Rng): GlassPuzzle {
  for (;;) {
    const a = pick(rng, GLASSES);
    const b = pick(rng, GLASSES);
    if (a.kind === b.kind) continue;
    const from = makeGlass(rng, a), to = makeGlass(rng, b);
    const fill = Math.round(from.height * between(rng, 0.35, 0.85));
    const answer = levelFor(to, volumeTo(from, fill));
    if (answer >= to.height * 0.12 && answer <= to.height * 0.92) {
      return { from, fill, to, answer: Math.round(answer * 10) / 10 };
    }
  }
}

/** 4 points off per percent of the new glass's height. */
export const scoreGlass = (p: GlassPuzzle, guess: number) =>
  points(100 - 400 * (Math.abs(guess - p.answer) / p.to.height));

/* ------------------------------------------------------------------ */
/* 4 · Push your luck                                                  */
/* ------------------------------------------------------------------ */

/** A gem's value, or 0 for a crack. */
export type Token = number;
export const CRACK = 0;
export const CRACKS_TO_BUST = 2;

export interface BagPuzzle {
  /** The draw order for the day: the same bag for everyone. */
  tokens: Token[];
}

const GEMS = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 5, 5];

export function generateBag(rng: Rng): BagPuzzle {
  for (;;) {
    const tokens = [...GEMS, CRACK, CRACK, CRACK];
    for (let i = tokens.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [tokens[i], tokens[j]] = [tokens[j], tokens[i]];
    }
    const bust = bustIndex({ tokens });
    // Keep the day interesting: not over at once, not safe to the end.
    if (bust >= 4 && bust <= 11) return { tokens };
  }
}

/** Index of the token that busts the round (the second crack). */
export function bustIndex(p: BagPuzzle): number {
  let cracks = 0;
  for (let i = 0; i < p.tokens.length; i++) {
    if (p.tokens[i] === CRACK && ++cracks === CRACKS_TO_BUST) return i;
  }
  return p.tokens.length;
}

export interface BagOutcome {
  haul: number;
  cracks: number;
  busted: boolean;
}

/** What the first `draws` tokens add up to. */
export function bagOutcome(p: BagPuzzle, draws: number): BagOutcome {
  let haul = 0, cracks = 0;
  for (let i = 0; i < Math.min(draws, p.tokens.length); i++) {
    if (p.tokens[i] === CRACK) cracks++;
    else haul += p.tokens[i];
    if (cracks >= CRACKS_TO_BUST) return { haul: 0, cracks, busted: true };
  }
  return { haul, cracks, busted: false };
}

/** The most anyone could bank: stop just before the second crack. */
export const bestHaul = (p: BagPuzzle) => bagOutcome(p, bustIndex(p)).haul;

/** Share of the best possible haul; a bust scores 0. */
export function scoreBag(p: BagPuzzle, draws: number): number {
  const o = bagOutcome(p, draws);
  return o.busted ? 0 : points((100 * o.haul) / bestHaul(p));
}

/* ------------------------------------------------------------------ */
/* 5 · Courier run                                                     */
/* ------------------------------------------------------------------ */

/**
 * Pick up five parcels and drop each at its home, starting and ending at the
 * depot. A parcel must be picked up before it is dropped off, and the van
 * holds at most two at a time. Stops 0–4 are pickups; stop i + 5 is the
 * drop-off for pickup i.
 */
export interface RoutePuzzle {
  depot: Pt;
  stops: Pt[];
}

export const PARCELS = 5;
export const STOP_COUNT = PARCELS * 2;
export const VAN_CAPACITY = 2;
export const ROUTE_W = 640, ROUTE_H = 420;

export const isPickup = (i: number) => i < PARCELS;
export const partnerOf = (i: number) => (isPickup(i) ? i + PARCELS : i - PARCELS);

/** Parcels in the van after visiting the stops in `order`. */
export function inVan(order: number[]): number[] {
  return order.filter((i) => isPickup(i) && !order.includes(i + PARCELS));
}

export type MoveCheck = { ok: true } | { ok: false; reason: 'visited' | 'not-picked-up' | 'van-full' };

/** Whether stop `next` may come after the stops in `order`. */
export function canVisit(order: number[], next: number): MoveCheck {
  if (order.includes(next)) return { ok: false, reason: 'visited' };
  if (!isPickup(next) && !order.includes(partnerOf(next))) return { ok: false, reason: 'not-picked-up' };
  if (isPickup(next) && inVan(order).length >= VAN_CAPACITY) return { ok: false, reason: 'van-full' };
  return { ok: true };
}

export function isFullRoute(order: unknown): order is number[] {
  if (!Array.isArray(order) || order.length !== STOP_COUNT) return false;
  const seen: number[] = [];
  for (const i of order) {
    if (!Number.isInteger(i) || i < 0 || i >= STOP_COUNT || !canVisit(seen, i).ok) return false;
    seen.push(i);
  }
  return true;
}

/** Length of depot → stops in `order` → back to the depot once all are done. */
export function routeLength(p: RoutePuzzle, order: number[]): number {
  let at = p.depot, total = 0;
  for (const i of order) {
    total += dist(at, p.stops[i]);
    at = p.stops[i];
  }
  return total + (order.length === STOP_COUNT ? dist(at, p.depot) : 0);
}

/**
 * The shortest valid route, exactly: dynamic programming over (stops done,
 * last stop). The parcels in the van follow from the stops done, so the
 * capacity and pickup-first rules can be checked on each step.
 */
export function bestRoute(p: RoutePuzzle): { order: number[]; length: number } {
  const n = STOP_COUNT, full = (1 << n) - 1;
  const cost = new Float64Array((1 << n) * n).fill(Infinity);
  const prev = new Int16Array((1 << n) * n).fill(-1);
  const carried = (mask: number) => {
    let c = 0;
    for (let i = 0; i < PARCELS; i++) if (mask & (1 << i) && !(mask & (1 << (i + PARCELS)))) c++;
    return c;
  };
  for (let i = 0; i < PARCELS; i++) cost[(1 << i) * n + i] = dist(p.depot, p.stops[i]);
  for (let mask = 1; mask <= full; mask++) {
    const load = carried(mask);
    for (let last = 0; last < n; last++) {
      const here = cost[mask * n + last];
      if (here === Infinity) continue;
      for (let next = 0; next < n; next++) {
        if (mask & (1 << next)) continue;
        if (isPickup(next) ? load >= VAN_CAPACITY : !(mask & (1 << partnerOf(next)))) continue;
        const m = mask | (1 << next), c = here + dist(p.stops[last], p.stops[next]);
        if (c < cost[m * n + next]) {
          cost[m * n + next] = c;
          prev[m * n + next] = last;
        }
      }
    }
  }
  let best = Infinity, end = -1;
  for (let last = 0; last < n; last++) {
    const c = cost[full * n + last] + dist(p.stops[last], p.depot);
    if (c < best) [best, end] = [c, last];
  }
  const order: number[] = [];
  for (let mask = full, at = end; at >= 0; ) {
    order.unshift(at);
    const before = prev[mask * n + at];
    mask &= ~(1 << at);
    at = before;
  }
  return { order, length: best };
}

/** The obvious strategy: always go to the nearest stop you're allowed to. */
export function greedyRoute(p: RoutePuzzle): number[] {
  const order: number[] = [];
  let at = p.depot;
  while (order.length < STOP_COUNT) {
    let pickIt = -1, d = Infinity;
    for (let i = 0; i < STOP_COUNT; i++) {
      if (canVisit(order, i).ok && dist(at, p.stops[i]) < d) [pickIt, d] = [i, dist(at, p.stops[i])];
    }
    order.push(pickIt);
    at = p.stops[pickIt];
  }
  return order;
}

export function generateRoute(rng: Rng): RoutePuzzle {
  let fallback: RoutePuzzle | null = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const placed: Pt[] = [];
    for (let tries = 0; placed.length < STOP_COUNT + 1 && tries < 5000; tries++) {
      const q: Pt = [Math.round(between(rng, 40, ROUTE_W - 40)), Math.round(between(rng, 40, ROUTE_H - 40))];
      if (placed.every((o) => dist(q, o) >= 62)) placed.push(q);
    }
    if (placed.length < STOP_COUNT + 1) continue;
    const p = { depot: placed[0], stops: placed.slice(1) };
    fallback ??= p;
    // Keep days where the obvious nearest-stop route is clearly beatable.
    if (routeLength(p, greedyRoute(p)) / bestRoute(p).length >= 1.08) return p;
  }
  return fallback!;
}

/** 3 points off per percent longer than the best route. */
export function scoreRoute(p: RoutePuzzle, order: number[]): number {
  if (!isFullRoute(order)) return 0;
  const ratio = routeLength(p, order) / bestRoute(p).length;
  return points(100 - 300 * (ratio - 1));
}

/* ------------------------------------------------------------------ */
/* The day                                                             */
/* ------------------------------------------------------------------ */

export interface Day {
  number: number;
  angle: AnglePuzzle;
  string: StringPuzzle;
  glass: GlassPuzzle;
  bag: BagPuzzle;
  route: RoutePuzzle;
}

export function dayPuzzles(n: number): Day {
  const r = (i: number) => mulberry32(seedFor(n, i));
  return {
    number: n,
    angle: generateAngle(r(0)),
    string: generateString(r(1)),
    glass: generateGlass(r(2)),
    bag: generateBag(r(3)),
    route: generateRoute(r(4)),
  };
}

export const ROUNDS = [
  { id: 'angle', name: 'Angle eye', short: 'Angle' },
  { id: 'string', name: 'Unroll the string', short: 'String' },
  { id: 'glass', name: 'Same drink, new glass', short: 'Glass' },
  { id: 'bag', name: 'Push your luck', short: 'Bag' },
  { id: 'route', name: 'Courier run', short: 'Route' },
] as const;

export type RoundId = (typeof ROUNDS)[number]['id'];

/** One square per round for the share text. */
export function shareSquare(score: number): string {
  if (score >= 90) return '🟧';
  if (score >= 70) return '🟨';
  if (score >= 40) return '⬜';
  return '⬛';
}

export function shareText(n: number, scores: number[], url?: string): string {
  const total = scores.reduce((a, b) => a + b, 0);
  const lines = [`Close Enough Nº ${n} · ${total}/500`, scores.map(shareSquare).join('')];
  if (url) lines.push(url);
  return lines.join('\n');
}
