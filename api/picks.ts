/**
 * Anonymous answer counts for How Early?
 *
 *   GET  /api/picks?day=12&round=keys          -> { players, counts }
 *   POST /api/picks { day, round, picks: [] }  -> counts this player, then the same
 *
 * `counts` maps answer ids to how many players picked them; `players` is how
 * many finished rounds were sent. Nothing about the player is stored.
 *
 * Storage is Upstash Redis over its REST API, configured by connecting
 * "Upstash for Redis" to the Vercel project (KV_REST_API_URL / KV_REST_API_TOKEN,
 * or UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN). Without it every
 * request answers 503 and the game simply hides the numbers.
 */

export interface Store {
  /** Add 1 to each field. Returns false (and adds nothing) once the hash holds `cap` fields. */
  increment(key: string, fields: string[], cap: number): Promise<boolean>;
  read(key: string): Promise<Record<string, number>>;
}

export interface Tally {
  players: number;
  counts: Record<string, number>;
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_ID = 48;
const MAX_PICKS = 3;
/** Bounds how many distinct fields junk requests could add to one day's hash. */
const FIELD_CAP = 250;
const TTL_SECONDS = 400 * 24 * 3600;
const PLAYERS = '_players';

const isId = (v: unknown): v is string => typeof v === 'string' && v.length <= MAX_ID && ID.test(v);

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra },
  });
}

function keyFor(day: unknown, round: unknown): string | null {
  const d = typeof day === 'string' && /^\d+$/.test(day) ? Number(day) : day;
  if (typeof d !== 'number' || !Number.isInteger(d) || d < 1 || d > 100_000 || !isId(round)) return null;
  return `how-early:v2:${d}:${round}`;
}

function toTally(raw: Record<string, number>): Tally {
  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) if (k !== PLAYERS) counts[k] = v;
  return { players: raw[PLAYERS] ?? 0, counts };
}

export async function handle(request: Request, store: Store | null): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return json({ error: 'method-not-allowed' }, 405, { allow: 'GET, POST' });
  }
  if (!store) return json({ error: 'stats-not-configured' }, 503);

  try {
    if (request.method === 'GET') {
      const url = new URL(request.url);
      const key = keyFor(url.searchParams.get('day'), url.searchParams.get('round'));
      if (!key) return json({ error: 'bad-request' }, 400);
      return json(toTally(await store.read(key)));
    }

    let body: { day?: unknown; round?: unknown; picks?: unknown };
    try {
      body = await request.json();
    } catch {
      return json({ error: 'bad-json' }, 400);
    }
    const key = keyFor(body?.day, body?.round);
    const list = body?.picks;
    const valid =
      Array.isArray(list) && list.length <= MAX_PICKS && list.every(isId) && new Set(list).size === list.length;
    if (!key || !valid) return json({ error: 'bad-request' }, 400);

    if (!(await store.increment(key, [PLAYERS, ...list], FIELD_CAP))) return json({ error: 'full' }, 429);
    return json(toTally(await store.read(key)));
  } catch {
    return json({ error: 'stats-unavailable' }, 502);
  }
}

/** Upstash Redis via its REST pipeline endpoint; no SDK needed. */
export function upstashStore(baseUrl: string, token: string): Store {
  async function pipeline(commands: (string | number)[][]): Promise<unknown[]> {
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/pipeline`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(commands),
    });
    if (!res.ok) throw new Error(`upstash ${res.status}`);
    const out = (await res.json()) as { result?: unknown; error?: string }[];
    const failed = out.find((r) => r.error);
    if (failed) throw new Error(failed.error);
    return out.map((r) => r.result);
  }

  return {
    async increment(key, fields, cap) {
      const [size] = await pipeline([['HLEN', key]]);
      if (Number(size) >= cap) return false;
      await pipeline([...fields.map((f) => ['HINCRBY', key, f, 1]), ['EXPIRE', key, TTL_SECONDS]]);
      return true;
    },
    async read(key) {
      const [flat] = await pipeline([['HGETALL', key]]);
      const out: Record<string, number> = {};
      const items = Array.isArray(flat) ? flat : [];
      for (let i = 0; i + 1 < items.length; i += 2) out[String(items[i])] = Number(items[i + 1]) || 0;
      return out;
    },
  };
}

/** In-memory store for the dev server and tests. */
export function memoryStore(): Store {
  const data = new Map<string, Map<string, number>>();
  return {
    async increment(key, fields, cap) {
      const hash = data.get(key) ?? new Map<string, number>();
      if (hash.size >= cap) return false;
      for (const f of fields) hash.set(f, (hash.get(f) ?? 0) + 1);
      data.set(key, hash);
      return true;
    },
    async read(key) {
      return Object.fromEntries(data.get(key) ?? []);
    },
  };
}

function storeFromEnv(): Store | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? upstashStore(url, token) : null;
}

export function GET(request: Request): Promise<Response> {
  return handle(request, storeFromEnv());
}

export function POST(request: Request): Promise<Response> {
  return handle(request, storeFromEnv());
}
