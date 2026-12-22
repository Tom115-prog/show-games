/**
 * Application bootstrap & route orchestrator.
 */

import { parseHashRoute, navigateTo } from './router.js';
import { getShowById, getGameById } from './registry.js';
import { fetchShowData } from './core/tvmaze.js';
import * as storage from './core/storage.js';
import * as ui from './core/ui.js';
import { openPlayerModal } from './core/playerModal.js';
import { renderHubView } from './views/hubView.js';
import { renderShowView } from './views/showView.js';
import { escapeHtml } from './core/utils.js';

const mainEl = document.getElementById('app-main');
const headerNavEl = document.getElementById('header-nav');

let activeCleanup = null;
let routeToken = 0;
let autoPromptShown = false;

function cleanupActiveView() {
  if (typeof activeCleanup === 'function') {
    try {
      activeCleanup();
    } catch (err) {
      console.warn('Error during view cleanup:', err);
    }
    activeCleanup = null;
  }
}

function renderPlayerSwitcherHtml() {
  const player = storage.getActivePlayer();
  if (player) {
    const initial = escapeHtml(player.name.charAt(0).toUpperCase());
    return `
      <button type="button" class="player-pill" id="header-player-btn" title="Spieler wechseln">
        <span class="player-avatar-dot player-avatar-sm" style="background: ${escapeHtml(player.color)};">${initial}</span>
        <span>${escapeHtml(player.name)}</span>
        <span aria-hidden="true" style="font-size: 0.72rem; opacity: 0.7;">▾</span>
      </button>
    `;
  }
  return `
    <button type="button" class="player-pill is-empty" id="header-player-btn" title="Spieler wählen oder anlegen">
      <span aria-hidden="true">👤</span>
      <span>Spieler wählen</span>
    </button>
  `;
}

function openSwitcher() {
  openPlayerModal({
    storage,
    ui,
    allowDismiss: true,
    onSelect: () => {
      handleRouteChange();
    },
    onDataChange: () => {
      handleRouteChange();
    },
  });
}

function setHeaderNav(route, show) {
  if (!headerNavEl) return;
  const playerBtn = renderPlayerSwitcherHtml();
  if (route.view === 'hub') {
    headerNavEl.innerHTML = `${playerBtn}<span class="pill pill-yellow hide-mobile">🎬 3 Serien-Welten</span>`;
  } else if (route.view === 'show' && show) {
    headerNavEl.innerHTML = `
      ${playerBtn}
      <a href="#/" class="nav-crumb">${ui.arrowLeftSvg()}<span>Alle Serien</span></a>
    `;
  } else if (route.view === 'game' && show) {
    headerNavEl.innerHTML = `
      ${playerBtn}
      <a href="#/${encodeURIComponent(show.id)}" class="nav-crumb">${ui.arrowLeftSvg()}<span>${escapeHtml(show.title)}</span></a>
    `;
  }

  headerNavEl.querySelector('#header-player-btn')?.addEventListener('click', openSwitcher);
}

function setShowTheme(showId) {
  document.documentElement.dataset.show = showId || 'hollywood';
}

async function handleRouteChange() {
  const token = ++routeToken;
  cleanupActiveView();

  const route = parseHashRoute();

  // Hub View (Hollywood Cinema theme)
  if (route.view === 'hub') {
    setShowTheme('hollywood');
    setHeaderNav(route, null);
    document.title = 'Show Games — Minispiele rund um Lieblingsserien';
    activeCleanup = renderHubView(mainEl, { storage, ui });
    window.scrollTo({ top: 0, behavior: 'auto' });
    return;
  }

  const show = getShowById(route.showId);
  if (!show || (show.status !== 'active' && show.status !== 'preview')) {
    navigateTo('#/');
    return;
  }

  setShowTheme(show.id);

  // Preview Show Lobby (Brooklyn Nine-Nine / HIMYM design worlds — no games built yet)
  if (route.view === 'show' && show.status === 'preview') {
    setHeaderNav(route, show);
    document.title = `${show.title} · Show Games`;
    activeCleanup = renderShowView(mainEl, {
      show,
      showResult: null,
      storage,
      ui,
      onRefresh: null,
      onSwitchPlayer: openSwitcher,
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
    return;
  }

  // Active Show Lobby View (Friends)
  if (route.view === 'show') {
    setHeaderNav(route, show);
    document.title = `${show.title} · Show Games`;
    mainEl.innerHTML = ui.loaderHtml(`Hole ${show.title}-Episoden aus dem Central Perk …`);

    try {
      const showResult = await fetchShowData(show);
      if (token !== routeToken) return;

      const handleRefresh = async () => {
        ui.showToast('Aktualisiere Daten von TVMaze …');
        mainEl.innerHTML = ui.loaderHtml(`Aktualisiere ${show.title}-Daten live …`);
        const refreshed = await fetchShowData(show, { forceRefresh: true });
        if (token !== routeToken) return;
        activeCleanup = renderShowView(mainEl, {
          show,
          showResult: refreshed,
          storage,
          ui,
          onRefresh: handleRefresh,
          onSwitchPlayer: openSwitcher,
        });
        if (refreshed.source === 'live') {
          ui.showToast(`Frische Daten geladen (${refreshed.data.episodes.length} Episoden)!`, 'success');
        } else {
          ui.showToast('TVMaze gerade nicht erreichbar — nutze gespeicherte Daten.', 'error');
        }
      };

      activeCleanup = renderShowView(mainEl, {
        show,
        showResult,
        storage,
        ui,
        onRefresh: handleRefresh,
        onSwitchPlayer: openSwitcher,
      });
      window.scrollTo({ top: 0, behavior: 'auto' });

      if (!storage.getActivePlayer() && !autoPromptShown) {
        autoPromptShown = true;
        openSwitcher();
      }
    } catch (error) {
      if (token !== routeToken) return;
      console.error('Failed to render show view:', error);
      mainEl.innerHTML = `
        <div class="container">
          <div class="summary-card">
            <h2>Ups, der Kaffee ist verschüttet!</h2>
            <p class="summary-subtitle">Die Daten für ${escapeHtml(show.title)} konnten nicht geladen werden.</p>
            <div class="summary-actions">
              <button class="btn btn-primary" type="button" id="retry-route-btn">Nochmal versuchen</button>
              <a class="btn btn-secondary" href="#/">Zurück zur Übersicht</a>
            </div>
          </div>
        </div>
      `;
      mainEl.querySelector('#retry-route-btn')?.addEventListener('click', () => handleRouteChange());
    }
    return;
  }

  // Active Minigame View (only for active shows)
  if (show.status !== 'active') {
    navigateTo(`#/${show.id}`);
    return;
  }
  const game = getGameById(show, route.gameId);
  if (!game) {
    navigateTo(`#/${show.id}`);
    return;
  }

  setHeaderNav(route, show);
  document.title = `${game.title} · ${show.title} · Show Games`;
  mainEl.innerHTML = ui.loaderHtml(`Starte „${game.title}“ …`);

  try {
    const [showResult, gameModule] = await Promise.all([
      fetchShowData(show),
      game.loadModule(),
    ]);
    if (token !== routeToken) return;

    mainEl.innerHTML = `<div class="container view-enter" id="game-mount"></div>`;
    const mountEl = mainEl.querySelector('#game-mount');

    const instance = await gameModule.mount(mountEl, {
      show,
      game,
      showData: showResult.data,
      dataSource: showResult.source,
      storage,
      ui,
    });

    if (token !== routeToken) {
      if (typeof gameModule.unmount === 'function') gameModule.unmount();
      if (instance && typeof instance.unmount === 'function') instance.unmount();
      return;
    }

    activeCleanup = () => {
      if (instance && typeof instance.unmount === 'function') {
        instance.unmount();
      } else if (typeof gameModule.unmount === 'function') {
        gameModule.unmount();
      }
    };
    window.scrollTo({ top: 0, behavior: 'auto' });

    if (!storage.getActivePlayer() && !autoPromptShown) {
      autoPromptShown = true;
      openSwitcher();
    }
  } catch (error) {
    if (token !== routeToken) return;
    console.error(`Failed to load game ${game.id}:`, error);
    mainEl.innerHTML = `
      <div class="container">
        <div class="summary-card">
          <h2>Dieses Spiel lädt gerade nicht.</h2>
          <p class="summary-subtitle">Bitte versuche es erneut oder kehre zur ${escapeHtml(show.title)}-Übersicht zurück.</p>
          <div class="summary-actions">
            <button class="btn btn-primary" type="button" id="retry-game-btn">Nochmal laden</button>
            <a class="btn btn-secondary" href="#/${encodeURIComponent(show.id)}">Zurück zu ${escapeHtml(show.title)}</a>
          </div>
        </div>
      </div>
    `;
    mainEl.querySelector('#retry-game-btn')?.addEventListener('click', () => handleRouteChange());
  }
}

window.addEventListener('hashchange', handleRouteChange);
handleRouteChange();
