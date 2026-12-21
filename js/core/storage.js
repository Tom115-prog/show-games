/**
 * Namespaced localStorage wrapper for player stats & progress.
 * Gracefully falls back to an in-memory Map when localStorage is unavailable or full.
 */

const STATS_PREFIX = 'showgames:stats:';
const memoryFallback = new Map();

const DEFAULT_STATS = Object.freeze({
  highScore: 0,
  bestStreak: 0,
  gamesPlayed: 0,
  totalCorrect: 0,
  totalAnswered: 0,
  lastPlayedAt: null,
});

function readRaw(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function writeRaw(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    memoryFallback.set(key, value);
    return false;
  }
}

function statsKey(showId, gameId) {
  return `${STATS_PREFIX}${showId}:${gameId}`;
}

export function getGameStats(showId, gameId) {
  const raw = readRaw(statsKey(showId, gameId));
  if (!raw) return { ...DEFAULT_STATS };
  try {
    const parsed = JSON.parse(raw);
    return {
      highScore: Number(parsed.highScore) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      gamesPlayed: Number(parsed.gamesPlayed) || 0,
      totalCorrect: Number(parsed.totalCorrect) || 0,
      totalAnswered: Number(parsed.totalAnswered) || 0,
      lastPlayedAt: parsed.lastPlayedAt || null,
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function recordGameResult(showId, gameId, { score = 0, bestStreak = 0, correct = 0, total = 0 }) {
  const prev = getGameStats(showId, gameId);
  const next = {
    highScore: Math.max(prev.highScore, Number(score) || 0),
    bestStreak: Math.max(prev.bestStreak, Number(bestStreak) || 0),
    gamesPlayed: prev.gamesPlayed + 1,
    totalCorrect: prev.totalCorrect + (Number(correct) || 0),
    totalAnswered: prev.totalAnswered + (Number(total) || 0),
    lastPlayedAt: new Date().toISOString(),
  };

  writeRaw(statsKey(showId, gameId), JSON.stringify(next));

  return {
    stats: next,
    isNewHighScore: score > prev.highScore && score > 0,
    isNewBestStreak: bestStreak > prev.bestStreak && bestStreak > 0,
  };
}

export function getShowSummaryStats(showId, gameIds) {
  return gameIds.reduce(
    (acc, gameId) => {
      const s = getGameStats(showId, gameId);
      acc.totalGamesPlayed += s.gamesPlayed;
      acc.bestStreak = Math.max(acc.bestStreak, s.bestStreak);
      acc.totalScoreBest += s.highScore;
      acc.totalCorrect += s.totalCorrect;
      acc.totalAnswered += s.totalAnswered;
      return acc;
    },
    {
      totalGamesPlayed: 0,
      bestStreak: 0,
      totalScoreBest: 0,
      totalCorrect: 0,
      totalAnswered: 0,
    }
  );
}

export function readCacheItem(key) {
  return readRaw(key);
}

export function writeCacheItem(key, value) {
  return writeRaw(key, value);
}

export function removeCacheItem(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    memoryFallback.delete(key);
  }
}
