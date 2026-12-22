/**
 * Show Lobby View — Displays the selected show header, TVMaze data status,
 * playable minigame cards (with live highscores & resumable round badges),
 * and the local multi-player Leaderboard.
 */

import { escapeHtml } from '../core/utils.js';
import { getOptionalStillsCount } from '../core/imagePool.js';

function getDataSourceMeta(source, episodeCount, stillsCount = 0) {
  const stillsSuffix = stillsCount > 0 ? ` · ${stillsCount} Bilder` : '';
  if (source === 'live') {
    return { dotClass: '', label: `${episodeCount} Episoden${stillsSuffix} · TVMaze Live` };
  }
  if (source === 'cache') {
    return { dotClass: 'is-cache', label: `${episodeCount} Episoden${stillsSuffix} · Im Cache` };
  }
  return { dotClass: 'is-fallback', label: `${episodeCount} Episoden${stillsSuffix} · Offline-Modus` };
}

function formatSessionBadge(gameId, session) {
  if (!session) return null;
  if (gameId === 'who-said-it') {
    return `Runde läuft · ${Number(session.score) || 0} Pkt.`;
  }
  if (gameId === 'real-or-fake') {
    if (session.mode === 'sprint') {
      return `Läuft · ${Math.min((Number(session.answeredCount) || 0) + 1, 10)}/10`;
    }
    return `Runde läuft · ${Number(session.score) || 0} Pkt.`;
  }
  if (gameId === 'episode-globle') {
    const tries = Array.isArray(session.guesses) ? session.guesses.length : 0;
    return `Läuft · Versuch ${Math.min(tries + 1, 6)}/6`;
  }
  if (gameId === 'timeline-geoguessr') {
    const r = (Number(session.roundIndex) || 0) + 1;
    return `Läuft · Runde ${Math.min(r, 5)}/5`;
  }
  return 'Runde läuft';
}

function renderLeaderboardRows(entries, isOverall) {
  if (!entries || entries.length === 0) {
    return `
      <div class="leaderboard-empty">
        Noch keine Einträge — tragt eure Namen ein und spielt die erste Runde!
      </div>
    `;
  }

  return entries
    .map((entry, idx) => {
      const rankBadge = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
      const initial = escapeHtml(entry.player.name.charAt(0).toUpperCase());
      return `
        <div class="leaderboard-row ${entry.isActive ? 'is-active-player' : ''}">
          <span class="leaderboard-rank">${rankBadge}</span>
          <span class="player-avatar-dot" style="background: ${escapeHtml(entry.player.color)};">${initial}</span>
          <div class="leaderboard-player">
            <strong>${escapeHtml(entry.player.name)}</strong>
            ${entry.isActive ? '<span class="pill pill-purple" style="padding: 0.1rem 0.5rem; font-size: 0.7rem;">Du</span>' : ''}
          </div>
          <div class="leaderboard-metrics">
            <span class="leaderboard-score"><strong>${entry.highScore}</strong> ${isOverall ? 'Gesamt-Pkt.' : 'Pkt.'}</span>
            <span class="leaderboard-streak">Streak: ${entry.bestStreak}</span>
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderShowView(container, { show, showResult, storage, ui, onRefresh, onSwitchPlayer }) {
  const episodes = showResult?.data?.episodes || [];
  const episodeCount = episodes.length;
  const tvMazeImageCount = episodes.filter((ep) => Boolean(ep?.imageOriginal || ep?.image)).length;
  const sourceMeta = getDataSourceMeta(showResult?.source, episodeCount, tvMazeImageCount);
  const titleMarkup =
    show.id === 'friends' ? ui.stylizedFriendsTitleHtml() : escapeHtml(show.title);

  const activePlayer = storage.getActivePlayer();
  const allPlayers = storage.getPlayers();
  const gameIds = show.games.map((g) => g.id);

  let activeBoardTab = 'overall';

  const gamesHtml = show.games
    .map((game) => {
      const stats = storage.getGameStats(show.id, game.id);
      const session = storage.loadGameSession(show.id, game.id);
      const resumeLabel = formatSessionBadge(game.id, session);
      const board = storage.getLeaderboard(show.id, game.id);
      const leader = board.length > 0 && allPlayers.length > 1 ? board[0] : null;
      const stripeClass = game.stripe === 'yellow' ? 'game-card-stripe-yellow' : 'game-card-stripe-purple';

      return `
        <article class="card card-interactive game-card ${stripeClass}">
          <div>
            <div class="game-card-head">
              <div class="game-icon-box" aria-hidden="true">${escapeHtml(game.icon || '🎮')}</div>
              <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 0.35rem;">
                <span class="pill ${game.stripe === 'yellow' ? 'pill-yellow' : 'pill-purple'}">${escapeHtml(game.badge)}</span>
                ${resumeLabel ? `<span class="pill pill-green resume-pill">▶ ${escapeHtml(resumeLabel)}</span>` : ''}
              </div>
            </div>
            <h3 style="margin-top: 0.9rem;">${escapeHtml(game.title)}</h3>
            <p class="game-card-desc">${escapeHtml(game.subtitle)}</p>
          </div>

          <div style="display: flex; flex-direction: column; gap: 0.8rem;">
            <div class="game-card-stats">
              <div class="stat-tile">
                <div class="stat-tile-label">${activePlayer ? `Highscore (${escapeHtml(activePlayer.name)})` : 'Highscore'}</div>
                <div class="stat-tile-value">${stats.highScore}</div>
              </div>
              <div class="stat-tile">
                <div class="stat-tile-label">Best Streak</div>
                <div class="stat-tile-value">${stats.bestStreak}</div>
              </div>
            </div>
            ${
              leader
                ? `<div class="top-player-tag">👑 Führend: <strong>${escapeHtml(leader.player.name)}</strong> (${leader.highScore} Pkt.)</div>`
                : ''
            }
            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem;">
              <span style="font-size: 0.82rem; font-weight: 600; color: var(--ink-secondary);">${escapeHtml(game.detail)}</span>
              <a href="#/${encodeURIComponent(show.id)}/${encodeURIComponent(game.id)}" class="btn btn-primary btn-sm">
                <span>${resumeLabel ? 'Weiterspielen' : 'Spielen'}</span>
                ${ui.arrowRightSvg()}
              </a>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  const leaderboardTabs = [
    { id: 'overall', label: 'Gesamt' },
    ...show.games.map((g) => ({ id: g.id, label: g.title })),
  ];

  function renderLeaderboardInner() {
    const isOverall = activeBoardTab === 'overall';
    const entries = isOverall
      ? storage.getOverallLeaderboard(show.id, gameIds)
      : storage.getLeaderboard(show.id, activeBoardTab);

    const tabsHtml = leaderboardTabs
      .map(
        (tab) => `
          <button
            type="button"
            class="mode-pill ${activeBoardTab === tab.id ? 'is-active' : ''}"
            data-board-tab="${escapeHtml(tab.id)}"
            aria-pressed="${activeBoardTab === tab.id}"
          >${escapeHtml(tab.label)}</button>
        `
      )
      .join('');

    return `
      <div class="leaderboard-head">
        <div>
          <h2>🏆 Bestenliste</h2>
          <p class="leaderboard-sub">
            ${
              activePlayer
                ? `Aktiver Spieler: <strong>${escapeHtml(activePlayer.name)}</strong> · inkl. laufender Bestleistungen`
                : 'Lege Spieler-Profile an, damit jeder eigene Highscores & Runden behält.'
            }
          </p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="leaderboard-switch-player-btn">
          <span>👤 ${allPlayers.length > 0 ? 'Spieler wechseln / neu' : 'Spieler anlegen'}</span>
        </button>
      </div>
      <div class="leaderboard-tabs" role="tablist" aria-label="Bestenliste filtern">
        ${tabsHtml}
      </div>
      <div class="leaderboard-list">
        ${renderLeaderboardRows(entries, isOverall)}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="container view-enter">
      <div class="lobby-back-row">
        <a href="#/" class="btn btn-ghost btn-sm">${ui.arrowLeftSvg()}<span>Zurück zu allen Serien</span></a>
      </div>

      <section class="show-banner">
        <div class="show-banner-text">
          <div class="show-banner-meta">
            <span class="pill pill-yellow">${escapeHtml(show.years)}</span>
            <span class="data-status-pill">
              <span class="data-status-dot ${sourceMeta.dotClass}" aria-hidden="true"></span>
              <span id="data-status-text">${escapeHtml(sourceMeta.label)}</span>
            </span>
            <button type="button" class="refresh-icon-btn" id="refresh-tvmaze-btn" title="Episodendaten neu von TVMaze laden">
              ${ui.refreshSvg()}
              <span>Aktualisieren</span>
            </button>
          </div>
          <h1>${titleMarkup}</h1>
          <p class="show-banner-sub">${escapeHtml(show.tagline)}</p>
        </div>
        ${ui.peepholeFrameSvg('show-banner-emblem')}
      </section>

      <section aria-labelledby="games-heading">
        <div class="section-head">
          <h2 id="games-heading">Minispiele</h2>
          <span>Wähle eine Runde für zwischendurch</span>
        </div>
        <div class="games-grid">
          ${gamesHtml}
          <article class="card-dashed games-upcoming-card">
            <div>
              <strong>Weitere Friends-Minispiele folgen bald …</strong>
              <p style="font-size: 0.9rem; margin-top: 0.15rem;">
                Nächste Ideen: Higher or Lower (Episoden-Rating-Duell) &amp; Couch-Chronologie.
              </p>
            </div>
            <span class="pill pill-muted">Nächste Ausbaustufe</span>
          </article>
        </div>
      </section>

      <section class="card leaderboard-card" id="leaderboard-panel" aria-label="Bestenliste">
        ${renderLeaderboardInner()}
      </section>
    </div>
  `;

  function wireLeaderboard() {
    const panel = container.querySelector('#leaderboard-panel');
    if (!panel) return;
    panel.querySelector('#leaderboard-switch-player-btn')?.addEventListener('click', () => {
      if (typeof onSwitchPlayer === 'function') onSwitchPlayer();
    });
    panel.querySelectorAll('[data-board-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.getAttribute('data-board-tab');
        if (!nextTab || nextTab === activeBoardTab) return;
        activeBoardTab = nextTab;
        panel.innerHTML = renderLeaderboardInner();
        wireLeaderboard();
      });
    });
  }

  wireLeaderboard();

  let isMounted = true;
  getOptionalStillsCount(show.id).then((tmdbCount) => {
    if (!isMounted || tmdbCount <= 0) return;
    const statusTextEl = container.querySelector('#data-status-text');
    if (statusTextEl) {
      const updated = getDataSourceMeta(showResult?.source, episodeCount, tvMazeImageCount + tmdbCount);
      statusTextEl.textContent = updated.label;
    }
  });

  const refreshBtn = container.querySelector('#refresh-tvmaze-btn');
  const handleClick = () => {
    if (typeof onRefresh === 'function') onRefresh();
  };
  refreshBtn?.addEventListener('click', handleClick);

  return () => {
    isMounted = false;
    refreshBtn?.removeEventListener('click', handleClick);
  };
}
