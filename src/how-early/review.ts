import { h } from '../dom.ts';
import { CLUE_COUNT } from './game.ts';
import { ROUNDS, TIERS, TIER_MULTIPLIER } from './rounds.ts';

/** `?all`: every round with every clue and answer open, for checking clue order and tiers. */
export function renderReview(root: HTMLElement): void {
  document.title = 'How Early? · all rounds';
  const items = ROUNDS.map((r, i) =>
    h(
      'article',
      { class: 'review-round' },
      h('h2', {}, h('span', {}, String(i + 1).padStart(2, '0')), r.category),
      h('ol', {}, ...r.clues.map((c, j) => h('li', {}, h('b', {}, String(CLUE_COUNT - j)), c))),
      ...TIERS.map((tier) => {
        const answers = r.answers.filter((a) => a.tier === tier);
        return h(
          'p',
          {},
          h('em', {}, `${tier} ×${TIER_MULTIPLIER[tier]} (${answers.length}): `),
          answers.map((a) => (a.aliases?.length ? `${a.label} (${a.aliases.join(', ')})` : a.label)).join(' · '),
        );
      }),
      r.near.length ? h('p', {}, h('em', {}, 'Near misses: '), r.near.map((n) => n.guesses.join('/')).join(' · ')) : null,
      h('p', {}, h('em', {}, 'Unlisted guesses: '), r.rule ? 'checked by a rule' : 'always a miss', r.plurals ? ' · plurals match' : ''),
      h('a', { href: `?r=${i + 1}` }, 'Play this round →'),
    ),
  );
  root.append(
    h('a', { class: 'crumb', href: './' }, '← Today’s round'),
    h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('h1', {}, h('span', { class: 'dot', 'aria-hidden': 'true' }), 'How Early? · all rounds'),
        h('span', { class: 'no' }, `${ROUNDS.length} rounds · spoilers ahead`))),
    ...items,
  );
}
