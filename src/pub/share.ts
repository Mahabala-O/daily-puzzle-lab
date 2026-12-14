/** Pub Argument share text: no car names, so nothing is spoiled. */
import type { RoundAnswer } from './types.ts';
import { answerScore, dayScore, formatScore } from './store.ts';

type Scored = Pick<RoundAnswer, 'correct'> & { score?: number };

/** 🟧 a full point, 🟨 a half, ⬛ nothing. */
export const square = (a: Scored): string => {
  const s = answerScore(a);
  return s >= 1 ? '🟧' : s > 0 ? '🟨' : '⬛';
};
export const squares = (answers: readonly Scored[]): string => answers.map(square).join('');

/** "Pub Argument #N · X/10" (half points as "7.5/10"), the row of ten squares, then the URL. */
export function shareText(day: number, answers: readonly Scored[], url?: string): string {
  const lines = [`Pub Argument #${day} · ${formatScore(dayScore({ answers }))}/${answers.length}`, squares(answers)];
  if (url) lines.push(url);
  return lines.join('\n');
}

/** A finished "Keep arguing" run. */
export function runShareText(streak: number, url?: string): string {
  const lines = [`Pub Argument · Keep arguing · ${streak} in a row`];
  if (url) lines.push(url);
  return lines.join('\n');
}
