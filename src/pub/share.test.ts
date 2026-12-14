import { describe, expect, it } from 'vitest';
import { runShareText, shareText, squares } from './share.ts';

const answers = [true, true, false, true, true, true, false, true, true, true].map((correct) => ({ pick: 0 as const, correct }));

describe('share text', () => {
  it('has the title, ten squares and the URL', () => {
    expect(shareText(3, answers, 'https://x.test/pub-argument/')).toBe('Pub Argument #3 · 8/10\n🟧🟧⬛🟧🟧🟧⬛🟧🟧🟧\nhttps://x.test/pub-argument/');
    expect(shareText(1, answers)).toBe('Pub Argument #1 · 8/10\n🟧🟧⬛🟧🟧🟧⬛🟧🟧🟧');
    expect([...squares(answers)]).toHaveLength(10);
  });
  it('handles all wrong', () => {
    expect(shareText(12, answers.map(() => ({ correct: false })))).toBe('Pub Argument #12 · 0/10\n⬛⬛⬛⬛⬛⬛⬛⬛⬛⬛');
  });
  it('shares a run', () => {
    expect(runShareText(14, 'https://x.test/pub-argument/')).toBe('Pub Argument · Keep arguing · 14 in a row\nhttps://x.test/pub-argument/');
  });
});
