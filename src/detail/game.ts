export interface Car {
  id: string;
  make: string;
  model: string;
  aliases: string[];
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
export const normalise = (s: string): string => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIASES: Record<string, string[]> = {
  'Volkswagen': ['VW'], 'Mercedes-Benz': ['Mercedes', 'Merc', 'Benz'],
  'Chevrolet': ['Chevy'], 'Land Rover': ['Range Rover'], 'Rolls-Royce': ['Rolls Royce', 'Rolls'],
  'Alfa Romeo': ['Alfa'], 'Aston Martin': ['Aston'], 'Citroën': ['Citroen'],
};
const names = (make: string) => [make, ...(ALIASES[make] ?? [])].map(normalise);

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
export interface Progress { ids: string[]; rounds: Round[]; current: number }
export const freshRound = (): Round => ({ guesses: [], wider: false, deadline: null, outcome: null, score: 0 });
export const availablePoints = (r: Round): number => Math.max(20, 100 - r.guesses.length * 30 - Number(r.wider) * 20);
export const remainingMs = (r: Round, now = Date.now()): number => r.deadline === null ? ROUND_MS : Math.max(0, r.deadline - now);

export function startRound(r: Round, now = Date.now()): void { if (!r.outcome && r.deadline === null) r.deadline = now + ROUND_MS; }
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

function random(seed: number): () => number {
  let n = seed >>> 0;
  return () => { n += 0x6D2B79F5; let t = Math.imul(n ^ n >>> 15, 1 | n); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/** Fixed bank order plus a seeded shuffle makes each day's set reproducible. */
export function selectCars(bank: Car[], seed: number): Car[] {
  const rand = random(seed);
  const pool = [...bank];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const picked: Car[] = [];
  const used = new Set<string>();
  for (const car of pool) if (!used.has(car.make)) { picked.push(car); used.add(car.make); if (picked.length === 5) break; }
  return picked;
}

export function shareText(day: number, rounds: Round[], url: string, practice = false): string {
  const squares = rounds.map(r => r.score >= 80 ? '🟧' : r.score > 0 ? '🟨' : '⬛').join('');
  return `In Detail · ${practice ? 'Practice' : `Nº ${day}`}\n${squares} ${rounds.reduce((sum, r) => sum + r.score, 0)}/500\nFive car details. Thirty seconds each.\n${url}`;
}
