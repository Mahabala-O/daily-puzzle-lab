/** Fonts and base styles shared by the hub and every game, plus the page frame they all wear. */
import '@fontsource/inter-tight/500.css';
import '@fontsource/inter-tight/700.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import './lab.css';
import { h, type Child } from './dom.ts';

/* The page frame, taken from In Detail: a two-link nav, the title with its
   date line and running total, an underlined round strip, and a quiet footer.
   Each page keeps its own puzzle inside it. */

/** "14 December", the date style every page uses under its title. */
export function frameDate(date: Date = new Date(), weekday = false): string {
  return date.toLocaleDateString('en-GB', weekday ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long' });
}

/** Top links: back to the hub on the left, the stats page on the right. Either can be left out. */
export function frameNav(links: { home?: string; stats?: string }): HTMLElement {
  return h('nav', { class: 'frame-nav', 'aria-label': 'Puzzle navigation' },
    links.home ? h('a', { href: links.home }, 'All puzzles') : h('span'),
    links.stats ? h('a', { href: links.stats }, 'Your stats') : null);
}

/** Title with the orange dot, a date line under it, and an optional running total on the right. */
export function frameHeader(title: string, date: Child, total?: HTMLElement): HTMLElement {
  return h('header', { class: 'top frame-top' },
    h('div', { class: 'brand' },
      h('h1', {}, h('span', { class: 'dot', 'aria-hidden': 'true' }), title),
      h('p', { class: 'frame-date' }, date)),
    total ?? null);
}

/** The running total: a big number and a small unit under it. */
export function frameTotal(value: HTMLElement, unit: string, label: string): HTMLElement {
  return h('div', { class: 'total', role: 'group', 'aria-label': label }, value, h('small', {}, unit));
}

/** Underlined round strip. Items use the classes current, finished and solved. */
export function frameRounds(label: string): HTMLElement {
  return h('ol', { class: 'frame-rounds', 'aria-label': label });
}

/** Footer: the page's one-line tagline and a way home. */
export function frameFooter(tagline: Child, home: string | null = '../'): HTMLElement {
  return h('footer', { class: 'foot' }, h('span', {}, tagline), home ? h('a', { href: home }, 'Squint') : null);
}

/**
 * Arm-then-confirm for actions that can't be undone (How Early's Give up,
 * In Detail's Skip). The first press only arms; a second press within `ms`
 * confirms. Waiting, or any other input (call `disarm`), puts it back.
 */
export function armedConfirm(onArmChange: (armed: boolean) => void, ms = 3000) {
  let armed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const set = (next: boolean) => {
    clearTimeout(timer);
    if (next) timer = setTimeout(() => set(false), ms);
    if (armed !== next) { armed = next; onArmChange(next); }
  };
  return {
    /** Returns true when this press confirms the action. */
    press(): boolean {
      if (armed) { set(false); return true; }
      set(true);
      return false;
    },
    disarm: () => set(false),
    get armed() { return armed; },
  };
}
