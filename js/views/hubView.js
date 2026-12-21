/**
 * Hub View — Start page showing active show ("Friends") and "Coming Soon" teasers.
 */

import { SHOWS } from '../registry.js';
import { escapeHtml } from '../core/utils.js';

export function renderHubView(container, { storage, ui }) {
  const activeShows = SHOWS.filter((show) => show.status === 'active');
  const comingSoonShows = SHOWS.filter((show) => show.status !== 'active');

  const featuredHtml = activeShows
    .map((show) => {
      const gameIds = (show.games || []).map((g) => g.id);
      const summary = storage.getShowSummaryStats(show.id, gameIds);
      const playedNote =
        summary.totalGamesPlayed > 0
          ? `<span class="mini-stat"><strong>${summary.totalGamesPlayed}</strong> Runden gespielt</span>
             <span class="mini-stat">Bester Streak: <strong>${summary.bestStreak}</strong></span>`
          : `<span class="mini-stat"><strong>236</strong> Episoden via TVMaze</span>
             <span class="mini-stat">Lokal &amp; ohne Login</span>`;

      const titleMarkup =
        show.id === 'friends' ? ui.stylizedFriendsTitleHtml() : escapeHtml(show.title);

      return `
        <article class="card card-interactive show-card-featured">
          <div class="show-card-body">
            <div class="show-card-top">
              <div class="show-meta-row">
                <span class="pill pill-purple">${escapeHtml(show.badge || 'Spielbar')}</span>
                <span class="pill pill-muted">${escapeHtml(show.years)}</span>
                <span class="pill pill-yellow">${show.games.length} Minispiele</span>
              </div>
              <h2 class="show-title-stylized">${titleMarkup}</h2>
              <p class="show-card-desc">${escapeHtml(show.tagline)}</p>
              <div class="show-stats-inline">
                ${playedNote}
              </div>
            </div>
            <div class="show-card-actions">
              <a href="#/${encodeURIComponent(show.id)}" class="btn btn-primary">
                <span>Ab ins Central Perk</span>
                ${ui.arrowRightSvg()}
              </a>
            </div>
          </div>
          <div class="show-card-visual">
            ${ui.peepholeFrameSvg('peephole-emblem')}
            <span class="show-visual-caption">Apt. 20 · NYC</span>
          </div>
        </article>
      `;
    })
    .join('');

  const comingSoonHtml = comingSoonShows
    .map(
      (show) => `
        <article class="card-dashed show-card-soon" aria-label="${escapeHtml(show.title)} — bald verfügbar">
          <div>
            <span class="pill pill-muted">Bald verfügbar</span>
            <h3 style="margin-top: 0.7rem;">${escapeHtml(show.title)}</h3>
            <p style="margin-top: 0.35rem;">${escapeHtml(show.tagline)}</p>
          </div>
          <span style="font-size: 0.8rem; font-weight: 700;">${escapeHtml(show.years)}</span>
        </article>
      `
    )
    .join('');

  container.innerHTML = `
    <div class="container view-enter">
      <section class="hub-hero">
        <div class="hero-kicker">
          ${ui.friendsDotsHtml()}
          <span>Kleine Spiele · Große Serienliebe</span>
        </div>
        <h1>
          Wähle deine
          <span class="highlight">Lieblingsserie</span>
        </h1>
        <p class="hub-subtitle">
          Schnelle Singleplayer-Minispiele für zwischendurch auf der Couch — warm gestaltet, ohne Account und direkt im Browser spielbar.
        </p>
      </section>

      <section aria-labelledby="shows-heading">
        <div class="section-head">
          <h2 id="shows-heading">Serien-Sammlung</h2>
          <span>Aktuell 1 Serie spielbar · weitere geplant</span>
        </div>
        <div class="show-grid">
          ${featuredHtml}
          ${comingSoonHtml}
        </div>
      </section>
    </div>
  `;

  return () => {};
}
