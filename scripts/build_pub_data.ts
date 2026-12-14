// Builds src/pub/cars.json (the trimmed Pub Argument data) from data/car-specs/cars.json.
// Usage: node scripts/build_pub_data.ts   (Node 22.18+ runs TypeScript directly)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { serialise, trimCars, type RawCar } from '../src/pub/trim.ts';

const root = resolve(import.meta.dirname, '..');
const raw = JSON.parse(readFileSync(resolve(root, 'data/car-specs/cars.json'), 'utf8')) as RawCar[];
const out = serialise(trimCars(raw));
writeFileSync(resolve(root, 'src/pub/cars.json'), out);
console.log(`src/pub/cars.json: ${raw.length} cars, ${(out.length / 1024).toFixed(1)} KB`);
