import { CATEGORIES, clueFor, type Category, type Difficulty } from './clues.ts';

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  aliases: string[];
}
export interface Car extends Vehicle {
  detail: string;
  image: string;
  width: number;
  height: number;
  crop: number[];
  author: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  year?: string;
}

export const ROUND_MS = 30_000;
/** Relaxed practice has no clock. Its rounds still get a (far-off) deadline so the
 *  saved format stays the same: a deadline marks a started round. */
export const RELAXED_MS = 100 * 365 * 86_400_000;
export const normalise = (s: string): string => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIASES: Record<string, string[]> = {
  'Volkswagen': ['VW'], 'Mercedes-Benz': ['Mercedes', 'Merc', 'Benz'],
  'Chevrolet': ['Chevy'], 'Land Rover': ['Range Rover'], 'Rolls-Royce': ['Rolls Royce', 'Rolls'],
  'Alfa Romeo': ['Alfa'], 'Aston Martin': ['Aston'], 'Citroën': ['Citroen'],
};
const names = (make: string) => [make, ...(ALIASES[make] ?? [])].map(normalise);
export const vehicleLabel = (car: Vehicle): string => `${car.make} ${car.model}`;
export const vehicleKey = (car: Vehicle): string => `${normalise(car.make)}:${normalise(car.model)}`;

/** Several photographed parts may belong to one answer in the catalogue. */
export function vehicleCatalogue<T extends Vehicle>(bank: T[]): T[] {
  const found = new Map<string, T>();
  for (const car of bank) {
    const key = vehicleKey(car), existing = found.get(key);
    found.set(key, existing ? { ...existing, aliases: [...new Set([...existing.aliases, ...car.aliases])] } : car);
  }
  return [...found.values()].sort((a, b) => vehicleLabel(a).localeCompare(vehicleLabel(b)));
}
const searchNames = new WeakMap<Vehicle, string[]>();
function vehicleNames(car: Vehicle): string[] {
  const cached = searchNames.get(car);
  if (cached) return cached;
  const makes = [car.make, ...(ALIASES[car.make] ?? [])];
  const models = [car.model, ...car.aliases];
  const forms = [...new Set(models.flatMap(model => [model, ...makes.flatMap(make => [`${make} ${model}`, `${model} ${make}`])]).map(normalise))];
  searchNames.set(car, forms);
  return forms;
}
export function exactVehicle<T extends Vehicle>(query: string, catalogue: T[]): T | undefined {
  const q = normalise(query);
  if (!q) return undefined;
  // Canonical models outrank an alias for another car (e.g. Cinquecento vs 500).
  const full = catalogue.filter(car => [car.make, ...(ALIASES[car.make] ?? [])].some(make =>
    normalise(`${make} ${car.model}`) === q || normalise(`${car.model} ${make}`) === q));
  if (full.length) return full.length === 1 ? full[0] : undefined;
  const model = catalogue.filter(car => normalise(car.model) === q);
  if (model.length) return model.length === 1 ? model[0] : undefined;
  if (catalogue.some(car => names(car.make).includes(q))) return undefined;
  const matches = catalogue.filter(car => vehicleNames(car).includes(q));
  return matches.length === 1 ? matches[0] : undefined;
}
export interface VehicleMatch<T extends Vehicle = Vehicle> {
  car: T;
  /** The alternative name the query matched, when it wasn't the make or model. */
  alias?: string;
}
interface NameForm { form: string; alias?: string }
const matchForms = new WeakMap<Vehicle, NameForm[]>();
function nameForms(car: Vehicle): NameForm[] {
  const cached = matchForms.get(car);
  if (cached) return cached;
  const makes = [car.make, ...(ALIASES[car.make] ?? [])];
  const seen = new Set<string>(), forms: NameForm[] = [];
  for (const [name, alias] of [[car.model, undefined], ...car.aliases.map(a => [a, a])] as [string, string | undefined][]) {
    for (const text of [name, ...makes.flatMap(make => [`${make} ${name}`, `${name} ${make}`])]) {
      const form = normalise(text);
      if (form && !seen.has(form)) { seen.add(form); forms.push({ form, alias }); }
    }
  }
  matchForms.set(car, forms);
  return forms;
}
/**
 * Suggestions in the order a player expects: the make typed in full with the
 * start of the model, then the start of a model, then the start of a make,
 * then other names (shown with the alias), then substrings and spelling help.
 */
export function suggestVehicleMatches<T extends Vehicle>(query: string, catalogue: T[]): VehicleMatch<T>[] {
  const q = normalise(query);
  if (!q) return [];
  // A completed canonical name needs no spelling scan of thousands of aliases.
  const canonicalMatches = catalogue.filter(car => normalise(car.model) === q || normalise(vehicleLabel(car)) === q);
  if (canonicalMatches.length) return canonicalMatches.slice(0, 6).map(car => ({ car }));
  const limit = q.length >= 7 ? 2 : 1;
  const left = (name: string) => (name.length - q.length) / 1000;
  return catalogue.map(car => {
    const makes = [car.make, ...(ALIASES[car.make] ?? [])].map(normalise);
    const model = normalise(car.model);
    let rank = Infinity, alias: string | undefined;
    const consider = (value: number, via?: string) => { if (value < rank) { rank = value; alias = via; } };
    for (const make of makes) {
      // Make typed in full, model begun ("Ford Fi", "Golf VW").
      if (q.length > make.length && (make + model).startsWith(q)) consider(1 + left(make + model));
      if (q.length > model.length && (model + make).startsWith(q)) consider(1 + left(model + make));
    }
    if (model.startsWith(q)) consider(2 + left(model));
    if (makes.some(make => make.startsWith(q))) consider(3);
    const forms = nameForms(car), aliasForms = forms.filter(f => f.alias);
    for (const { form, alias: via } of aliasForms) {
      if (form === q) consider(1.5, via); // A whole alias names the car exactly.
      else if (form.startsWith(q)) consider(4 + left(form), via);
    }
    if (Number.isFinite(rank)) return { car, rank, alias };
    if (q.length >= 2) {
      const inside = forms.find(f => f.form.includes(q));
      if (inside) return { car, rank: 5, alias: inside.alias };
    }
    if (model.length >= 3 && makes.some(make => q.startsWith(model) || q.startsWith(make + model))) return { car, rank: 5.5, alias };
    if (q.length >= 3) {
      for (const { form, alias: via } of forms) {
        if (Math.abs(form.length - q.length) > limit) continue;
        const typo = distance(q, form);
        if (typo <= limit) consider(6 + typo, via);
      }
      if (!Number.isFinite(rank) && makes.some(name => Math.abs(name.length - q.length) <= limit && distance(q, name) <= limit)) consider(9);
    }
    return { car, rank, alias };
  }).filter(x => Number.isFinite(x.rank))
    .sort((a, b) => a.rank - b.rank || vehicleLabel(a.car).localeCompare(vehicleLabel(b.car)))
    .slice(0, 6).map(({ car, alias }) => alias ? { car, alias } : { car });
}
export const suggestVehicles = <T extends Vehicle>(query: string, catalogue: T[]): T[] =>
  suggestVehicleMatches(query, catalogue).map(match => match.car);

/** Damerau-Levenshtein includes adjacent swapped letters in the spelling help. */
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i === 0 ? j : j === 0 ? i : 0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

export function exactMake(query: string, makes: string[]): string | undefined {
  const q = normalise(query);
  return makes.find(make => names(make).includes(q));
}

export function suggestMakes(query: string, makes: string[]): string[] {
  const q = normalise(query);
  if (!q) return [];
  return makes.map(make => {
    const rank = Math.min(...names(make).map(name => {
      if (name === q) return 0;
      if (name.startsWith(q)) return 1 + (name.length - q.length) / 100;
      if (q.length >= 2 && name.includes(q)) return 2;
      const diff = distance(q, name);
      return q.length >= 3 && diff <= (q.length >= 6 ? 2 : 1) ? 3 + diff : Infinity;
    }));
    return { make, rank };
  }).filter(x => Number.isFinite(x.rank)).sort((a, b) => a.rank - b.rank || a.make.localeCompare(b.make)).slice(0, 5).map(x => x.make);
}

export interface Round {
  guesses: string[];
  wider: boolean;
  deadline: number | null;
  outcome: 'correct' | 'missed' | 'skipped' | 'timeout' | null;
  score: number;
}
export type AnswerMode = 'make' | 'model';
export interface Progress { ids: string[]; rounds: Round[]; current: number; answerMode?: AnswerMode }
export const freshRound = (): Round => ({ guesses: [], wider: false, deadline: null, outcome: null, score: 0 });
export const availablePoints = (r: Round): number => Math.max(20, 100 - r.guesses.length * 30 - Number(r.wider) * 20);
export const remainingMs = (r: Round, now = Date.now()): number => r.deadline === null ? ROUND_MS : Math.max(0, r.deadline - now);

export function startRound(r: Round, now = Date.now(), relaxed = false): void { if (!r.outcome && r.deadline === null) r.deadline = now + (relaxed ? RELAXED_MS : ROUND_MS); }
export function expireRound(r: Round, now = Date.now()): boolean {
  if (!r.outcome && r.deadline !== null && now >= r.deadline) { r.outcome = 'timeout'; r.score = 0; return true; }
  return false;
}
export function guessMake(r: Round, make: string, answer: string, now = Date.now()): 'correct' | 'wrong' | 'duplicate' | 'closed' {
  if (expireRound(r, now) || r.outcome || r.deadline === null) return 'closed';
  if (r.guesses.includes(make)) return 'duplicate';
  const points = availablePoints(r);
  r.guesses.push(make);
  if (normalise(make) === normalise(answer)) { r.outcome = 'correct'; r.score = points; return 'correct'; }
  if (r.guesses.length === 3) r.outcome = 'missed';
  return 'wrong';
}

export const guessVehicle = (round: Round, selected: Vehicle, answer: Vehicle, now = Date.now()) =>
  guessMake(round, vehicleLabel(selected), vehicleLabel(answer), now);

function random(seed: number): () => number {
  let n = seed >>> 0;
  return () => { n += 0x6D2B79F5; let t = Math.imul(n ^ n >>> 15, 1 | n); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function shuffled<T>(bank: T[], seed: number): T[] {
  const rand = random(seed);
  const pool = [...bank];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool;
}

/** Frozen v1 selection: never alter the already-playable 4 December daily. */
export function legacyCars(bank: Car[], seed: number): Car[] {
  const pool = shuffled(bank, seed);
  const picked: Car[] = [];
  const used = new Set<string>();
  for (const car of pool) if (!used.has(car.make)) { picked.push(car); used.add(car.make); if (picked.length === 5) break; }
  return picked;
}

export const VARIETY_START_DAY = 2; // 5 December 2026, by the player's local date.
export const US_LIBRARY_START_DAY = 3; // Preserve the already-playable 5 December set.
export const dailyCars = (bank: Car[], day: number): Car[] => day < VARIETY_START_DAY
  ? legacyCars(bank.filter(car => /^car-\d{3}$/.test(car.id) && Number(car.id.slice(4)) <= 100), day)
  : selectCars(day < US_LIBRARY_START_DAY ? bank.filter(car => /^car-\d{3}(?:-|$)/.test(car.id)) : bank, day);

/** Five varied parts, models and makes, spanning eras and car types when feasible. */
export function selectCars(bank: Car[], seed: number): Car[] {
  const pool = shuffled([...bank].sort((a, b) => a.id.localeCompare(b.id)), seed);
  const categories = shuffled(CATEGORIES, seed ^ 0xA17C92).filter(category => pool.some(car => clueFor(car).category === category));
  const combinations: Category[][] = [];
  function combine(start: number, selected: Category[]) {
    if (selected.length === 5) { combinations.push(selected); return; }
    for (let i = start; i < categories.length; i++) combine(i + 1, [...selected, categories[i]]);
  }
  combine(0, []);
  const segments = new Set(pool.map(c => clueFor(c).segment));
  const eras = new Set(pool.map(c => clueFor(c).era));
  for (const [balanced, mixed] of [[true, true], [false, true], [false, false]]) {
    // Give each detail a seeded first chance. Without an anchor, solving scarce
    // groups first can permanently crowd out another model from the same maker.
    for (const anchor of [pool[0], undefined]) {
      for (const combination of combinations) {
        if (anchor && !combination.includes(clueFor(anchor).category)) continue;
        const groups = combination.map(category => anchor && clueFor(anchor).category === category ? [anchor] :
          pool.filter(c => clueFor(c).category === category && c.make !== anchor?.make)).sort((a, b) => a.length - b.length);
        const suffix = groups.map((_, i) => {
          const remaining = groups.slice(i), clues = remaining.flat().map(clueFor);
          return { segments: new Set(clues.map(c => c.segment)), eras: new Set(clues.map(c => c.era)),
            capacity: { easy: remaining.filter(g => g.some(c => clueFor(c).difficulty === 'easy')).length,
              medium: remaining.filter(g => g.some(c => clueFor(c).difficulty === 'medium')).length,
              hard: remaining.filter(g => g.some(c => clueFor(c).difficulty === 'hard')).length } };
        });
        const quota: Record<Difficulty, number> = { easy: 2, medium: 2, hard: 1 };
        const picked: Car[] = [], makes = new Set<string>();
        function solve(index: number): boolean {
          if (index === groups.length) return !mixed ||
            (new Set(picked.map(c => clueFor(c).segment)).size === segments.size && new Set(picked.map(c => clueFor(c).era)).size === eras.size);
          const seenSegments = new Set(picked.map(c => clueFor(c).segment)), seenEras = new Set(picked.map(c => clueFor(c).era));
          if (mixed && ([...segments].some(s => !seenSegments.has(s) && !suffix[index].segments.has(s)) ||
              [...eras].some(era => !seenEras.has(era) && !suffix[index].eras.has(era)))) return false;
          if (balanced && (['easy', 'medium', 'hard'] as const).some(tier => quota[tier] > suffix[index].capacity[tier])) return false;
          const candidates = [...groups[index]].sort((a, b) => {
            const need = (car: Car) => Number(!seenSegments.has(clueFor(car).segment)) + Number(!seenEras.has(clueFor(car).era));
            return need(b) - need(a);
          });
          for (const car of candidates) {
            const difficulty = clueFor(car).difficulty;
            if (makes.has(car.make) || (balanced && quota[difficulty] === 0)) continue;
            picked.push(car); makes.add(car.make); if (balanced) quota[difficulty]--;
            if (solve(index + 1)) return true;
            picked.pop(); makes.delete(car.make); if (balanced) quota[difficulty]++;
          }
          return false;
        }
        if (solve(0)) return shuffled(picked, seed ^ 0x5F3759DF);
      }
    }
  }

  // Smaller future banks can lack a family/tier. Prefer new families and less-used
  // difficulties, relaxing only those constraints; makes remain unique.
  const categoryCounts = new Map<Category, number>();
  const difficulties = new Map<Difficulty, number>();
  const picked: Car[] = [], makes = new Set<string>();
  while (picked.length < 5) {
    const available = pool.filter(c => !makes.has(c.make));
    available.sort((a, b) => {
      const x = clueFor(a), y = clueFor(b);
      return (categoryCounts.get(x.category) ?? 0) - (categoryCounts.get(y.category) ?? 0) ||
        (difficulties.get(x.difficulty) ?? 0) - (difficulties.get(y.difficulty) ?? 0);
    });
    const car = available[0];
    if (!car) break;
    picked.push(car); makes.add(car.make);
    const clue = clueFor(car);
    categoryCounts.set(clue.category, (categoryCounts.get(clue.category) ?? 0) + 1);
    difficulties.set(clue.difficulty, (difficulties.get(clue.difficulty) ?? 0) + 1);
  }
  return picked;
}

export function shareText(day: number, rounds: Round[], url: string, practice = false, relaxed = false): string {
  const squares = rounds.map(r => r.score >= 80 ? '🟧' : r.score > 0 ? '🟨' : '⬛').join('');
  const label = relaxed ? 'Relaxed practice' : practice ? 'Practice' : `Nº ${day}`;
  return `In Detail · ${label}\n${squares} ${rounds.reduce((sum, r) => sum + r.score, 0)}/500\nName five models. ${relaxed ? 'No clock.' : 'Thirty seconds each.'}\n${url}`;
}
