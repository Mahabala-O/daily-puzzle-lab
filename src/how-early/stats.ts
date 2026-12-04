/** Client for the shared answer counts (api/picks.ts). Every failure resolves to null. */
export interface Tally {
  players: number;
  counts: Record<string, number>;
}

const ENDPOINT = '/api/picks';

function isTally(v: unknown): v is Tally {
  const t = v as Tally;
  return !!t && typeof t.players === 'number' && !!t.counts && typeof t.counts === 'object';
}

async function call(url: string, init?: RequestInit): Promise<Tally | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    return isTally(data) ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function loadTally(day: number, round: string): Promise<Tally | null> {
  return call(`${ENDPOINT}?day=${day}&round=${encodeURIComponent(round)}`);
}

export function sendPicks(day: number, round: string, picks: string[]): Promise<Tally | null> {
  return call(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ day, round, picks }),
  });
}
