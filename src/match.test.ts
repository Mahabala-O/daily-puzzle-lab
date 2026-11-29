import { describe, expect, it } from 'vitest';
import { judge, levenshtein, normalize } from './match.ts';
import { ROUNDS } from './rounds.ts';

const byAnswer = (a: string) => ROUNDS.find((r) => r.answer === a)!;

describe('normalize', () => {
  it('ignores case, punctuation, spacing and leading articles', () => {
    expect(normalize("  The Rubik's Cube! ")).toBe('rubikscube');
    expect(normalize('Ctrl + Z')).toBe('ctrlz');
    expect(normalize('control z')).toBe('ctrlz');
    expect(normalize('⌘Z')).toBe('cmdz');
    expect(normalize('π')).toBe('pi');
    expect(normalize('Bashō')).toBe('basho');
  });
  it('spells out lone punctuation marks', () => {
    expect(normalize(';')).toBe('semicolon');
    expect(normalize(' : ')).toBe('colon');
  });
  it('keeps a lone article as a word', () => {
    expect(normalize('a')).toBe('a');
  });
});

describe('levenshtein', () => {
  it('counts edits', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('same', 'same')).toBe(0);
  });
});

describe('judge', () => {
  it('accepts listed answers in any format', () => {
    expect(judge(byAnswer('Undo'), 'CTRL+Z')).toEqual({ kind: 'correct', typo: false });
    expect(judge(byAnswer('Pi'), '3.14')).toEqual({ kind: 'correct', typo: false });
    expect(judge(byAnswer('Semicolon'), ';')).toEqual({ kind: 'correct', typo: false });
    expect(judge(byAnswer('The letter E'), 'the letter e')).toEqual({ kind: 'correct', typo: false });
  });
  it('forgives small typos in longer answers', () => {
    expect(judge(byAnswer('Onomatopoeia'), 'onomatopeia')).toEqual({ kind: 'correct', typo: true });
    expect(judge(byAnswer('Palindrome'), 'palindrom')).toEqual({ kind: 'correct', typo: true });
  });
  it('does not forgive typos in short answers', () => {
    expect(judge(byAnswer('Pi'), 'po').kind).toBe('wrong');
    expect(judge(byAnswer('Undo'), 'undp').kind).toBe('wrong');
  });
  it('prefers a near miss over typo forgiveness', () => {
    const v = judge(byAnswer('Semicolon'), 'colon');
    expect(v.kind).toBe('near');
  });
  it('returns the custom near-miss reply', () => {
    expect(judge(byAnswer('Undo'), 'Redo')).toEqual({ kind: 'near', reply: 'Right family, wrong direction. That is its sibling.' });
  });
  it('treats blank input as empty', () => {
    expect(judge(byAnswer('Undo'), '   ').kind).toBe('empty');
    expect(judge(byAnswer('Undo'), '!!!').kind).toBe('empty');
  });
});
