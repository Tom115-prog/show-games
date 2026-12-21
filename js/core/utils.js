/**
 * Shared pure utility helpers.
 */

/**
 * Safely strips HTML tags from untrusted strings (e.g., TVMaze episode summaries)
 * without inserting them into the live document DOM.
 */
export function stripHtml(html) {
  if (!html || typeof html !== 'string') return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Escapes HTML special characters for safe interpolation inside template strings.
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Upgrades http:// URLs from external APIs to https:// to avoid mixed content on GitHub Pages.
 */
export function normalizeHttps(url) {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('http://')) {
    return 'https://' + url.slice(7);
  }
  return url;
}

/**
 * Normalizes an episode title for duplicate/collision comparisons.
 */
export function normalizeTitle(title) {
  return String(title ?? '')
    .toLowerCase()
    .replace(/\(\s*\d+\s*\)\s*$/g, '')
    .replace(/part\s+\d+$/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Returns a shuffled copy of an array using Fisher-Yates.
 */
export function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Formats season and episode numbers as "S04 · E12".
 */
export function formatEpisodeCode(season, number) {
  const s = String(season ?? 0).padStart(2, '0');
  const e = String(number ?? 0).padStart(2, '0');
  return `S${s} · E${e}`;
}

/**
 * Extracts the 4-digit release year from an ISO airdate string ("1994-09-22").
 */
export function extractYear(airdate) {
  if (!airdate || typeof airdate !== 'string') return '';
  const match = airdate.match(/^(\d{4})/);
  return match ? match[1] : '';
}

/**
 * Truncates text gently at a word boundary.
 */
export function truncateText(text, maxLength = 220) {
  const clean = String(text ?? '').trim();
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced) + '…';
}
