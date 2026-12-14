/**
 * Pub Argument: names that give the figure away. A "Corrado VR6" states its
 * cylinder count, a "Huracán LP 610-4" its power in PS, a "Cobra 427" its
 * engine size in cubic inches, an "S2000" its capacity. A round must never
 * ask (or show on a spec sheet) a stat that a car on screen names.
 *
 * Deliberately eager: a coincidence that merely looks like the figure
 * (a chassis code "L494" next to a 5.0 L engine) counts too, since a player
 * can read it the same way. Pure: no data import.
 */
import { convert, normalise } from './units.ts';
import type { PubCar, StatKey } from './types.ts';

/** Names that state a figure in a way no pattern catches (Ferrari's 458: 4.5 litres, eight cylinders). */
const NAMED: Readonly<Record<string, readonly StatKey[]>> = {
  'ferrari-458': ['displacement', 'cylinders'],
};

/** Everything a card or a claim shows of a car's name, with model years taken out. */
export function nameText(c: Pick<PubCar, 'make' | 'model' | 'variant' | 'generation'>, extra: readonly string[] = []): string {
  return [c.make, c.model, c.variant, c.generation ?? '', ...extra].join(' ').replace(/\b(18|19|20)\d{2}\b/g, ' ');
}

const near = (x: number, y: number, rel: number) => x > 0 && y > 0 && Math.abs(x - y) / Math.max(x, y) <= rel;

/**
 * Whether the car's name states (or looks like it states) its figure for
 * this stat. `extra` is any other name the page shows for it (a pub name).
 */
export function namesStat(c: PubCar, stat: StatKey, extra: readonly string[] = []): boolean {
  const s = c.stats[stat];
  if (!s || !Number.isFinite(s.value) || s.value <= 0) return false;
  if (NAMED[c.id]?.includes(stat)) return true;
  const text = nameText(c, extra);
  const nums = [...text.matchAll(/\d+(?:\.\d+)?/g)].map((m) => ({ text: m[0], n: Number(m[0]) }));
  const ints = [...text.matchAll(/\d+/g)].map((m) => Number(m[0]));
  const decimals = nums.filter((x) => x.text.includes('.')).map((x) => x.n);
  switch (stat) {
    case 'displacement': {
      const cc = normalise(s);
      if (decimals.some((d) => d >= 0.4 && d < 10 && near(d * 1000, cc, 0.06))) return true;
      return ints.some((n) => {
        if (n >= 10 && n < 100) return near(n * 100, cc, 0.06); // "C 63", "Golf R32", "DS 21", "22B"
        if (n >= 100 && n < 1000) return near(n * 10, cc, 0.06) || near(n, cc, 0.06) || (s.unit === 'cu in' && near(n, s.value, 0.03)); // "360", "602 cc", "427" cu in
        if (n >= 1000 && n < 10000) return near(n, cc, 0.06); // "1275", "S2000"
        return false;
      });
    }
    case 'cylinders': {
      const k = s.value;
      if ([...text.matchAll(/\b[VW]R?(\d{1,2})\b/g)].some((m) => Number(m[1]) === k)) return true; // V8, W12, VR6
      return k >= 5 && ints.includes(k); // "RT/10", "C12", "Veyron 16.4", "T-5R"
    }
    case 'power': {
      const as = ['hp', 'PS', 'kW'].map((u) => convert(s, u));
      return ints.some((n) => n >= 20 && as.some((v) => near(n, v, 0.03))); // "P400", "LP 610-4", "720S", "135 hp"
    }
    case 'torque': {
      const as = ['Nm', 'lb-ft'].map((u) => convert(s, u));
      return ints.some((n) => n >= 50 && as.some((v) => near(n, v, 0.03)));
    }
    case 'topSpeed': {
      const as = ['km/h', 'mph'].map((u) => convert(s, u));
      return ints.some((n) => n >= 50 && as.some((v) => near(n, v, 0.02)));
    }
    case 'curbWeight': {
      const as = ['kg', 'lb'].map((u) => convert(s, u));
      return ints.some((n) => n >= 300 && as.some((v) => near(n, v, 0.02)));
    }
    case 'accel': return decimals.some((d) => Math.abs(d - s.value) < 0.051);
    case 'produced': return ints.some((n) => n >= 10 && near(n, s.value, 0.03));
  }
}
