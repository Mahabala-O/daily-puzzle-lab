/** Pub Argument share text: no car names, so nothing is spoiled. */
import type { Answer } from './types.ts';

export const squares = (answers: readonly Pick<Answer, 'correct'>[]): string => answers.map((a) => (a.correct ? '🟧' : '⬛')).join('');

/** "Pub Argument #N · X/10", the row of ten squares, then the URL. */
export function shareText(day: number, answers: readonly Pick<Answer, 'correct'>[], url?: string): string {
  const score = answers.filter((a) => a.correct).length;
  const lines = [`Pub Argument #${day} · ${score}/${answers.length}`, squares(answers)];
  if (url) lines.push(url);
  return lines.join('\n');
}

/** A finished "Keep arguing" run. */
export function runShareText(streak: number, url?: string): string {
  const lines = [`Pub Argument · Keep arguing · ${streak} in a row`];
  if (url) lines.push(url);
  return lines.join('\n');
}
