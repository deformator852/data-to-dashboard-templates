// Keeps the chosen filters in the address, so that a link opens the same view.
// They are in the part after "#", which browsers do not send to the server.

export const readLink = () => new URLSearchParams(location.hash.slice(1));

/** The value from the link if it is one of the options. The sheet can change after the link was sent. */
export const fromLink = (link: URLSearchParams, key: string, options: string[], fallback: string) => {
  const value = link.get(key);
  return value !== null && options.includes(value) ? value : fallback;
};

/** `state` holds only what differs from the default view, so that the plain address stays short. */
export function writeLink(state: [key: string, value: string][]) {
  const hash = new URLSearchParams(state).toString();
  try {
    history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search);
  } catch {} // Safari limits how often the address may change
}

/** A link pasted into the address bar of the open page changes only the hash, and the browser does not reload by itself. */
export const followLinks = () => window.addEventListener('hashchange', () => location.reload());
