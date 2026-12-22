/**
 * Warm postcard modal to pick, create, rename local players and reset player scores.
 * Keeps player profiles cleanly in localStorage with zero accounts or backend.
 */

import { escapeHtml } from './utils.js';

let activeClose = null;

export function openPlayerModal({ storage, ui, allowDismiss = true, onSelect, onDataChange } = {}) {
  if (typeof activeClose === 'function') {
    activeClose();
  }

  let renamingPlayerId = null;
  let confirmResetPlayerId = null;
  let confirmResetAll = false;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'player-modal-title');

  document.body.appendChild(backdrop);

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
      ui.showToast(`Es spielt: ${player.name}`, 'success');
    }
    if (typeof onSelect === 'function') {
      onSelect(player);
    }
  }

  function notifyDataChanged(message) {
    if (ui?.showToast && message) {
      ui.showToast(message, 'success');
    }
    if (typeof onDataChange === 'function') {
      onDataChange();
    } else if (typeof onSelect === 'function') {
      onSelect(storage.getActivePlayer());
    }
  }

  function renderModal() {
    const players = storage.getPlayers();
    const activePlayer = storage.getActivePlayer();

    const playersListHtml =
      players.length > 0
        ? `
          <div class="player-chips-section">
            <p class="player-section-label">Vorhandene Spieler</p>
            <div class="player-manage-list">
              ${players
                .map((player) => {
                  const isActive = activePlayer?.id === player.id;
                  const initial = escapeHtml(player.name.charAt(0).toUpperCase());
                  const isRenaming = renamingPlayerId === player.id;
                  const isConfirmingReset = confirmResetPlayerId === player.id;

                  if (isRenaming) {
                    return `
                      <form class="player-manage-row player-rename-form" data-rename-form="${escapeHtml(player.id)}">
                        <span class="player-avatar-dot" style="background: ${escapeHtml(player.color)};">${initial}</span>
                        <input
                          type="text"
                          class="player-name-input player-rename-input"
                          value="${escapeHtml(player.name)}"
                          maxlength="24"
                          autocomplete="off"
                          aria-label="Neuer Name für ${escapeHtml(player.name)}"
                        >
                        <button type="submit" class="btn btn-primary btn-sm">Speichern</button>
                        <button type="button" class="btn btn-ghost btn-sm" data-cancel-rename="1">✕</button>
                      </form>
                    `;
                  }

                  return `
                    <div class="player-manage-row ${isActive ? 'is-active' : ''}">
                      <button
                        type="button"
                        class="player-select-main"
                        data-player-id="${escapeHtml(player.id)}"
                        title="Als ${escapeHtml(player.name)} spielen"
                      >
                        <span class="player-avatar-dot" style="background: ${escapeHtml(player.color)};">${initial}</span>
                        <span class="player-chip-name">${escapeHtml(player.name)}</span>
                        ${isActive ? '<span class="player-chip-check" aria-label="Aktiv">✓</span>' : ''}
                      </button>
                      <div class="player-row-actions">
                        <button
                          type="button"
                          class="player-icon-btn"
                          data-start-rename="${escapeHtml(player.id)}"
                          title="${escapeHtml(player.name)} umbenennen"
                          aria-label="${escapeHtml(player.name)} umbenennen"
                        >✏️</button>
                        ${
                          isConfirmingReset
                            ? `
                              <button type="button" class="btn-danger-soft" data-confirm-reset="${escapeHtml(player.id)}">Sicher?</button>
                              <button type="button" class="player-icon-btn" data-cancel-reset="1" aria-label="Abbrechen">✕</button>
                            `
                            : `
                              <button
                                type="button"
                                class="player-icon-btn"
                                data-ask-reset="${escapeHtml(player.id)}"
                                title="Punkte von ${escapeHtml(player.name)} zurücksetzen"
                                aria-label="Punkte von ${escapeHtml(player.name)} zurücksetzen"
                              >↺</button>
                            `
                        }
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `
        : '';

    const resetAllFooterHtml =
      players.length > 0
        ? `
          <div class="player-reset-footer">
            ${
              confirmResetAll
                ? `
                  <span style="font-size: 0.82rem; font-weight: 700; color: var(--accent-red);">Alle Punkte &amp; Runden löschen?</span>
                  <div style="display: flex; gap: 0.4rem;">
                    <button type="button" class="btn-danger-soft" id="confirm-reset-all-btn">Ja, alles zurücksetzen</button>
                    <button type="button" class="btn btn-ghost btn-sm" id="cancel-reset-all-btn">Abbrechen</button>
                  </div>
                `
                : `
                  <button type="button" class="btn btn-ghost btn-sm" id="ask-reset-all-btn" style="color: #9E2626;">
                    ↺ Alle Punkte zurücksetzen
                  </button>
                `
            }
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

        ${playersListHtml}

        <form class="player-add-form" id="player-add-form">
          <label for="player-name-input" class="player-section-label">
            ${players.length > 0 ? 'Oder neuen Spieler anlegen' : 'Deinen Namen eintragen'}
          </label>
          <div class="player-add-row">
            <input
              type="text"
              id="player-name-input"
              class="player-name-input"
              placeholder="z. B. Tom oder Tyra"
              maxlength="24"
              autocomplete="off"
            >
            <button type="submit" class="btn btn-primary btn-sm">Los geht’s</button>
          </div>
        </form>

        ${resetAllFooterHtml}
      </div>
    `;

    backdrop.querySelector('#player-modal-close')?.addEventListener('click', closeModal);

    backdrop.querySelectorAll('[data-player-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-player-id');
        const selected = storage.setActivePlayer(id);
        if (selected) selectPlayer(selected);
      });
    });

    backdrop.querySelectorAll('[data-start-rename]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renamingPlayerId = btn.getAttribute('data-start-rename');
        confirmResetPlayerId = null;
        confirmResetAll = false;
        renderModal();
        const renameInput = backdrop.querySelector('.player-rename-input');
        renameInput?.focus();
        renameInput?.select();
      });
    });

    backdrop.querySelectorAll('[data-cancel-rename]').forEach((btn) => {
      btn.addEventListener('click', () => {
        renamingPlayerId = null;
        renderModal();
      });
    });

    backdrop.querySelectorAll('[data-rename-form]').forEach((form) => {
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const pid = form.getAttribute('data-rename-form');
        const newName = form.querySelector('.player-rename-input')?.value || '';
        const res = storage.renamePlayer(pid, newName);
        if (!res.ok) {
          ui?.showToast?.(res.error, 'error');
          return;
        }
        renamingPlayerId = null;
        renderModal();
        notifyDataChanged(`Umbenannt in „${res.player.name}“!`);
      });
    });

    backdrop.querySelectorAll('[data-ask-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        confirmResetPlayerId = btn.getAttribute('data-ask-reset');
        renamingPlayerId = null;
        confirmResetAll = false;
        renderModal();
      });
    });

    backdrop.querySelectorAll('[data-cancel-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        confirmResetPlayerId = null;
        renderModal();
      });
    });

    backdrop.querySelectorAll('[data-confirm-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-confirm-reset');
        const player = storage.getPlayers().find((p) => p.id === pid);
        storage.resetPlayerStats(pid);
        confirmResetPlayerId = null;
        renderModal();
        notifyDataChanged(`Punkte von ${player?.name || 'Spieler'} zurückgesetzt.`);
      });
    });

    backdrop.querySelector('#ask-reset-all-btn')?.addEventListener('click', () => {
      confirmResetAll = true;
      confirmResetPlayerId = null;
      renamingPlayerId = null;
      renderModal();
    });

    backdrop.querySelector('#cancel-reset-all-btn')?.addEventListener('click', () => {
      confirmResetAll = false;
      renderModal();
    });

    backdrop.querySelector('#confirm-reset-all-btn')?.addEventListener('click', () => {
      storage.resetAllStats();
      confirmResetAll = false;
      renderModal();
      notifyDataChanged('Alle Spielstände & laufenden Runden wurden zurückgesetzt.');
    });

    backdrop.querySelector('#player-add-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const input = backdrop.querySelector('#player-name-input');
      const player = storage.createPlayer(input?.value || '');
      if (!player) {
        ui?.showToast?.('Bitte gib einen kurzen Namen ein.', 'error');
        input?.focus();
        return;
      }
      selectPlayer(player);
    });
  }

  window.addEventListener('keydown', handleKeyDown);
  activeClose = closeModal;

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop && allowDismiss) {
      closeModal();
    }
  });

  renderModal();
  if (storage.getPlayers().length === 0) {
    window.setTimeout(() => backdrop.querySelector('#player-name-input')?.focus(), 30);
  }

  return closeModal;
}
