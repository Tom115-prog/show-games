/**
 * Lightweight hash-based router for zero-build static hosting & GitHub Pages.
 * Routes:
 *   #/                  -> Hub View (all shows)
 *   #/<showId>          -> Show Lobby
 *   #/<showId>/<gameId> -> Active Minigame
 */

export function parseHashRoute(hash = window.location.hash) {
  const clean = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (!clean) {
    return { view: 'hub', showId: null, gameId: null };
  }
  const parts = clean.split('/').map((segment) => decodeURIComponent(segment));
  if (parts.length === 1) {
    return { view: 'show', showId: parts[0], gameId: null };
  }
  return { view: 'game', showId: parts[0], gameId: parts[1] };
}

export function navigateTo(path) {
  const target = path.startsWith('#') ? path : `#${path}`;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  window.location.hash = target;
}
