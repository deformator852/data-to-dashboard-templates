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

/** Marks a table that has more columns to the right, so that CSS can show it. `onChange` tells if it scrolls at all. */
export function watchOverflow(box: HTMLElement, onChange: (scrolls: boolean) => void = () => {}) {
  const check = () => {
    box.toggleAttribute('data-more', box.scrollLeft + box.clientWidth < box.scrollWidth - 1);
    onChange(box.scrollWidth > box.clientWidth + 1);
  };
  box.addEventListener('scroll', check, { passive: true });
  const observer = new ResizeObserver(check);
  observer.observe(box);
  observer.observe(box.firstElementChild!);
}
