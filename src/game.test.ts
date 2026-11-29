import { describe, expect, it } from 'vitest';
import { clueValue, finish, guess, newGame, picks, reveal, shareText, totalScore } from './game.ts';
import { ROUNDS } from './rounds.ts';

const keys = ROUNDS.find((r) => r.id === 'keys')!;

describe('scoring', () => {
  it('starts with one clue worth five', () => {
    expect(newGame().revealed).toBe(1);
    expect(clueValue(newGame())).toBe(5);
  });
  it('scores clue value × rarity', () => {
    let s = guess(newGame(), keys, 'Florida').state; // rare ×3 at clue 1
    s = reveal(s);
    s = guess(s, keys, 'typewriter').state; // uncommon ×2 at clue 2
    expect(picks(s).map((p) => p.points)).toEqual([15, 8]);
    expect(totalScore(s)).toBe(23);
  });
  it('ends after three picks', () => {
    let s = newGame();
    for (const g of ['piano', 'car', 'door']) s = guess(s, keys, g).state;
    expect(s.status).toBe('done');
    expect(totalScore(s)).toBe(15);
  });
  it('can bank early', () => {
    const s = finish(guess(newGame(), keys, 'piano').state);
    expect(s.status).toBe('done');
    expect(totalScore(s)).toBe(5);
  });
});

describe('guesses', () => {
  it('a miss opens the next clue and keeps the reply', () => {
    const r = guess(newGame(), keys, 'xylophone');
    expect(r.outcome.type).toBe('miss');
    expect(r.state.revealed).toBe(2);
    expect(r.state.log[0]).toMatchObject({ kind: 'near', reply: 'Those are bars, not keys.' });
  });
  it('a miss with every clue open ends the round', () => {
    let s = newGame();
    for (let i = 0; i < 4; i++) s = reveal(s);
    expect(guess(s, keys, 'banana').state.status).toBe('done');
  });
  it('a close spelling asks first, then counts once accepted', () => {
    const asked = guess(newGame(), keys, 'keybord');
    expect(asked.outcome).toMatchObject({ type: 'suggest', answer: { id: 'keyboard' } });
    expect(asked.state).toEqual(newGame());
    const used = guess(newGame(), keys, 'keybord', { acceptId: 'keyboard' });
    expect(used.outcome.type).toBe('pick');
    expect(picks(used.state)[0]).toMatchObject({ answerId: 'keyboard', points: 5 });
  });
  it('turning a suggestion down judges the text as typed', () => {
    expect(guess(newGame(), keys, 'keybord', { literal: true }).outcome.type).toBe('miss');
  });
  it('a rule fit costs nothing', () => {
    const palindromes = ROUNDS.find((r) => r.id === 'palindromes')!;
    const r = guess(newGame(), palindromes, 'rotavator');
    expect(r.outcome.type).toBe('fits');
    expect(r.state.revealed).toBe(1);
  });
  it('the same answer cannot be picked twice, even via an alias', () => {
    const s = guess(newGame(), keys, 'computer').state;
    expect(guess(s, keys, 'laptop').outcome).toEqual({ type: 'repeat', message: 'You already have Computer.' });
  });
  it('repeating a miss is free', () => {
    const s = guess(newGame(), keys, 'banana').state;
    const again = guess(s, keys, 'Banana!');
    expect(again.outcome.type).toBe('repeat');
    expect(again.state).toBe(s);
  });
});

describe('shareText', () => {
  it('lists rarity and clue for each pick without naming answers', () => {
    let s = guess(newGame(), keys, 'Florida').state;
    s = guess(s, keys, 'banana').state;
    s = guess(s, keys, 'piano').state;
    s = finish(s);
    const text = shareText(s, keys, 'Nº 7', 'https://example.test/');
    expect(text).toBe('How Early? Nº 7 · 19 pts\n🟥 rare on clue 1\n⬜ common on clue 2\nhttps://example.test/');
    expect(text).not.toMatch(/florida|piano/i);
  });
});
