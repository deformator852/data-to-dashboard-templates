// Light and dark theme. The system setting counts until the reader presses the button, then their choice is kept.
// The saved choice is applied by a small script in the page head, so that the page does not flash.
const root = document.documentElement;
const system = matchMedia('(prefers-color-scheme: dark)');

const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : system.matches);

/** `onChange` redraws what CSS cannot recolor, such as a canvas. */
export function setupTheme(button: HTMLElement, onChange: () => void) {
  const refresh = () => {
    button.textContent = isDark() ? 'Light theme' : 'Dark theme';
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
