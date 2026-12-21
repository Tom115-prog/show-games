/**
 * Show Lobby View — Displays the selected show header, TVMaze data status,
 * and playable minigame cards with saved local highscores & streaks.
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

export function renderShowView(container, { show, showResult, storage, ui, onRefresh }) {
  const episodes = showResult?.data?.episodes || [];
  const episodeCount = episodes.length;
  const tvMazeImageCount = episodes.filter((ep) => Boolean(ep?.imageOriginal || ep?.image)).length;
  const sourceMeta = getDataSourceMeta(showResult?.source, episodeCount, tvMazeImageCount);
  const titleMarkup =
    show.id === 'friends' ? ui.stylizedFriendsTitleHtml() : escapeHtml(show.title);

  const gamesHtml = show.games
    .map((game) => {
      const stats = storage.getGameStats(show.id, game.id);
      const stripeClass = game.stripe === 'yellow' ? 'game-card-stripe-yellow' : 'game-card-stripe-purple';
      return `
        <article class="card card-interactive game-card ${stripeClass}">
          <div>
            <div class="game-card-head">
              <div class="game-icon-box" aria-hidden="true">${escapeHtml(game.icon || '🎮')}</div>
              <span class="pill ${game.stripe === 'yellow' ? 'pill-yellow' : 'pill-purple'}">${escapeHtml(game.badge)}</span>
            </div>
            <h3 style="margin-top: 1rem;">${escapeHtml(game.title)}</h3>
            <p class="game-card-desc">${escapeHtml(game.subtitle)}</p>
          </div>

          <div style="display: flex; flex-direction: column; gap: 0.9rem;">
            <div class="game-card-stats">
              <div class="stat-tile">
                <div class="stat-tile-label">Highscore</div>
                <div class="stat-tile-value">${stats.highScore}</div>
              </div>
              <div class="stat-tile">
                <div class="stat-tile-label">Best Streak</div>
                <div class="stat-tile-value">${stats.bestStreak}</div>
              </div>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem;">
              <span style="font-size: 0.82rem; font-weight: 600; color: var(--ink-secondary);">${escapeHtml(game.detail)}</span>
              <a href="#/${encodeURIComponent(show.id)}/${encodeURIComponent(game.id)}" class="btn btn-primary btn-sm">
                <span>Spielen</span>
                ${ui.arrowRightSvg()}
              </a>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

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
    </div>
  `;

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
