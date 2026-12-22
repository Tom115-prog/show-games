/**
 * Shared Game Engine: "Higher or Lower" — Official IMDb Fan-Rating Duel.
 * Uses data/<showId>/ratings.json + HD stills from imagePool.
 */

import { loadLocalJson } from '../../core/tvmaze.js';
import { createFairEpisodeDeck, loadImagePool } from '../../core/imagePool.js';
import {
  escapeHtml,
  extractYear,
  formatEpisodeCode,
  truncateText,
} from '../../core/utils.js';

const MODES = [
  { id: 'relaxed', label: '3 Leben', lives: 3 },
  { id: 'classic', label: '1 Leben (Classic)', lives: 1 },
];

function formatVotes(votes) {
  const num = Number(votes) || 0;
  if (num <= 0) return '';
  return `${num.toLocaleString('de-DE')} Stimmen`;
}

export function createHigherOrLowerGame(config) {
  const lifeTheme = config.lifeTheme || 'coffee';
  const copy = config.higherOrLower || {};

  async function mount(container, { show, game, showData, storage, ui }) {
    const [{ episodesWithImages }, ratingsPayload] = await Promise.all([
      loadImagePool(show.id, showData),
      loadLocalJson(`./data/${show.id}/ratings.json`).catch(() => ({ ratings: {} })),
    ]);

    const ratingsMap = ratingsPayload?.ratings || {};
    const ratingSource = ratingsPayload?.source === 'imdb' ? 'IMDb' : 'TMDB';

    const ratedEpisodes = episodesWithImages
      .map((entry) => {
        const ep = entry.episode;
        const imdbEntry = ratingsMap[`${ep.season}-${ep.number}`];
        const rating = imdbEntry?.rating ?? (ep.rating != null ? Number(ep.rating) : null);
        const votes = imdbEntry?.votes ?? 0;
        if (rating == null || Number.isNaN(Number(rating))) return null;
        const enrichedEp = {
          ...ep,
          imdbRating: Number(rating),
          imdbVotes: Number(votes),
        };
        return {
          episode: enrichedEp,
          stills: entry.stills.map((still) => ({ ...still, episode: enrichedEp })),
        };
      })
      .filter(Boolean);

    if (ratedEpisodes.length < 4) {
      container.innerHTML = `
        <div class="summary-card">
          <h2>Zu wenige Episoden-Ratings gefunden</h2>
          <p class="summary-subtitle">Bitte prüfe deine Verbindung und lade die ${escapeHtml(show.title)}-Übersicht neu.</p>
          <a href="#/${encodeURIComponent(show.id)}" class="btn btn-primary">Zurück zu ${escapeHtml(show.title)}</a>
        </div>
      `;
      return { unmount() {} };
    }

    const ratedByKey = new Map(
      ratedEpisodes.map((entry) => [`${entry.episode.season}-${entry.episode.number}`, entry])
    );
    const fairDeck = createFairEpisodeDeck(ratedEpisodes);

    function pickStillFor(entry) {
      if (!entry?.stills?.length) return null;
      return entry.stills[Math.floor(Math.random() * entry.stills.length)];
    }

    let mode = 'relaxed';
    let score = 0;
    let lives = 3;
    let streak = 0;
    let bestStreak = 0;
    let correctCount = 0;
    let answeredCount = 0;
    let usedIds = [];
    let leftCard = null;
    let rightCard = null;
    let phase = 'playing'; // 'playing' | 'revealed' | 'gameover'
    let lastAnswer = null;
    let savedResult = null;
    let expandedSummaries = { left: false, right: false };
    let destroyed = false;

    function maxLivesForMode(m = mode) {
      return m === 'classic' ? 1 : 3;
    }

    function getStats() {
      return storage.getGameStats(show.id, game.id);
    }

    function toCard(still) {
      if (!still) return null;
      return {
        episode: still.episode,
        fullUrl: still.fullUrl,
        thumbUrl: still.thumbUrl,
      };
    }

    function pickChallenger(referenceEp) {
      const usedSet = new Set(usedIds);
      const unused = ratedEpisodes.filter((e) => !usedSet.has(e.episode.id));
      const pool =
        unused.length > 0 ? unused : ratedEpisodes.filter((e) => e.episode.id !== referenceEp.id);
      if (unused.length === 0) {
        usedIds = [referenceEp.id];
      }

      const clearGap = pool.filter(
        (e) => Math.abs(e.episode.imdbRating - referenceEp.imdbRating) >= 0.3
      );
      const mediumGap = pool.filter(
        (e) => Math.abs(e.episode.imdbRating - referenceEp.imdbRating) >= 0.1
      );
      const finalPool = clearGap.length >= 3 ? clearGap : mediumGap.length >= 2 ? mediumGap : pool;
      const chosenEntry = finalPool[Math.floor(Math.random() * finalPool.length)];
      const still = pickStillFor(chosenEntry);
      if (!usedIds.includes(still.episode.id)) usedIds.push(still.episode.id);
      return toCard(still);
    }

    function persistSession() {
      if (phase === 'gameover' || !leftCard || !rightCard) {
        storage.clearGameSession(show.id, game.id);
        return;
      }
      storage.saveGameSession(show.id, game.id, {
        mode,
        score,
        lives,
        streak,
        bestStreak,
        correctCount,
        answeredCount,
        usedIds: usedIds.slice(-240),
        leftRef: {
          season: leftCard.episode.season,
          number: leftCard.episode.number,
          fullUrl: leftCard.fullUrl,
          thumbUrl: leftCard.thumbUrl,
        },
        rightRef: {
          season: rightCard.episode.season,
          number: rightCard.episode.number,
          fullUrl: rightCard.fullUrl,
          thumbUrl: rightCard.thumbUrl,
        },
        phase,
        lastAnswer,
      });
    }

    function getNumericRating(cardOrEp) {
      const ep = cardOrEp?.episode || cardOrEp;
      const val = Number(ep?.imdbRating);
      return Number.isFinite(val) ? val : null;
    }

    function startNewRun(newMode = mode) {
      mode = newMode === 'classic' ? 'classic' : 'relaxed';
      score = 0;
      lives = maxLivesForMode(mode);
      streak = 0;
      bestStreak = 0;
      correctCount = 0;
      answeredCount = 0;
      usedIds = [];
      savedResult = null;
      phase = 'playing';
      lastAnswer = null;
      expandedSummaries = { left: false, right: false };

      const firstStill = fairDeck.next();
      leftCard = toCard(firstStill);
      usedIds.push(leftCard.episode.id);
      rightCard = pickChallenger(leftCard.episode);

      storage.clearGameSession(show.id, game.id);
      persistSession();
      render();
    }

    function tryRestoreSession() {
      const saved = storage.loadGameSession(show.id, game.id);
      if (!saved?.leftRef || !saved?.rightRef) return false;
      const leftEntry = ratedByKey.get(`${saved.leftRef.season}-${saved.leftRef.number}`);
      const rightEntry = ratedByKey.get(`${saved.rightRef.season}-${saved.rightRef.number}`);
      if (!leftEntry || !rightEntry) {
        storage.clearGameSession(show.id, game.id);
        return false;
      }
      if (getNumericRating(leftEntry) == null || getNumericRating(rightEntry) == null) {
        storage.clearGameSession(show.id, game.id);
        return false;
      }

      mode = saved.mode === 'classic' ? 'classic' : 'relaxed';
      score = Number(saved.score) || 0;
      lives = Math.max(0, Math.min(maxLivesForMode(mode), Number(saved.lives) ?? maxLivesForMode(mode)));
      streak = Number(saved.streak) || 0;
      bestStreak = Number(saved.bestStreak) || 0;
      correctCount = Number(saved.correctCount) || 0;
      answeredCount = Number(saved.answeredCount) || 0;
      usedIds = Array.isArray(saved.usedIds) ? saved.usedIds : [leftEntry.episode.id, rightEntry.episode.id];
      leftCard = {
        episode: leftEntry.episode,
        fullUrl: saved.leftRef.fullUrl || leftEntry.stills[0].fullUrl,
        thumbUrl: saved.leftRef.thumbUrl || leftEntry.stills[0].thumbUrl,
      };
      rightCard = {
        episode: rightEntry.episode,
        fullUrl: saved.rightRef.fullUrl || rightEntry.stills[0].fullUrl,
        thumbUrl: saved.rightRef.thumbUrl || rightEntry.stills[0].thumbUrl,
      };
      phase = saved.phase === 'revealed' ? 'revealed' : 'playing';
      lastAnswer = saved.lastAnswer || null;
      expandedSummaries = { left: false, right: false };
      return true;
    }

    function handleGuess(choice, triggerEl) {
      if (phase !== 'playing' || !leftCard || !rightCard) return;

      const lRating = getNumericRating(leftCard);
      const rRating = getNumericRating(rightCard);
      if (lRating == null || rRating == null) {
        startNewRun();
        return;
      }
      const isTie = Math.abs(lRating - rRating) < 0.05;
      const isCorrect = isTie || (choice === 'higher' ? rRating > lRating : rRating < lRating);

      answeredCount += 1;
      if (isCorrect) {
        correctCount += 1;
        streak += 1;
        bestStreak = Math.max(bestStreak, streak);
        score += 100;
        storage.syncLiveHighScore(show.id, game.id, { score, bestStreak });
        if (streak > 0 && streak % 5 === 0) {
          ui.triggerMiniConfetti(triggerEl);
          const msg =
            typeof copy.streakToast === 'function'
              ? copy.streakToast(streak)
              : `⭐ ${streak}er-Streak! Starkes Gespür!`;
          ui.showToast(msg, 'success');
        }
      } else {
        streak = 0;
        lives = Math.max(0, lives - 1);
      }

      lastAnswer = { choice, isCorrect, isTie };
      phase = 'revealed';
      persistSession();
      render();
    }

    function handleNext() {
      if (phase !== 'revealed') return;
      if (lives <= 0) {
        phase = 'gameover';
        storage.clearGameSession(show.id, game.id);
        savedResult = storage.recordGameResult(show.id, game.id, {
          score,
          bestStreak,
          correct: correctCount,
          total: answeredCount,
        });
        render();
        if (savedResult.isNewHighScore) {
          ui.triggerMiniConfetti(container.querySelector('.summary-card'));
        }
        return;
      }
      leftCard = rightCard;
      rightCard = pickChallenger(leftCard.episode);
      phase = 'playing';
      lastAnswer = null;
      expandedSummaries = { left: false, right: false };
      persistSession();
      render();
    }

    function handleKeyDown(event) {
      if (destroyed) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;

      const key = event.key.toLowerCase();
      if (phase === 'playing') {
        if (key === 'w' || event.key === 'ArrowUp') {
          event.preventDefault();
          handleGuess('higher', container.querySelector('#btn-higher'));
        } else if (key === 's' || event.key === 'ArrowDown') {
          event.preventDefault();
          handleGuess('lower', container.querySelector('#btn-lower'));
        }
        return;
      }
      if (phase === 'revealed' && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        handleNext();
        return;
      }
      if (phase === 'gameover' && event.key === 'Enter') {
        event.preventDefault();
        startNewRun();
      }
    }

    function renderDuelCard(card, { revealRating, side }) {
      const ep = card.episode;
      const code = formatEpisodeCode(ep.season, ep.number);
      const year = extractYear(ep.airdate);
      const votesText = formatVotes(ep.imdbVotes);
      const numericRating = getNumericRating(ep);
      const rawSummary = String(ep.summary || '').trim() || copy.fallbackSummary || `Eine Folge aus ${show.title}.`;
      const needsToggle = rawSummary.length > 190;
      const isExpanded = Boolean(expandedSummaries[side]);
      const displaySummary = needsToggle && !isExpanded ? truncateText(rawSummary, 190) : rawSummary;

      const ratingHtml = revealRating
        ? `
          <div class="duel-rating-box ${side === 'right' && lastAnswer ? (lastAnswer.isCorrect ? 'is-right' : 'is-wrong') : ''}">
            <span class="duel-rating-label">${escapeHtml(ratingSource)}-Rating</span>
            <div class="duel-rating-value">${ui.starSvg()} ${numericRating != null ? numericRating.toFixed(1) : 'k. A.'}</div>
            ${votesText ? `<span class="duel-rating-votes">${escapeHtml(votesText)}</span>` : ''}
          </div>
        `
        : `
          <div class="duel-rating-box is-hidden">
            <span class="duel-rating-label">${escapeHtml(ratingSource)}-Rating</span>
            <div class="duel-rating-value">? / 10</div>
            <div class="duel-actions">
              <button type="button" class="choice-btn choice-btn-real duel-btn" id="btn-higher">▲ Höher</button>
              <button type="button" class="choice-btn choice-btn-fake duel-btn" id="btn-lower">▼ Niedriger</button>
            </div>
          </div>
        `;

      return `
        <article class="card duel-card">
          <div class="duel-img-wrap">
            <img
              src="${escapeHtml(card.fullUrl)}"
              alt="Standbild aus ${escapeHtml(ep.name)}"
              class="duel-img"
              data-thumb="${escapeHtml(card.thumbUrl || '')}"
              data-code="${escapeHtml(code)}"
              decoding="async"
            >
            <span class="duel-ep-badge">${escapeHtml(code)}${year ? ` · ${escapeHtml(year)}` : ''}</span>
          </div>
          <div class="duel-body">
            <h2 class="duel-title">„${escapeHtml(ep.name)}“</h2>
            <p class="duel-summary">
              ${escapeHtml(displaySummary)}
              ${
                needsToggle
                  ? `<button type="button" class="duel-summary-toggle" data-toggle-summary="${side}">${isExpanded ? 'Weniger anzeigen' : 'Mehr lesen'}</button>`
                  : ''
              }
            </p>
            ${ratingHtml}
          </div>
        </article>
      `;
    }

    function renderSummary() {
      const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
      const isNewBest = Boolean(savedResult?.isNewHighScore);
      const hl = copy.summaryHeadlines || {};
      const headline = isNewBest
        ? hl.newBest || 'Neuer Rekord!'
        : correctCount >= 8
          ? hl.high || 'Starkes Rating-Gespür!'
          : hl.mid || 'Gute Runde!';

      return `
        <section class="summary-card">
          ${isNewBest ? '<span class="pill pill-yellow">🏆 Neuer Highscore</span>' : '<span class="pill pill-purple">Duell beendet</span>'}
          <h2>${escapeHtml(headline)}</h2>
          <p class="summary-subtitle">
            Du hast <strong>${correctCount}</strong> von <strong>${answeredCount}</strong> ${escapeHtml(ratingSource)}-Duellen richtig eingeschätzt.
          </p>
          <div class="summary-grid">
            <div class="summary-stat">
              <div class="summary-stat-value">${score}</div>
              <div class="summary-stat-label">Punkte</div>
            </div>
            <div class="summary-stat">
              <div class="summary-stat-value">${bestStreak}</div>
              <div class="summary-stat-label">Bester Streak</div>
            </div>
            <div class="summary-stat">
              <div class="summary-stat-value">${accuracy}%</div>
              <div class="summary-stat-label">Trefferquote</div>
            </div>
          </div>
          <div class="summary-actions">
            <button type="button" class="btn btn-primary" id="play-again-btn">Nochmal spielen</button>
            <a href="#/${encodeURIComponent(show.id)}" class="btn btn-secondary">Zurück zu ${escapeHtml(show.title)}</a>
          </div>
        </section>
      `;
    }

    function render() {
      if (destroyed) return;
      const stats = getStats();
      const displayHigh = Math.max(stats.highScore, score);
      const maxLives = maxLivesForMode(mode);

      const pillsHtml = MODES.map(
        (m) => `
          <button
            type="button"
            class="mode-pill ${mode === m.id ? 'is-active' : ''}"
            data-mode="${m.id}"
            aria-pressed="${mode === m.id}"
          >${escapeHtml(m.label)}</button>
        `
      ).join('');

      const hudHtml = `
        <div class="game-hud game-hud-compact" aria-label="Spielstatus">
          <div class="hud-box">
            <span class="hud-label">Leben</span>
            <div class="hud-value">${ui.renderShowLives(lives, maxLives, lifeTheme)}</div>
          </div>
          <div class="hud-box">
            <span class="hud-label">Punkte</span>
            <div class="hud-value">${score}</div>
          </div>
          <div class="hud-box">
            <span class="hud-label">Streak</span>
            <div class="hud-value">${streak}</div>
          </div>
          <div class="hud-box">
            <span class="hud-label">Highscore</span>
            <div class="hud-value">${displayHigh}</div>
          </div>
        </div>
      `;

      let bodyHtml = '';
      if (phase === 'gameover') {
        bodyHtml = renderSummary();
      } else if (leftCard && rightCard) {
        const diffText =
          phase === 'revealed'
            ? (() => {
                const d = Math.abs(rightCard.episode.imdbRating - leftCard.episode.imdbRating).toFixed(1);
                return lastAnswer?.isTie
                  ? 'Gleichstand! Zählt als richtig.'
                  : `Unterschied: ${d} Punkte (${leftCard.episode.imdbRating.toFixed(1)} vs. ${rightCard.episode.imdbRating.toFixed(1)})`;
              })()
            : '';

        bodyHtml = `
          <div class="duel-grid">
            ${renderDuelCard(leftCard, { revealRating: true, side: 'left' })}
            <div class="duel-vs-badge" aria-hidden="true">VS</div>
            ${renderDuelCard(rightCard, { revealRating: phase === 'revealed', side: 'right' })}
          </div>

          ${
            phase === 'revealed' && lastAnswer
              ? `
                <section class="feedback-card ${lastAnswer.isCorrect ? 'is-correct' : 'is-wrong'}" aria-live="polite">
                  <div class="feedback-head">
                    <div class="feedback-verdict">
                      ${lastAnswer.isCorrect ? 'Richtig! +100 Punkte' : 'Knapp daneben!'}
                    </div>
                    <span class="pill ${lastAnswer.isCorrect ? 'pill-green' : 'pill-red'}">${escapeHtml(ratingSource)}-Duell</span>
                  </div>
                  <p class="feedback-copy">${escapeHtml(diffText)}</p>
                  <div class="feedback-actions">
                    <button type="button" class="btn btn-primary" id="next-duel-btn">
                      <span>${lives > 0 ? 'Nächstes Duell' : 'Auswertung ansehen'}</span>
                      ${ui.arrowRightSvg()}
                    </button>
                  </div>
                </section>
              `
              : ''
          }

          <p class="keyboard-hint">
            Tipp: <kbd>↑</kbd> / <kbd>W</kbd> für Höher · <kbd>↓</kbd> / <kbd>S</kbd> für Niedriger · <kbd>Enter</kbd> für weiter
          </p>
        `;
      }

      const subtitleText =
        typeof copy.subtitle === 'function'
          ? copy.subtitle(ratedEpisodes.length, ratingSource)
          : `${ratedEpisodes.length} Folgen mit echten ${ratingSource}-Fan-Ratings im direkten Duell.`;

      container.innerHTML = `
        <div class="game-stage game-stage-wide">
          <div class="game-topbar">
            <div class="game-title-block">
              <h1>${escapeHtml(copy.icon || '⭐')} ${escapeHtml(copy.title || 'Higher or Lower')}</h1>
              <p>${escapeHtml(subtitleText)}</p>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem;">
              <div class="mode-pills" role="group" aria-label="Modus wählen">
                ${pillsHtml}
              </div>
              ${phase !== 'gameover' ? '<button type="button" class="btn btn-secondary btn-sm" id="restart-run-btn">Neu starten</button>' : ''}
            </div>
          </div>
          ${hudHtml}
          ${bodyHtml}
        </div>
      `;

      container.querySelectorAll('img.duel-img').forEach((img) => {
        img.addEventListener('error', () => {
          const thumb = img.getAttribute('data-thumb');
          if (thumb && img.dataset.triedThumb !== '1' && img.src !== thumb) {
            img.dataset.triedThumb = '1';
            img.src = thumb;
            return;
          }
          const fallback = document.createElement('div');
          fallback.className = 'polaroid-fallback';
          fallback.textContent = `📺 ${img.getAttribute('data-code') || show.title}`;
          img.replaceWith(fallback);
        });
      });

      container.querySelectorAll('[data-toggle-summary]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const side = btn.getAttribute('data-toggle-summary');
          if (side === 'left' || side === 'right') {
            expandedSummaries[side] = !expandedSummaries[side];
            render();
          }
        });
      });

      container.querySelectorAll('[data-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextMode = btn.getAttribute('data-mode');
          if (nextMode && (nextMode !== mode || phase === 'gameover')) {
            startNewRun(nextMode);
          }
        });
      });

      container.querySelector('#btn-higher')?.addEventListener('click', (e) => {
        handleGuess('higher', e.currentTarget);
      });
      container.querySelector('#btn-lower')?.addEventListener('click', (e) => {
        handleGuess('lower', e.currentTarget);
      });
      container.querySelector('#next-duel-btn')?.addEventListener('click', handleNext);
      container.querySelector('#restart-run-btn')?.addEventListener('click', () => startNewRun());
      container.querySelector('#play-again-btn')?.addEventListener('click', () => startNewRun());
    }

    window.addEventListener('keydown', handleKeyDown);
    if (tryRestoreSession()) {
      render();
      ui.showToast(copy.restoreToast || 'Laufendes Duell fortgesetzt! ⭐');
    } else {
      startNewRun('relaxed');
    }

    return {
      unmount() {
        destroyed = true;
        window.removeEventListener('keydown', handleKeyDown);
      },
    };
  }

  return { mount };
}
