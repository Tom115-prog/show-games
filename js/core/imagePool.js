/**
 * Shared Episode Index & HD Image Pool (TVMaze + optional TMDB stills.json).
 * Used by Episode-Detektiv (Globle-style) and Friends-GeoGuessr (Timeline Pin).
 */

import { loadLocalJson } from './tvmaze.js';
import { normalizeHttps, shuffle } from './utils.js';

export function episodeKey(season, episode) {
  return `${Number(season)}-${Number(episode)}`;
}

/**
 * Builds a chronological episode index (1..N) across all seasons.
 */
export function buildEpisodeIndex(rawEpisodes = []) {
  const episodes = rawEpisodes
    .filter((ep) => Number(ep?.season) > 0 && Number(ep?.number) > 0)
    .slice()
    .sort((a, b) => a.season - b.season || a.number - b.number)
    .map((ep, idx) => ({
      ...ep,
      season: Number(ep.season),
      number: Number(ep.number),
      absoluteIndex: idx + 1,
    }));

  const byKey = new Map();
  const byAbs = new Map();
  const seasonMap = new Map();

  for (const ep of episodes) {
    byKey.set(episodeKey(ep.season, ep.number), ep);
    byAbs.set(ep.absoluteIndex, ep);
    if (!seasonMap.has(ep.season)) {
      seasonMap.set(ep.season, {
        season: ep.season,
        count: 0,
        startIndex: ep.absoluteIndex,
        endIndex: ep.absoluteIndex,
      });
    }
    const meta = seasonMap.get(ep.season);
    meta.count += 1;
    meta.endIndex = ep.absoluteIndex;
  }

  const seasonMeta = Array.from(seasonMap.values()).sort((a, b) => a.season - b.season);

  return {
    episodes,
    total: episodes.length,
    seasonMeta,
    byKey,
    byAbs,
    getEpisode(season, number) {
      return byKey.get(episodeKey(season, number)) || null;
    },
    getSeasonMeta(season) {
      return seasonMeta.find((s) => s.season === Number(season)) || seasonMeta[0] || null;
    },
    toAbsoluteIndex(season, number) {
      const exact = byKey.get(episodeKey(season, number));
      if (exact) return exact.absoluteIndex;
      const meta = this.getSeasonMeta(season);
      if (!meta) return 1;
      const clamped = Math.max(1, Math.min(meta.count, Number(number) || 1));
      return meta.startIndex + clamped - 1;
    },
    fromAbsoluteIndex(absIndex) {
      const clamped = Math.max(1, Math.min(episodes.length, Math.round(Number(absIndex) || 1)));
      return byAbs.get(clamped) || episodes[0] || null;
    },
  };
}

/**
 * Loads optional local TMDB stills.json count cleanly (for lobby status badge).
 */
export async function getOptionalStillsCount(showId) {
  try {
    const stillsJson = await loadLocalJson(`./data/${showId}/stills.json`);
    return Array.isArray(stillsJson?.stills) ? stillsJson.stills.length : 0;
  } catch {
    return 0;
  }
}

/**
 * Builds the combined image pool:
 * - Merges optional TMDB stills from ./data/<showId>/stills.json (if populated)
 * - Always includes all TVMaze episodes that carry an image (medium + original)
 */
export async function loadImagePool(showId, showData) {
  const index = buildEpisodeIndex(showData?.episodes || []);
  const pool = [];
  const seenUrls = new Set();
  const byEpisodeId = new Map();

  let tmdbCount = 0;
  let tvmazeCount = 0;

  function addStill(still) {
    pool.push(still);
    const epId = still.episode.id;
    if (!byEpisodeId.has(epId)) {
      byEpisodeId.set(epId, { episode: still.episode, stills: [] });
    }
    byEpisodeId.get(epId).stills.push(still);
  }

  try {
    const stillsJson = await loadLocalJson(`./data/${showId}/stills.json`);
    const stills = Array.isArray(stillsJson?.stills) ? stillsJson.stills : [];
    for (const still of stills) {
      const ep = index.getEpisode(still.season, still.episode);
      const fullUrl = normalizeHttps(still.fullUrl || still.thumbUrl || null);
      const thumbUrl = normalizeHttps(still.thumbUrl || still.fullUrl || null);
      if (!ep || !fullUrl || seenUrls.has(fullUrl)) continue;
      seenUrls.add(fullUrl);
      addStill({
        episode: ep,
        thumbUrl,
        fullUrl,
        source: 'tmdb',
      });
      tmdbCount += 1;
    }
  } catch {
    // stills.json is optional; silently continue with TVMaze images
  }

  for (const ep of index.episodes) {
    const fullUrl = normalizeHttps(ep.imageOriginal || ep.image || null);
    const thumbUrl = normalizeHttps(ep.image || ep.imageOriginal || null);
    if (!fullUrl || seenUrls.has(fullUrl)) continue;
    seenUrls.add(fullUrl);
    addStill({
      episode: ep,
      thumbUrl,
      fullUrl,
      source: 'tvmaze',
    });
    tvmazeCount += 1;
  }

  const episodesWithImages = Array.from(byEpisodeId.values());

  return {
    pool,
    episodesWithImages,
    index,
    counts: {
      total: pool.length,
      episodes: episodesWithImages.length,
      tmdb: tmdbCount,
      tvmaze: tvmazeCount,
    },
  };
}

/**
 * Picks a random still from an episode, avoiding repeating lastUrl when multiple exist.
 */
function pickStillForEpisode(entry, lastUrl = null) {
  const stills = entry?.stills || [];
  if (stills.length === 0) return null;
  if (stills.length === 1) return stills[0];
  const filtered = lastUrl ? stills.filter((s) => s.fullUrl !== lastUrl) : stills;
  const source = filtered.length > 0 ? filtered : stills;
  return source[Math.floor(Math.random() * source.length)];
}

/**
 * Fair episode-first deck: every episode has equal probability regardless of how many
 * TMDB stills it has, and when an episode comes back up a different still is preferred.
 */
export function createFairEpisodeDeck(episodesWithImages = []) {
  let queue = [];
  const lastStillByEp = new Map();

  function refill() {
    queue = shuffle(episodesWithImages);
  }

  return {
    next() {
      if (episodesWithImages.length === 0) return null;
      if (queue.length === 0) refill();
      const entry = queue.pop();
      const still = pickStillForEpisode(entry, lastStillByEp.get(entry.episode.id));
      if (still) {
        lastStillByEp.set(entry.episode.id, still.fullUrl);
      }
      return still;
    },
    nextExcluding(excludedEpisodeIds = new Set()) {
      const candidates = episodesWithImages.filter((e) => !excludedEpisodeIds.has(e.episode.id));
      const pool = candidates.length > 0 ? candidates : episodesWithImages;
      if (pool.length === 0) return null;
      const entry = pool[Math.floor(Math.random() * pool.length)];
      return pickStillForEpisode(entry, lastStillByEp.get(entry.episode.id));
    },
  };
}

/**
 * Picks `count` distinct episodes fairly, with one random still per episode.
 */
export function pickFairRoundItems(episodesWithImages = [], count = 5) {
  const chosen = shuffle(episodesWithImages).slice(0, Math.min(count, episodesWithImages.length));
  return chosen.map((entry) => pickStillForEpisode(entry)).filter(Boolean);
}

/**
 * Masks an episode title for progressive hints while keeping the iconic prefix visible.
 * revealLevel 0: underscores only for remaining words
 * revealLevel 1: reveals first letter of longer words
 */
export function maskEpisodeTitle(title, revealLevel = 0) {
  const clean = String(title || '').trim();
  if (!clean) return '';

  const prefixMatch = clean.match(/^(The One (?:With|Where|After)(?: the| All the)?)\s+(.+)$/i);
  const prefix = prefixMatch ? prefixMatch[1] : '';
  const remainder = prefixMatch ? prefixMatch[2] : clean;

  const maskedWords = remainder.split(/\s+/).map((word) => {
    const punctMatch = word.match(/^([^A-Za-zÀ-ÖØ-öø-ÿ0-9ß]*)([A-Za-zÀ-ÖØ-öø-ÿ0-9'’ß-]+)([^A-Za-zÀ-ÖØ-öø-ÿ0-9ß]*)$/);
    if (!punctMatch) return word;
    const [, lead, core, trail] = punctMatch;
    if (core.length <= 2) return `${lead}${core}${trail}`;
    if (revealLevel >= 1) {
      return `${lead}${core[0]}${'_'.repeat(core.length - 1)}${trail}`;
    }
    return `${lead}${'_'.repeat(core.length)}${trail}`;
  });

  return prefix ? `${prefix} ${maskedWords.join(' ')}` : maskedWords.join(' ');
}

/**
 * Masks occurrences of key episode title words in a short summary hint.
 */
export function sanitizeSummaryHint(summary, title, options = {}) {
  const {
    fallbackText = 'Eine legendäre Friends-Episode aus dem 90er-Jahre-New-York.',
    language = 'en',
  } = options;
  let text = String(summary || '').trim();
  if (!text) return fallbackText;
  const stopWords =
    language === 'de'
      ? new Set([
          'der', 'die', 'das', 'und', 'ein', 'eine', 'einen', 'einem', 'einer',
          'mit', 'von', 'für', 'auf', 'aus', 'über', 'nach', 'sich', 'wird',
          'dem', 'den', 'des', 'bei', 'zum', 'zur', 'nicht', 'noch', 'auch',
        ])
      : new Set(['the', 'one', 'with', 'where', 'after', 'and', 'all', 'for', 'from', 'his', 'her', 'out', 'new', 'who', 'gets', 'two']);
  const titleWords = String(title || '')
    .toLowerCase()
    .replace(language === 'de' ? /[^a-zäöüß0-9\s]/g : /[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));

  for (const w of titleWords) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re =
      language === 'de'
        ? new RegExp(`(?<![A-Za-zÀ-ÖØ-öø-ÿß])${escaped}[A-Za-zÀ-ÖØ-öø-ÿß]*`, 'gi')
        : new RegExp(`\\b${escaped}\\w*\\b`, 'gi');
    text = text.replace(re, '_____');
  }
  return text;
}
