import type { Progress, Round } from './game.ts';
/* Types only: the hub and the other games read In Detail's saves through this file,
   so it must not pull in the car catalogue. */
const PREFIX = 'in-detail:v1:';
const EPOCH = Date.UTC(2026, 11, 4);
export function dayNumber(now = new Date()): number {
  return Math.max(1, Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - EPOCH) / 86_400_000) + 1);
}
function read(key: string): unknown { try { return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null'); } catch { return null; } }
function write(key: string, value: unknown): boolean { try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; } catch { return false; } }

export const freshRound = (): Round => ({ guesses: [], wider: false, deadline: null, outcome: null, score: 0 });

function validRound(v: unknown): v is Round {
  if (!v || typeof v !== 'object') return false;
  const r = v as Round;
  return Array.isArray(r.guesses) && r.guesses.length <= 3 && r.guesses.every(g => typeof g === 'string') &&
    typeof r.wider === 'boolean' && (r.deadline === null || Number.isFinite(r.deadline)) &&
    [null, 'correct', 'missed', 'skipped', 'timeout'].includes(r.outcome) &&
    Number.isInteger(r.score) && r.score >= 0 && r.score <= 100 && (r.outcome === 'correct' || r.score === 0);
}
export function loadProgress(key: string, ids: string[], bankIds?: string[]): Progress {
  const value = read(key) as Progress | null;
  const savedIdsValid = value && Array.isArray(value.ids) && value.ids.length === 5 && new Set(value.ids).size === 5 &&
    value.ids.every(id => typeof id === 'string' && (bankIds ? bankIds.includes(id) : ids.includes(id)));
  if (value && savedIdsValid && (bankIds || JSON.stringify(value.ids) === JSON.stringify(ids)) && Array.isArray(value.rounds) && value.rounds.length === 5 &&
      value.rounds.every(validRound) && Number.isInteger(value.current) && value.current >= 0 && value.current <= 5 &&
      value.rounds.slice(0, value.current).every(r => r.outcome !== null) &&
      (value.answerMode === undefined || value.answerMode === 'make' || value.answerMode === 'model')) // Every game asks for the model. Saves from the short-lived make-only version keep
      // their cars and finished rounds, and carry on under the model rules.
      return { ...value, answerMode: 'model' };
  return { ids, rounds: Array.from({ length: 5 }, freshRound), current: 0, answerMode: 'model' };
}
/** First-ever visit: How to play starts open once, then remembers it has been seen (F32).
    A player who finished a daily set before the flag existed is not new, so it stays shut. */
export function firstVisit(): boolean {
  if (read('help-seen') === true) return false;
  write('help-seen', true);
  return loadStats().played === 0;
}
export const saveProgress = (key: string, p: Progress): boolean => write(key, p);
export function dailyProgress(n: number): Progress | null {
  const value = read(`day-${n}`) as Progress | null;
  return value && Array.isArray(value.rounds) && value.rounds.length === 5 && value.rounds.every(validRound) ? value : null;
}

export interface Stats {
  played: number; totalScore: number; correct: number; bestScore: number;
  streak: number; bestStreak: number; lastDay: number; distribution: number[];
}
export function loadStats(): Stats {
  const v = read('stats') as Stats | null;
  const fields = ['played', 'totalScore', 'correct', 'bestScore', 'streak', 'bestStreak', 'lastDay'] as const;
  if (v && fields.every(k => Number.isInteger(v[k]) && v[k] >= 0) && Array.isArray(v.distribution) && v.distribution.length === 6 && v.distribution.every(n => Number.isInteger(n) && n >= 0)) return v;
  return { played: 0, totalScore: 0, correct: 0, bestScore: 0, streak: 0, bestStreak: 0, lastDay: 0, distribution: [0, 0, 0, 0, 0, 0] };
}
export function recordFinish(day: number, rounds: Round[]): void {
  if (rounds.length !== 5 || rounds.some(r => !r.outcome)) return;
  const stats = loadStats();
  if (stats.lastDay >= day) return;
  const score = rounds.reduce((sum, r) => sum + r.score, 0);
  const correct = rounds.filter(r => r.outcome === 'correct').length;
  stats.played++; stats.totalScore += score; stats.correct += correct;
  stats.bestScore = Math.max(stats.bestScore, score);
  stats.streak = stats.lastDay === day - 1 ? stats.streak + 1 : 1;
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  stats.lastDay = day; stats.distribution[correct]++;
  write('stats', stats);
}
