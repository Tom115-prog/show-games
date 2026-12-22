/**
 * TVMaze API Client with compact localStorage caching (7-day TTL),
 * request deduplication, and automatic local JSON fallback.
 */

import { stripHtml, normalizeHttps } from './utils.js';
import { readCacheItem, writeCacheItem, removeCacheItem } from './storage.js';

const CACHE_PREFIX = 'showgames:cache:tvmaze:';
const CACHE_VERSION = 3;
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const inFlightRequests = new Map();
const memoryShowData = new Map();
const localJsonCache = new Map();

function getCacheKey(tvmazeId) {
  return `${CACHE_PREFIX}${tvmazeId}`;
}

function compactShowPayload(raw) {
  const embedded = raw?._embedded || {};
  const episodes = Array.isArray(embedded.episodes)
    ? embedded.episodes.map((ep) => ({
        id: ep.id,
        name: String(ep.name || '').trim(),
        season: Number(ep.season) || 0,
        number: Number(ep.number) || 0,
        airdate: ep.airdate || '',
        runtime: Number(ep.runtime) || 30,
        rating: ep.rating?.average ?? null,
        summary: stripHtml(ep.summary),
        image: normalizeHttps(ep.image?.medium || ep.image?.original || null),
        imageOriginal: normalizeHttps(ep.image?.original || ep.image?.medium || null),
      }))
    : [];

  const seenCharacters = new Set();
  const cast = Array.isArray(embedded.cast)
    ? embedded.cast
        .map((entry) => {
          const characterName = String(entry.character?.name || '').trim();
          const actorName = String(entry.person?.name || '').trim();
          const image = normalizeHttps(
            entry.character?.image?.medium ||
              entry.person?.image?.medium ||
              entry.character?.image?.original ||
              null
          );
          return { characterName, actorName, image };
        })
        .filter((entry) => {
          if (!entry.characterName) return false;
          const key = entry.characterName.toLowerCase();
          if (seenCharacters.has(key)) return false;
          seenCharacters.add(key);
          return true;
        })
    : [];

  return {
    show: {
      id: raw.id,
      name: String(raw.name || '').trim(),
      premiered: raw.premiered || '',
      ended: raw.ended || '',
      rating: raw.rating?.average ?? null,
      image: normalizeHttps(raw.image?.medium || raw.image?.original || null),
    },
    episodes,
    cast,
  };
}

function readCachedShow(tvmazeId) {
  const raw = readCacheItem(getCacheKey(tvmazeId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== CACHE_VERSION) return null;
    if (!parsed.data || !Array.isArray(parsed.data.episodes)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedShow(tvmazeId, data) {
  const payload = {
    version: CACHE_VERSION,
    cachedAt: Date.now(),
    data,
  };
  writeCacheItem(getCacheKey(tvmazeId), JSON.stringify(payload));
  return payload.cachedAt;
}

export function clearShowCache(tvmazeId) {
  removeCacheItem(getCacheKey(tvmazeId));
  memoryShowData.delete(tvmazeId);
}

/**
 * Fetches show data (episodes + cast) with 7-day localStorage cache and fallback.
 * Returns { data, source: 'live' | 'cache' | 'fallback', cachedAt }.
 */
export async function fetchShowData(showMeta, { forceRefresh = false } = {}) {
  const { id: showId, tvmazeId, localEpisodesPath } = showMeta;

  if (localEpisodesPath) {
    const localKey = `local:${showId}`;
    if (!forceRefresh && memoryShowData.has(localKey)) {
      return memoryShowData.get(localKey);
    }
    const payload = await loadLocalJson(localEpisodesPath);
    const result = {
      data: {
        show: payload.show || {
          id: tvmazeId || showId,
          name: showMeta.title,
          premiered: '',
          ended: '',
          rating: null,
          image: null,
        },
        episodes: Array.isArray(payload.episodes) ? payload.episodes : [],
        cast: Array.isArray(payload.cast) ? payload.cast : [],
      },
      source: 'local',
      cachedAt: null,
    };
    memoryShowData.set(localKey, result);
    return result;
  }

  if (!forceRefresh && memoryShowData.has(tvmazeId)) {
    return memoryShowData.get(tvmazeId);
  }

  const cached = forceRefresh ? null : readCachedShow(tvmazeId);
  const isFresh = cached && Date.now() - cached.cachedAt < CACHE_TTL_MS;

  if (isFresh) {
    const result = {
      data: cached.data,
      source: 'cache',
      cachedAt: cached.cachedAt,
    };
    memoryShowData.set(tvmazeId, result);
    return result;
  }

  if (inFlightRequests.has(tvmazeId)) {
    return inFlightRequests.get(tvmazeId);
  }

  const requestPromise = (async () => {
    try {
      const url = `https://api.tvmaze.com/shows/${tvmazeId}?embed[]=episodes&embed[]=cast`;
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) {
        throw new Error(`TVMaze HTTP ${response.status}`);
      }
      const raw = await response.json();
      const compacted = compactShowPayload(raw);
      const cachedAt = saveCachedShow(tvmazeId, compacted);
      const result = {
        data: compacted,
        source: 'live',
        cachedAt,
      };
      memoryShowData.set(tvmazeId, result);
      return result;
    } catch (error) {
      console.warn(`TVMaze fetch failed for show ${showId} (${tvmazeId}):`, error);

      // Prefer stale cache if available
      const stale = readCachedShow(tvmazeId);
      if (stale) {
        const result = {
          data: stale.data,
          source: 'cache',
          cachedAt: stale.cachedAt,
        };
        memoryShowData.set(tvmazeId, result);
        return result;
      }

      // Final graceful offline fallback from curated local JSON
      const fallback = await loadLocalJson(`./data/${showId}/fallback-episodes.json`);
      const fbShow = fallback.show || {};
      const result = {
        data: {
          show: {
            id: fbShow.id || tvmazeId,
            name: fbShow.name || showMeta.title,
            premiered: fbShow.premiered || '1994-09-22',
            ended: fbShow.ended || '2004-05-06',
            rating: fbShow.rating ?? 8.6,
            image: fbShow.image || null,
          },
          episodes: Array.isArray(fallback.episodes) ? fallback.episodes : [],
          cast: Array.isArray(fallback.cast) ? fallback.cast : [],
        },
        source: 'fallback',
        cachedAt: null,
      };
      memoryShowData.set(tvmazeId, result);
      return result;
    } finally {
      inFlightRequests.delete(tvmazeId);
    }
  })();

  inFlightRequests.set(tvmazeId, requestPromise);
  return requestPromise;
}

/**
 * Loads a local JSON file via relative path with in-memory memoization.
 */
export async function loadLocalJson(relativePath) {
  if (localJsonCache.has(relativePath)) {
    return localJsonCache.get(relativePath);
  }
  const response = await fetch(relativePath, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Could not load local data: ${relativePath} (HTTP ${response.status})`);
  }
  const json = await response.json();
  localJsonCache.set(relativePath, json);
  return json;
}
