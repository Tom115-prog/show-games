/**
 * Warm postcard modal to pick an existing local player or create a new one.
 * Keeps player profiles cleanly in localStorage with zero accounts or backend.
 */

import { escapeHtml } from './utils.js';

let activeClose = null;

export function openPlayerModal({ storage, ui, allowDismiss = true, onSelect } = {}) {
  if (typeof activeClose === 'function') {
    activeClose();
  }

  const players = storage.getPlayers();
  const activePlayer = storage.getActivePlayer();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'player-modal-title');

  const chipsHtml =
    players.length > 0
      ? `
        <div class="player-chips-section">
          <p class="player-section-label">Vorhandene Spieler wählen</p>
          <div class="player-chips">
            ${players
              .map((player) => {
                const isActive = activePlayer?.id === player.id;
                const initial = escapeHtml(player.name.charAt(0).toUpperCase());
                return `
                  <button
                    type="button"
                    class="player-chip ${isActive ? 'is-active' : ''}"
                    data-player-id="${escapeHtml(player.id)}"
                  >
                    <span class="player-avatar-dot" style="background: ${escapeHtml(player.color)};">${initial}</span>
                    <span class="player-chip-name">${escapeHtml(player.name)}</span>
                    ${isActive ? '<span class="player-chip-check" aria-label="Aktiv">✓</span>' : ''}
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  backdrop.innerHTML = `
    <div class="card player-modal">
      <div class="player-modal-head">
        <div>
          <span class="pill pill-yellow">Lokale Spielstände</span>
          <h2 id="player-modal-title" style="margin-top: 0.45rem;">Wer spielt gerade?</h2>
        </div>
        ${
          allowDismiss
            ? `<button type="button" class="modal-close-btn" id="player-modal-close" aria-label="Schließen">✕</button>`
            : ''
        }
      </div>
      <p class="player-modal-desc">
        Jeder Spieler bekommt eigene Highscores, Streaks und pausierte Runden direkt in diesem Browser.
      </p>

      ${chipsHtml}

      <form class="player-add-form" id="player-add-form">
        <label for="player-name-input" class="player-section-label">
          ${players.length > 0 ? 'Oder neuen Spieler anlegen' : 'Deinen Namen eintragen'}
        </label>
        <div class="player-add-row">
          <input
            type="text"
            id="player-name-input"
            class="player-name-input"
            placeholder="z. B. Tom oder Taira"
            maxlength="24"
            autocomplete="off"
          >
          <button type="submit" class="btn btn-primary btn-sm">Los geht’s</button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(backdrop);

  const input = backdrop.querySelector('#player-name-input');
  window.setTimeout(() => {
    if (players.length === 0) input?.focus();
  }, 30);

  function closeModal() {
    window.removeEventListener('keydown', handleKeyDown);
    backdrop.remove();
    if (activeClose === closeModal) activeClose = null;
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && allowDismiss) {
      closeModal();
    }
  }

  function selectPlayer(player) {
    closeModal();
    if (ui?.showToast && player?.name) {
      ui.showToast(`Es spielt: ${player.name} ☕`, 'success');
    }
    if (typeof onSelect === 'function') {
      onSelect(player);
    }
  }

  window.addEventListener('keydown', handleKeyDown);
  activeClose = closeModal;

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop && allowDismiss) {
      closeModal();
    }
  });

  backdrop.querySelector('#player-modal-close')?.addEventListener('click', closeModal);

  backdrop.querySelectorAll('[data-player-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-player-id');
      const selected = storage.setActivePlayer(id);
      if (selected) selectPlayer(selected);
    });
  });

  backdrop.querySelector('#player-add-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const rawName = input?.value || '';
    const player = storage.createPlayer(rawName);
    if (!player) {
      ui?.showToast?.('Bitte gib einen kurzen Namen ein.', 'error');
      input?.focus();
      return;
    }
    selectPlayer(player);
  });

  return closeModal;
}
