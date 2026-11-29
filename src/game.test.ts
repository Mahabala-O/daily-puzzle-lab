import { describe, expect, it } from 'vitest';
import { finalScore, guess, newGame, pointsInPlay, reveal, shareText } from './game.ts';
import { ROUNDS } from './rounds.ts';

const undo = ROUNDS.find((r) => r.answer === 'Undo')!;

describe('scoring', () => {
  it('starts with one clue and five points', () => {
    const s = newGame();
    expect(s.revealed).toBe(1);
    expect(pointsInPlay(s)).toBe(5);
  });
  it('costs a point per revealed clue and stops at five', () => {
    let s = newGame();
    for (let i = 0; i < 10; i++) s = reveal(s);
    expect(s.revealed).toBe(5);
    expect(pointsInPlay(s)).toBe(1);
  });
  it('wins with the points in play', () => {
    const r = guess(reveal(newGame()), undo, 'undo');
    expect(r.event).toBe('correct');
    expect(r.state.status).toBe('won');
    expect(finalScore(r.state)).toBe(4);
  });
});

describe('wrong guesses', () => {
  it('open the next clue and record the reply', () => {
    const r = guess(newGame(), undo, 'redo');
    expect(r.event).toBe('near');
    expect(r.state.revealed).toBe(2);
    expect(r.state.guesses[0]).toMatchObject({ text: 'redo', atClue: 0, result: 'near' });
  });
  it('get a generic reply when not a listed near miss', () => {
    const r = guess(newGame(), undo, 'banana');
    expect(r.event).toBe('wrong');
    expect(r.state.guesses[0].reply).toBeTruthy();
  });
  it('lose the round when all clues are showing', () => {
    let s = newGame();
    for (let i = 0; i < 4; i++) s = reveal(s);
    const r = guess(s, undo, 'banana');
    expect(r.state.status).toBe('lost');
    expect(finalScore(r.state)).toBe(0);
  });
  it('ignore repeats without costing a clue', () => {
    const first = guess(newGame(), undo, 'banana').state;
    const again = guess(first, undo, 'Banana!');
    expect(again.event).toBe('repeat');
    expect(again.state).toBe(first);
  });
});

describe('shareText', () => {
  it('marks misses, opened clues, the solve and unused clues', () => {
    let s = guess(newGame(), undo, 'redo').state; // miss at clue 1
    s = reveal(s); // clue 3 open
    s = guess(s, undo, 'undo').state; // solve at clue 3
    expect(shareText(s, 'Nº 7')).toBe('How Early? Nº 7: got it on clue 3 · 3/5\n🟥⬛🟩⬜⬜');
  });
});
