/**
 * Hub View — Hollywood Cinema / Film-Studio Start Page
 * Showcases 3 distinct show-themed cards:
 *   1. Friends (Central Perk × Monica's Purple × Peephole Frame)
 *   2. Brooklyn Nine-Nine (99th Precinct × Case File × Crime-Scene Tape)
 *   3. How I Met Your Mother (MacLaren's Pub × Yellow Umbrella × Blue French Horn)
 */

import { SHOWS } from '../registry.js';
import { escapeHtml } from '../core/utils.js';

function renderPosterOrEmblem(show, ui) {
  if (show.id === 'friends') {
    return `
      <div class="hub-visual-friends">
        <div class="hub-poster-wrap hub-poster-polaroid">
          <img src="${escapeHtml(show.posterUrl)}" alt="Offizielles Friends Titelbild" loading="eager" decoding="async" data-fallback-show="friends">
        </div>
        ${ui.peepholeFrameSvg('hub-corner-emblem')}
        <span class="hub-visual-tag">Apt. 20 · Central Perk</span>
      </div>
    `;
  }
  if (show.id === 'brooklyn-99') {
    return `
      <div class="hub-visual-b99">
        ${ui.crimeTapeHtml('CRIME SCENE · DO NOT CROSS · NINE-NINE! · ', 'crime-tape-card-top')}
        <div class="hub-poster-wrap hub-poster-evidence">
          <span class="evidence-tab">CASE #99</span>
          <img src="${escapeHtml(show.posterUrl)}" alt="Offizielles Brooklyn Nine-Nine Titelbild" loading="eager" decoding="async" data-fallback-show="brooklyn-99">
        </div>
        ${ui.b99BadgeSvg('hub-corner-emblem hub-b99-badge')}
        ${ui.crimeTapeHtml('99TH PRECINCT · BROOKLYN NY · ', 'crime-tape-card-bottom')}
      </div>
    `;
  }
  return `
    <div class="hub-visual-himym">
      <div class="hub-pub-banner">MacLaren’s Pub · Est. 2005</div>
      <div class="hub-poster-wrap hub-poster-coaster">
        <img src="${escapeHtml(show.posterUrl)}" alt="Offizielles How I Met Your Mother Titelbild" loading="eager" decoding="async" data-fallback-show="himym">
      </div>
      ${ui.himymUmbrellaSvg('hub-corner-emblem hub-himym-emblem')}
      <span class="hub-visual-tag">Red Booth · Manhattan</span>
    </div>
  `;
}

function renderShowCard(show, { storage, ui }) {
  const isActive = show.status === 'active';
  const titleHtml =
    show.id === 'friends'
      ? ui.stylizedFriendsTitleHtml()
      : escapeHtml(show.title);

  const cardThemeClass =
    show.id === 'friends'
      ? 'hub-card-friends'
      : show.id === 'brooklyn-99'
        ? 'hub-card-b99'
        : 'hub-card-himym';

  const insideJokesHtml = (show.insideJokes || [])
    .slice(0, 3)
    .map((joke) => `<span class="joke-tag">${escapeHtml(joke)}</span>`)
    .join('');

  let statsHtml = '';
  if (isActive) {
    const gameIds = (show.games || []).map((g) => g.id);
    const summary = storage.getShowSummaryStats(show.id, gameIds);
    statsHtml =
      summary.totalGamesPlayed > 0
        ? `<div class="hub-card-meta"><strong>${summary.totalGamesPlayed}</strong> Runden · Best Streak: <strong>${summary.bestStreak}</strong></div>`
        : `<div class="hub-card-meta"><strong>${show.games.length}</strong> Minispiele · <strong>${show.episodeCount}</strong> Episoden</div>`;
  } else {
    statsHtml = `<div class="hub-card-meta"><strong>${show.episodeCount}</strong> Episoden · Spiele folgen</div>`;
  }

  return `
    <article class="card card-interactive hub-show-card ${cardThemeClass}">
      ${renderPosterOrEmblem(show, ui)}
      <div class="hub-card-body">
        <div class="hub-card-badges">
          <span class="pill ${isActive ? 'hub-pill-live' : 'hub-pill-preview'}">${escapeHtml(show.badge)}</span>
          <span class="pill hub-pill-years">${escapeHtml(show.years)}</span>
        </div>
        <h2 class="hub-card-title ${show.id === 'friends' ? 'is-friends' : show.id === 'brooklyn-99' ? 'is-b99' : 'is-himym'}">${titleHtml}</h2>
        <p class="hub-card-desc">${escapeHtml(show.tagline)}</p>
        <div class="hub-jokes-row">${insideJokesHtml}</div>
        <div class="hub-card-footer">
          ${statsHtml}
          <a href="#/${encodeURIComponent(show.id)}" class="btn hub-card-cta">
            <span>${escapeHtml(show.ctaLabel || 'Entdecken')}</span>
            ${ui.arrowRightSvg()}
          </a>
        </div>
      </div>
    </article>
  `;
}

export function renderHubView(container, { storage, ui }) {
  const activeCount = SHOWS.filter((s) => s.status === 'active').length;
  const previewCount = SHOWS.filter((s) => s.status === 'preview').length;
  const totalGames = SHOWS.reduce((sum, s) => sum + (Array.isArray(s.games) ? s.games.length : 0), 0);
  const cardsHtml = SHOWS.map((show) => renderShowCard(show, { storage, ui })).join('');

  container.innerHTML = `
    <div class="container view-enter">
      <section class="hollywood-hero">
        <div class="clapper-bar" aria-hidden="true"></div>
        <div class="hollywood-hero-inner">
          <div class="hollywood-kicker">
            <span aria-hidden="true">★</span>
            <span>NOW SHOWING · SERIEN-ARCADE</span>
            <span aria-hidden="true">★</span>
          </div>
          <h1>
            Film ab für deine
            <span class="hollywood-highlight">Lieblingsserien</span>
          </h1>
          <p class="hollywood-subtitle">
            Jede Serie bringt ihre eigene Welt, eigene Insider-Gags und kleine Couch-Minispiele mit — ohne Account, direkt im Browser.
          </p>
          <div class="marquee-stats">
            <span class="marquee-chip">🎬 <strong>${SHOWS.length}</strong> Serien-Welten</span>
            <span class="marquee-chip">🟢 <strong>${activeCount}</strong> sofort spielbar</span>
            ${
              previewCount > 0
                ? `<span class="marquee-chip">🎨 <strong>${previewCount}</strong> Design-Vorschauen</span>`
                : `<span class="marquee-chip">🎮 <strong>${totalGames}</strong> Minispiele</span>`
            }
          </div>
        </div>
      </section>

      <div class="filmstrip-divider" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span>
      </div>

      <section aria-labelledby="shows-heading">
        <div class="section-head">
          <h2 id="shows-heading">🎬 Serien-Katalog</h2>
          <span>Wähle eine Welt zum Spielen oder Design-Anschauen</span>
        </div>
        <div class="show-showcase-grid">
          ${cardsHtml}
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('img[data-fallback-show]').forEach((img) => {
    img.addEventListener(
      'error',
      () => {
        const showId = img.getAttribute('data-fallback-show');
        const wrap = img.parentElement;
        if (!wrap) return;
        const placeholder = document.createElement('div');
        placeholder.className = 'hub-poster-fallback';
        placeholder.textContent =
          showId === 'friends' ? '☕ F·R·I·E·N·D·S' : showId === 'brooklyn-99' ? '🚨 99TH PRECINCT' : '☂️ MacLaren’s';
        img.replaceWith(placeholder);
      },
      { once: true }
    );
  });

  return () => {};
}
