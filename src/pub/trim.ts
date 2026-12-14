/**
 * Turns the full sourced data set (data/car-specs/cars.json) into the small
 * file the page ships (src/pub/cars.json): names, plus value, unit, basis,
 * a player-facing note and the pinned source URL per stat. Run
 * `node scripts/build_pub_data.ts` after changing the data or curation.ts;
 * trim.test.ts fails while the two are out of sync.
 *
 * The full data's own notes are curators' audit notes and are never shipped:
 * players only see the short notes in curation.ts. Years, generation and
 * market are cleaned into plain card text the same way.
 */
import { STAT_KEYS, type PubCar, type StatValue } from './types.ts';
import { displayGeneration, displayMarket, displayYears, GENERATION_NAMES, PLAYER_NOTES, WEIGHT_BASIS } from './curation.ts';

interface RawStat { value: number; unit: string; basis?: string; note?: string; source: { url: string } }
export interface RawCar {
  id: string; make: string; model: string; variant: string;
  generation: string | null; years: string; market: string | null;
  stats: Record<string, RawStat>;
}

export function trimCars(raw: RawCar[]): PubCar[] {
  return raw.map((car) => {
    const stats: PubCar['stats'] = {};
    for (const key of STAT_KEYS) {
      const s = car.stats[key];
      if (!s) continue;
      const basis = key === 'curbWeight' ? (WEIGHT_BASIS[car.id] ?? s.basis) : s.basis;
      const note = PLAYER_NOTES[`${car.id}:${key}`];
      const out: StatValue = {
        value: s.value, unit: s.unit,
        ...(basis ? { basis } : {}),
        ...(note ? { note } : {}),
        url: s.source.url,
      };
      stats[key] = out;
    }
    return {
      id: car.id, make: car.make, model: car.model, variant: car.variant,
      generation: car.id in GENERATION_NAMES ? GENERATION_NAMES[car.id] : displayGeneration(car.generation), years: displayYears(car.years), market: displayMarket(car.market), stats,
    };
  });
}

/** One car per line: small, and a data change shows up as a readable diff. */
export function serialise(cars: PubCar[]): string {
  return `[\n${cars.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`;
}
