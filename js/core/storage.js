/**
 * Namespaced localStorage wrapper for:
 * - Multi-player local profiles (e.g., Tom, Tyra, …)
 * - Per-player stats & live highscores
 * - Leaderboards (per game & overall show)
 * - Resumable active game sessions
 * Gracefully falls back to an in-memory Map when localStorage is unavailable or full.
 */

const PLAYERS_KEY = 'showgames:players';
const LEGACY_STATS_PREFIX = 'showgames:stats:';
const STATS_PREFIX = 'showgames:pstats:';
const SESSION_PREFIX = 'showgames:psession:';
const GUEST_PLAYER_ID = 'guest';

const PLAYER_COLORS = ['#8B6BB8', '#E34B4B', '#3B9AD9', '#2E8B6E', '#D9822B', '#B85D8B'];
const LEGACY_MIGRATION_GAMES = {
  friends: ['who-said-it', 'real-or-fake', 'episode-globle', 'timeline-geoguessr', 'higher-or-lower', 'parallel-plot'],
};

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

function removeRaw(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    memoryFallback.delete(key);
  }
}

function readPlayersStore() {
  const raw = readRaw(PLAYERS_KEY);
  if (!raw) return { activePlayerId: null, players: [] };
  try {
    const parsed = JSON.parse(raw);
    const players = Array.isArray(parsed?.players) ? parsed.players.filter((p) => p?.id && p?.name) : [];

    // One-time friendly migration: rename legacy "Taira" / "Tyr" profile to "Tyra"
    let migrated = false;
    const hasTyra = players.some((p) => p.name.trim().toLowerCase() === 'tyra');
    if (!hasTyra) {
      for (const p of players) {
        const low = p.name.trim().toLowerCase();
        if (low === 'taira' || low === 'tyr') {
          p.name = 'Tyra';
          migrated = true;
          break;
        }
      }
    }

    const activeExists = players.some((p) => p.id === parsed?.activePlayerId);
    const store = {
      activePlayerId: activeExists ? parsed.activePlayerId : players[0]?.id || null,
      players,
    };
    if (migrated) {
      writePlayersStore(store);
    }
    return store;
  } catch {
    return { activePlayerId: null, players: [] };
  }
}

function writePlayersStore(store) {
  writeRaw(PLAYERS_KEY, JSON.stringify(store));
}

function effectivePlayerId(playerId = null) {
  if (playerId) return playerId;
  const store = readPlayersStore();
  return store.activePlayerId || GUEST_PLAYER_ID;
}

function statsKey(showId, gameId, playerId = null) {
  return `${STATS_PREFIX}${effectivePlayerId(playerId)}:${showId}:${gameId}`;
}

function legacyStatsKey(showId, gameId) {
  return `${LEGACY_STATS_PREFIX}${showId}:${gameId}`;
}

function sessionKey(showId, gameId, playerId = null) {
  return `${SESSION_PREFIX}${effectivePlayerId(playerId)}:${showId}:${gameId}`;
}

function sanitizeStatsObject(raw) {
  if (!raw) return { ...DEFAULT_STATS };
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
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

function slugifyPlayerName(name) {
  const base = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  return base || 'player';
}

function migrateLegacyAnonymousStats(targetPlayerId) {
  for (const [showId, gameIds] of Object.entries(LEGACY_MIGRATION_GAMES)) {
    for (const gameId of gameIds) {
      const targetKey = statsKey(showId, gameId, targetPlayerId);
      if (readRaw(targetKey)) continue;

      const legacyRaw = readRaw(legacyStatsKey(showId, gameId));
      const guestRaw = readRaw(statsKey(showId, gameId, GUEST_PLAYER_ID));
      const sourceRaw = guestRaw || legacyRaw;
      if (sourceRaw) {
        writeRaw(targetKey, sourceRaw);
      }
      if (guestRaw) {
        removeRaw(statsKey(showId, gameId, GUEST_PLAYER_ID));
      }
      // Also migrate any active guest session for this game
      const guestSession = readRaw(sessionKey(showId, gameId, GUEST_PLAYER_ID));
      const targetSessionKey = sessionKey(showId, gameId, targetPlayerId);
      if (guestSession && !readRaw(targetSessionKey)) {
        writeRaw(targetSessionKey, guestSession);
        removeRaw(sessionKey(showId, gameId, GUEST_PLAYER_ID));
      }
    }
  }
}

/* ==========================================================================
   Player Profile API
   ========================================================================== */

export function getPlayers() {
  return readPlayersStore().players;
}

export function getActivePlayer() {
  const store = readPlayersStore();
  if (!store.activePlayerId) return null;
  return store.players.find((p) => p.id === store.activePlayerId) || null;
}

export function setActivePlayer(playerId) {
  const store = readPlayersStore();
  const target = store.players.find((p) => p.id === playerId);
  if (!target) return null;
  store.activePlayerId = target.id;
  writePlayersStore(store);
  return target;
}

export function createPlayer(rawName) {
  const name = String(rawName || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  if (!name) return null;

  const store = readPlayersStore();
  const existing = store.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    store.activePlayerId = existing.id;
    writePlayersStore(store);
    return existing;
  }

  const isFirstPlayer = store.players.length === 0;
  let id = slugifyPlayerName(name);
  let suffix = 2;
  while (store.players.some((p) => p.id === id) || id === GUEST_PLAYER_ID) {
    id = `${slugifyPlayerName(name)}-${suffix}`;
    suffix += 1;
  }

  const player = {
    id,
    name,
    color: PLAYER_COLORS[store.players.length % PLAYER_COLORS.length],
    createdAt: new Date().toISOString(),
  };

  store.players.push(player);
  store.activePlayerId = player.id;
  writePlayersStore(store);

  if (isFirstPlayer) {
    migrateLegacyAnonymousStats(player.id);
  }

  return player;
}

export function renamePlayer(playerId, rawName) {
  const name = String(rawName || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  if (!name) return { ok: false, error: 'Bitte gib einen Namen ein.' };

  const store = readPlayersStore();
  const target = store.players.find((p) => p.id === playerId);
  if (!target) return { ok: false, error: 'Spieler nicht gefunden.' };

  const conflict = store.players.find(
    (p) => p.id !== playerId && p.name.toLowerCase() === name.toLowerCase()
  );
  if (conflict) return { ok: false, error: 'Diesen Namen gibt es schon.' };

  target.name = name;
  writePlayersStore(store);
  return { ok: true, player: target };
}

function listAllStorageKeys() {
  const keys = new Set();
  for (const k of memoryFallback.keys()) keys.add(k);
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k) keys.add(k);
    }
  } catch {
    // ignore storage access errors
  }
  return Array.from(keys);
}

/**
 * Resets all stats & active sessions for a single player (optionally scoped to one show).
 * Keeps the player profile intact.
 */
export function resetPlayerStats(playerId, showId = null) {
  if (!playerId) return;
  const statsPrefix = showId ? `${STATS_PREFIX}${playerId}:${showId}:` : `${STATS_PREFIX}${playerId}:`;
  const sessionPrefix = showId ? `${SESSION_PREFIX}${playerId}:${showId}:` : `${SESSION_PREFIX}${playerId}:`;

  for (const key of listAllStorageKeys()) {
    if (key.startsWith(statsPrefix) || key.startsWith(sessionPrefix)) {
      removeRaw(key);
    }
  }

  // Also clear legacy anonymous stats when resetting if only 1 player exists
  if (readPlayersStore().players.length <= 1) {
    const legacyPrefix = showId ? `${LEGACY_STATS_PREFIX}${showId}:` : LEGACY_STATS_PREFIX;
    for (const key of listAllStorageKeys()) {
      if (key.startsWith(legacyPrefix)) {
        removeRaw(key);
      }
    }
  }
}

/**
 * Resets all stats & active sessions across every player while keeping profiles intact.
 */
export function resetAllStats() {
  for (const key of listAllStorageKeys()) {
    if (
      key.startsWith(STATS_PREFIX) ||
      key.startsWith(SESSION_PREFIX) ||
      key.startsWith(LEGACY_STATS_PREFIX)
    ) {
      removeRaw(key);
    }
  }
}

/* ==========================================================================
   Per-Player Stats & Live Highscore API
   ========================================================================== */

export function getGameStats(showId, gameId, playerId = null) {
  const pid = effectivePlayerId(playerId);
  const raw = readRaw(statsKey(showId, gameId, pid));
  if (raw) return sanitizeStatsObject(raw);

  // If still browsing as guest with no players created yet, show legacy stats seamlessly
  if (pid === GUEST_PLAYER_ID && readPlayersStore().players.length === 0) {
    const legacyRaw = readRaw(legacyStatsKey(showId, gameId));
    if (legacyRaw) return sanitizeStatsObject(legacyRaw);
  }

  return { ...DEFAULT_STATS };
}

/**
 * Updates highScore / bestStreak immediately during an active run
 * WITHOUT incrementing gamesPlayed, so Lobby & Leaderboard reflect live records.
 */
export function syncLiveHighScore(showId, gameId, { score = 0, bestStreak = 0 }) {
  const prev = getGameStats(showId, gameId);
  const numericScore = Number(score) || 0;
  const numericStreak = Number(bestStreak) || 0;
  const isNewHighScore = numericScore > prev.highScore && numericScore > 0;
  const isNewBestStreak = numericStreak > prev.bestStreak && numericStreak > 0;

  if (!isNewHighScore && !isNewBestStreak) {
    return { stats: prev, isNewHighScore: false, isNewBestStreak: false };
  }

  const next = {
    ...prev,
    highScore: Math.max(prev.highScore, numericScore),
    bestStreak: Math.max(prev.bestStreak, numericStreak),
    lastPlayedAt: new Date().toISOString(),
  };
  writeRaw(statsKey(showId, gameId), JSON.stringify(next));

  return {
    stats: next,
    isNewHighScore,
    isNewBestStreak,
  };
}

export function recordGameResult(showId, gameId, { score = 0, bestStreak = 0, correct = 0, total = 0 }) {
  const prev = getGameStats(showId, gameId);
  const numericScore = Number(score) || 0;
  const numericStreak = Number(bestStreak) || 0;
  const next = {
    highScore: Math.max(prev.highScore, numericScore),
    bestStreak: Math.max(prev.bestStreak, numericStreak),
    gamesPlayed: prev.gamesPlayed + 1,
    totalCorrect: prev.totalCorrect + (Number(correct) || 0),
    totalAnswered: prev.totalAnswered + (Number(total) || 0),
    lastPlayedAt: new Date().toISOString(),
  };

  writeRaw(statsKey(showId, gameId), JSON.stringify(next));

  return {
    stats: next,
    isNewHighScore: numericScore > prev.highScore && numericScore > 0,
    isNewBestStreak: numericStreak > prev.bestStreak && numericStreak > 0,
  };
}

export function getShowSummaryStats(showId, gameIds, playerId = null) {
  return gameIds.reduce(
    (acc, gameId) => {
      const s = getGameStats(showId, gameId, playerId);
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

/* ==========================================================================
   Leaderboard API
   ========================================================================== */

export function getLeaderboard(showId, gameId) {
  const store = readPlayersStore();
  return store.players
    .map((player) => {
      const stats = getGameStats(showId, gameId, player.id);
      return {
        player,
        highScore: stats.highScore,
        bestStreak: stats.bestStreak,
        gamesPlayed: stats.gamesPlayed,
        isActive: player.id === store.activePlayerId,
      };
    })
    .filter((entry) => entry.highScore > 0 || entry.gamesPlayed > 0 || entry.bestStreak > 0)
    .sort(
      (a, b) =>
        b.highScore - a.highScore ||
        b.bestStreak - a.bestStreak ||
        a.player.name.localeCompare(b.player.name, 'de')
    );
}

export function getOverallLeaderboard(showId, gameIds) {
  const store = readPlayersStore();
  return store.players
    .map((player) => {
      const summary = getShowSummaryStats(showId, gameIds, player.id);
      return {
        player,
        highScore: summary.totalScoreBest,
        bestStreak: summary.bestStreak,
        gamesPlayed: summary.totalGamesPlayed,
        isActive: player.id === store.activePlayerId,
      };
    })
    .filter((entry) => entry.highScore > 0 || entry.gamesPlayed > 0 || entry.bestStreak > 0)
    .sort(
      (a, b) =>
        b.highScore - a.highScore ||
        b.bestStreak - a.bestStreak ||
        a.player.name.localeCompare(b.player.name, 'de')
    );
}

/* ==========================================================================
   Resumable Session API (per player, per show, per game)
   ========================================================================== */

export function saveGameSession(showId, gameId, sessionState) {
  if (!sessionState || typeof sessionState !== 'object') return false;
  const payload = {
    ...sessionState,
    savedAt: new Date().toISOString(),
  };
  return writeRaw(sessionKey(showId, gameId), JSON.stringify(payload));
}

export function loadGameSession(showId, gameId, playerId = null) {
  const raw = readRaw(sessionKey(showId, gameId, playerId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearGameSession(showId, gameId, playerId = null) {
  removeRaw(sessionKey(showId, gameId, playerId));
}

export function hasActiveSession(showId, gameId, playerId = null) {
  return loadGameSession(showId, gameId, playerId);
}

/* ==========================================================================
   Generic Cache Helpers (used by tvmaze.js)
   ========================================================================== */

export function readCacheItem(key) {
  return readRaw(key);
}

export function writeCacheItem(key, value) {
  return writeRaw(key, value);
}

export function removeCacheItem(key) {
  removeRaw(key);
}
