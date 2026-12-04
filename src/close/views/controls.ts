import { h } from '../../dom.ts';

/** A labelled number display for the side panel. */
export function readout(label: string, value: string): { el: HTMLElement; value: HTMLElement } {
  const v = h('output', { class: 'readout-value', 'aria-live': 'polite' }, value);
  return { el: h('div', { class: 'readout' }, h('span', { class: 'readout-label' }, label), v), value: v };
}

/** Fine adjustment buttons, for when a slider is too coarse. */
export function stepper(onDelta: (d: number) => void, unit = ''): HTMLElement {
  const btn = (d: number, text: string, label: string) => {
    const b = h('button', { type: 'button', class: 'step', 'aria-label': label }, text);
    b.addEventListener('click', () => onDelta(d));
    return b;
  };
  return h('div', { class: 'steps' },
    btn(-5, '−5', `5${unit} less`), btn(-1, '−1', `1${unit} less`), btn(1, '+1', `1${unit} more`), btn(5, '+5', `5${unit} more`));
}

/** The panel's main action. It disables itself once pressed. */
export function lockButton(onClick: () => void, text = 'Lock it in'): HTMLButtonElement {
  const b = h('button', { type: 'button', class: 'primary' }, text) as HTMLButtonElement;
  b.addEventListener('click', () => {
    if (b.disabled) return;
    b.disabled = true;
    onClick();
  });
  return b;
}
