import { describe, expect, it } from 'vitest';
import { judge, normalize } from './match.ts';
import { ROUNDS } from './rounds.ts';

describe('round bank', () => {
  it('has unique answers', () => {
    const answers = ROUNDS.map((r) => normalize(r.answer));
    expect(new Set(answers).size).toBe(answers.length);
  });
  it.each(ROUNDS.map((r) => [r.answer, r] as const))('%s is well formed', (_, r) => {
    expect(r.clues).toHaveLength(5);
    for (const c of r.clues) expect(c.trim().length).toBeGreaterThan(0);
    for (const a of r.accept) expect(judge(r, a).kind).toBe('correct');
    for (const n of r.near) for (const g of n.guesses) expect(judge(r, g).kind).toBe('near');
  });
  it.each(ROUNDS.map((r) => [r.answer, r] as const))('%s does not give the answer away in early clues', (_, r) => {
    const answerWords = r.accept.map(normalize).filter((a) => a.length > 2);
    for (const clue of r.clues.slice(0, 3)) {
      const text = normalize(clue);
      for (const a of answerWords) expect(text.includes(a), `"${clue}" contains "${a}"`).toBe(false);
    }
  });
});
