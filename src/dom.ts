export type Child = Node | string | number | null | false | undefined;

/** Tiny element builder. Text always goes in as text, never as HTML. */
export function h(tag: string, props: Record<string, string | boolean> = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false) continue;
    if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c !== null && c !== false && c !== undefined) el.append(typeof c === 'number' ? String(c) : c);
  return el;
}
