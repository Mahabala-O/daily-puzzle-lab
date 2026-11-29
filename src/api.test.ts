import { describe, expect, it } from 'vitest';
import { handle, memoryStore, upstashStore } from '../api/picks.ts';

const post = (body: unknown) =>
  new Request('http://x/api/picks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const get = (qs: string) => new Request(`http://x/api/picks?${qs}`);

describe('api/picks', () => {
  it('says so when storage is not configured', async () => {
    expect((await handle(get('day=1&round=keys'), null)).status).toBe(503);
  });

  it('counts players and picks per day and round', async () => {
    const store = memoryStore();
    await handle(post({ day: 3, round: 'keys', picks: ['piano', 'florida'] }), store);
    const res = await handle(post({ day: 3, round: 'keys', picks: ['piano'] }), store);
    expect(await res.json()).toEqual({ players: 2, counts: { piano: 2, florida: 1 } });
    expect(await (await handle(get('day=3&round=keys'), store)).json()).toEqual({ players: 2, counts: { piano: 2, florida: 1 } });
    expect(await (await handle(get('day=4&round=keys'), store)).json()).toEqual({ players: 0, counts: {} });
  });

  it('counts a player with no picks', async () => {
    const store = memoryStore();
    expect(await (await handle(post({ day: 1, round: 'keys', picks: [] }), store)).json()).toEqual({ players: 1, counts: {} });
  });

  it.each([
    ['bad day', { day: 0, round: 'keys', picks: [] }],
    ['bad round', { day: 1, round: '../etc', picks: [] }],
    ['too many picks', { day: 1, round: 'keys', picks: ['a', 'b', 'c', 'd'] }],
    ['duplicate picks', { day: 1, round: 'keys', picks: ['a', 'a'] }],
    ['bad pick id', { day: 1, round: 'keys', picks: ['_players'] }],
  ])('rejects %s', async (_, body) => {
    expect((await handle(post(body), memoryStore())).status).toBe(400);
  });

  it('rejects other methods', async () => {
    expect((await handle(new Request('http://x/api/picks', { method: 'DELETE' }), memoryStore())).status).toBe(405);
  });

  it('stops growing once a day has too many distinct fields', async () => {
    const store = memoryStore();
    for (let i = 0; i < 100; i++) await handle(post({ day: 1, round: 'keys', picks: [`a${i}`, `b${i}`, `c${i}`] }), store);
    expect((await handle(post({ day: 1, round: 'keys', picks: ['z1'] }), store)).status).toBe(429);
  });

  it('talks to Upstash through its REST pipeline', async () => {
    const calls: unknown[] = [];
    const realFetch = globalThis.fetch;
    const hash: Record<string, number> = {};
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      const commands = JSON.parse(String(init.body)) as (string | number)[][];
      calls.push(commands);
      const results = commands.map(([cmd, , field]) => {
        if (cmd === 'HLEN') return { result: Object.keys(hash).length };
        if (cmd === 'HINCRBY') return { result: (hash[String(field)] = (hash[String(field)] ?? 0) + 1) };
        if (cmd === 'HGETALL') return { result: Object.entries(hash).flat().map(String) };
        return { result: 1 };
      });
      return new Response(JSON.stringify(results));
    }) as typeof fetch;
    try {
      const store = upstashStore('https://redis.example/', 'token');
      const res = await handle(post({ day: 2, round: 'keys', picks: ['map'] }), store);
      expect(await res.json()).toEqual({ players: 1, counts: { map: 1 } });
      expect(calls[1]).toContainEqual(['HINCRBY', 'how-early:v2:2:keys', 'map', 1]);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
