// Light and dark theme. The system setting counts until the reader presses the button, then their choice is kept.
// The saved choice is applied by a small script in the page head, so that the page does not flash.
const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');

const icon = (shapes: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`;
const SUN = icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
const MOON = icon('<path d="M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11Z"/>');

const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : system.matches);

/** The icon shows the theme that the button turns on. `onChange` redraws what CSS cannot recolor, such as a canvas. */
export function setupTheme(button: HTMLElement, onChange: () => void) {
  const refresh = () => {
    const label = isDark() ? 'Switch to light theme' : 'Switch to dark theme';
    button.innerHTML = isDark() ? SUN : MOON;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.hidden = false;
    onChange();
  };
  button.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch {} // storage can be blocked, the button still works
    refresh();
  });
  system.addEventListener('change', refresh);
  refresh();
}

let probe: HTMLElement | undefined;

/** The current value of a color token. A token can hold light-dark(), which only resolves in a real color property. */
export function color(token: string): string {
  if (!probe) {
    probe = document.createElement('span');
    probe.hidden = true;
    document.body.append(probe);
  }
  probe.style.color = `var(${token})`;
  return getComputedStyle(probe).color;
}
