/** Values from the sheet only ever become text nodes, never HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function select(label: string, options: { value: string; label: string }[], onChange: (value: string) => void, value = options[0].value) {
  const control = el('select', { onchange: () => onChange(control.value) });
  control.append(...options.map((o) => el('option', { value: o.value }, o.label)));
  control.value = value;
  return el('label', { className: 'filter' }, el('span', {}, label), control);
}
