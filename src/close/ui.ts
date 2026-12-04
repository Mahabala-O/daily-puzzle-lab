import type { Child } from '../dom.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** SVG element builder; numbers are written as attribute strings. */
export function s<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: { [k: string]: string | number | undefined } = {},
  ...children: (Child | SVGElement)[]
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, String(v));
  for (const c of children) if (c !== null && c !== false && c !== undefined) el.append(typeof c === 'number' ? String(c) : c);
  return el;
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Run `frame(t)` for t from 0 to 1 over `ms`; jumps to the end with reduced motion. */
export function tween(ms: number, frame: (t: number) => void, ease = easeInOut): Promise<void> {
  if (reducedMotion() || ms <= 0) {
    frame(1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      frame(ease(t));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

export const wait = (ms: number) => (reducedMotion() ? Promise.resolve() : new Promise<void>((r) => setTimeout(r, ms)));

/** Pointer position in the SVG's own coordinates. */
export function svgPoint(svg: SVGSVGElement, e: PointerEvent): [number, number] {
  const m = svg.getScreenCTM();
  if (!m) return [0, 0];
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return [p.x, p.y];
}

/**
 * Drag anywhere on `area` (mouse, pen or touch): calls `move` with SVG
 * coordinates on press and while dragging. Returns a function that stops it.
 */
export function dragOn(svg: SVGSVGElement, area: Element, move: (x: number, y: number) => void): () => void {
  let active = -1;
  const down = (e: Event) => {
    const pe = e as PointerEvent;
    if (pe.button > 0) return;
    active = pe.pointerId;
    (area as Element).setPointerCapture?.(pe.pointerId);
    pe.preventDefault();
    move(...svgPoint(svg, pe));
  };
  const drag = (e: Event) => {
    const pe = e as PointerEvent;
    if (pe.pointerId === active) move(...svgPoint(svg, pe));
  };
  const up = (e: Event) => {
    if ((e as PointerEvent).pointerId === active) active = -1;
  };
  area.addEventListener('pointerdown', down);
  area.addEventListener('pointermove', drag);
  area.addEventListener('pointerup', up);
  area.addEventListener('pointercancel', up);
  return () => {
    area.removeEventListener('pointerdown', down);
    area.removeEventListener('pointermove', drag);
    area.removeEventListener('pointerup', up);
    area.removeEventListener('pointercancel', up);
  };
}

/** Draw a ruler along y from x0, with ticks every 10 and labels every 100. */
export function ruler(x0: number, y: number, length: number): SVGGElement {
  const g = s('g', { class: 'ruler', 'aria-hidden': 'true' });
  g.append(s('line', { class: 'tick', x1: x0, x2: x0 + length, y1: y, y2: y }));
  for (let x = 0; x <= length; x += 10) {
    const big = x % 100 === 0, mid = x % 50 === 0;
    g.append(s('line', { class: 'tick', x1: x0 + x, x2: x0 + x, y1: y, y2: y - (big ? 12 : mid ? 8 : 4) }));
    if (big) g.append(s('text', { class: 'tick-label', x: x0 + x, y: y + 15, 'text-anchor': 'middle' }, x));
  }
  return g;
}

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
