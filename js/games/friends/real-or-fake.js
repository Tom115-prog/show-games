/**
 * Game #5: "Echt oder erfunden? – The One Where…"
 * Pits real TVMaze episodes against curated 90s-authentic fake episode titles.
 */

import { loadLocalJson } from '../../core/tvmaze.js';
import {
  escapeHtml,
  extractYear,
  formatEpisodeCode,
  normalizeTitle,
  shuffle,
  truncateText,
} from '../../core/utils.js';

const MODES = [
  { id: 'endless', label: 'Endless (3 Leben)' },
  { id: 'sprint', label: '10er-Runde' },
];

const MAX_LIVES = 3;
const SPRINT_ROUNDS = 10;

export async function mount(container, { show, game, showData, storage, ui }) {
  const rawFakes = await loadLocalJson(`./data/${show.id}/fake-titles.json`);

  // Keep real episodes starting with "The One" so "The Pilot" doesn't give itself away
  const allRealEpisodes = (showData?.episodes || []).filter(
    (ep) => ep?.name && /^the one\b/i.test(ep.name.trim())
  );
  const realNormalizedSet = new Set(allRealEpisodes.map((ep) => normalizeTitle(ep.name)));

  // Guarantee zero accidental collisions between fake titles and live TVMaze episodes
  const allFakeTitles = (Array.isArray(rawFakes) ? rawFakes : []).filter(
    (item) => item?.title && !realNormalizedSet.has(normalizeTitle(item.title))
  );

  let mode = 'endless'; // 'endless' | 'sprint'
  let realDeck = [];
  let fakeDeck = [];
  let currentCard = null; // { isReal, title, episode?, gag? }
  let consecutiveSameType = 0;
  let lastType = null;

  let score = 0;
  let lives = MAX_LIVES;
  let streak = 0;
  let bestStreak = 0;
  let correctCount = 0;
  let answeredCount = 0;
  let phase = 'playing'; // 'playing' | 'answered' | 'gameover'
  let lastAnswer = null; // { pickedReal, isCorrect, earnedPoints }
  let savedResult = null;
  let destroyed = false;

  function getStats() {
    return storage.getGameStats(show.id, game.id);
  }

  function refillRealDeck() {
    realDeck = shuffle(allRealEpisodes);
  }

  function refillFakeDeck() {
    fakeDeck = shuffle(allFakeTitles);
  }

  function pickNextType() {
    if (consecutiveSameType >= 2 && lastType !== null) {
      return !lastType;
    }
    return Math.random() < 0.5;
  }

  function drawNextCard() {
    let isReal = pickNextType();
    if (isReal && allRealEpisodes.length === 0) isReal = false;
    if (!isReal && allFakeTitles.length === 0) isReal = true;

    if (isReal === lastType) {
      consecutiveSameType += 1;
    } else {
      lastType = isReal;
      consecutiveSameType = 1;
    }

    if (isReal) {
      if (realDeck.length === 0) refillRealDeck();
      const episode = realDeck.pop();
      currentCard = {
        isReal: true,
        title: episode.name,
        episode,
      };
    } else {
      if (fakeDeck.length === 0) refillFakeDeck();
      const fake = fakeDeck.pop();
      currentCard = {
        isReal: false,
        title: fake.title,
        gag: fake.gag,
      };
    }

    phase = 'playing';
    lastAnswer = null;
  }

  function startNewRun(newMode = mode) {
    mode = newMode;
    score = 0;
    lives = MAX_LIVES;
    streak = 0;
    bestStreak = 0;
    correctCount = 0;
    answeredCount = 0;
    consecutiveSameType = 0;
    lastType = null;
    savedResult = null;
    refillRealDeck();
    refillFakeDeck();
    drawNextCard();
    render();
  }

  function finishRun() {
    phase = 'gameover';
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
  }

  function handleGuess(pickedReal, triggerEl) {
    if (phase !== 'playing' || !currentCard) return;

    const isCorrect = pickedReal === currentCard.isReal;
    answeredCount += 1;

    if (isCorrect) {
      correctCount += 1;
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
      const streakBonus = streak >= 3 ? Math.min(100, (streak - 2) * 25) : 0;
      const earnedPoints = 100 + streakBonus;
      score += earnedPoints;
      lastAnswer = { pickedReal, isCorrect: true, earnedPoints, streakBonus };
      if (streak > 0 && streak % 5 === 0) {
        ui.triggerMiniConfetti(triggerEl);
        ui.showToast(`🔥 ${streak}er-Streak! Weiter so!`, 'success');
      }
    } else {
      streak = 0;
      if (mode === 'endless') {
        lives = Math.max(0, lives - 1);
      }
      lastAnswer = { pickedReal, isCorrect: false, earnedPoints: 0, streakBonus: 0 };
    }

    phase = 'answered';
    render();
  }

  function handleNext() {
    if (phase !== 'answered') return;
    if (mode === 'endless' && lives <= 0) {
      finishRun();
      return;
    }
    if (mode === 'sprint' && answeredCount >= SPRINT_ROUNDS) {
      finishRun();
      return;
    }
    drawNextCard();
    render();
  }

  function handleKeyDown(event) {
    if (destroyed) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const key = event.key.toLowerCase();
    if (phase === 'playing') {
      if (key === 'a' || event.key === 'ArrowLeft') {
        event.preventDefault();
        handleGuess(true, container.querySelector('#btn-pick-real'));
      } else if (key === 'd' || event.key === 'ArrowRight') {
        event.preventDefault();
        handleGuess(false, container.querySelector('#btn-pick-fake'));
      }
      return;
    }

    if (phase === 'answered' && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      handleNext();
      return;
    }

    if (phase === 'gameover' && event.key === 'Enter') {
      event.preventDefault();
      startNewRun();
    }
  }

  function renderRealReveal(episode) {
    const code = formatEpisodeCode(episode.season, episode.number);
    const year = extractYear(episode.airdate);
    const caption = year ? `${code} · ${year}` : code;
    const summaryText = episode.summary
      ? truncateText(episode.summary, 240)
      : 'Eine echte Friends-Folge aus dem offiziellen TVMaze-Episodenguide.';

    const photoHtml = episode.image
      ? `<img src="${escapeHtml(episode.image)}" alt="Standbild aus ${escapeHtml(episode.name)}" loading="lazy" decoding="async" data-fallback-code="${escapeHtml(code)}">`
      : `<div class="polaroid-fallback">📺 ${escapeHtml(code)}</div>`;

    return `
      <div class="polaroid-reveal">
        <div class="polaroid">
          <div class="polaroid-photo">${photoHtml}</div>
          <div class="polaroid-caption">${escapeHtml(caption)}</div>
        </div>
        <div class="episode-details">
          <div class="episode-badges">
            <span class="pill pill-green">Echte Folge!</span>
            <span class="pill pill-purple">${escapeHtml(code)}</span>
            ${
              episode.rating
                ? `<span class="pill pill-yellow">${ui.starSvg()} ${Number(episode.rating).toFixed(1)}</span>`
                : ''
            }
          </div>
          <p class="episode-summary">${escapeHtml(summaryText)}</p>
        </div>
      </div>
    `;
  }

  function renderFakeReveal(gag) {
    return `
      <div class="fake-reveal">
        <div class="fake-stamp">Frei erfunden</div>
        <p class="feedback-copy" style="flex: 1;">${escapeHtml(gag || 'Klingt verdächtig nach Friends, wurde aber nie gedreht!')}</p>
      </div>
    `;
  }

  function renderSummary() {
    const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    const isNewBest = Boolean(savedResult?.isNewHighScore);
    const headline = isNewBest
      ? 'Neuer Highscore!'
      : accuracy >= 80
        ? 'Echter TV-Guide-Profi!'
        : accuracy >= 50
          ? 'Solide Couch-Performance!'
          : 'Zeit für einen Rewatch!';

    return `
      <section class="summary-card">
        ${isNewBest ? '<span class="pill pill-yellow">🏆 Neuer Rekord</span>' : `<span class="pill pill-purple">${mode === 'sprint' ? '10er-Runde beendet' : 'Runde beendet'}</span>`}
        <h2>${escapeHtml(headline)}</h2>
        <p class="summary-subtitle">
          Du hast <strong>${correctCount}</strong> von <strong>${answeredCount}</strong> Episodentiteln richtig eingeschätzt.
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
    const roundDisplay =
      mode === 'sprint'
        ? `${Math.min(answeredCount + (phase === 'playing' ? 1 : 0), SPRINT_ROUNDS)} / ${SPRINT_ROUNDS}`
        : ui.renderCoffeeLives(lives, MAX_LIVES);

    const modePillsHtml = MODES.map(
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
      <div class="game-hud" aria-label="Spielstatus">
        <div class="hud-box">
          <span class="hud-label">${mode === 'sprint' ? 'Runde' : 'Kaffee-Leben'}</span>
          <div class="hud-value">${roundDisplay}</div>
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
    } else if (currentCard) {
      const realClasses = ['choice-btn', 'choice-btn-real'];
      const fakeClasses = ['choice-btn', 'choice-btn-fake'];
      if (phase === 'answered' && lastAnswer) {
        if (lastAnswer.pickedReal) {
          realClasses.push(lastAnswer.isCorrect ? 'is-picked-correct' : 'is-picked-wrong');
          fakeClasses.push('is-unpicked');
        } else {
          fakeClasses.push(lastAnswer.isCorrect ? 'is-picked-correct' : 'is-picked-wrong');
          realClasses.push('is-unpicked');
        }
      }

      const isLastTurn =
        (mode === 'endless' && lives <= 0) ||
        (mode === 'sprint' && answeredCount >= SPRINT_ROUNDS);

      const feedbackHtml =
        phase === 'answered' && lastAnswer
          ? `
            <section class="feedback-card ${lastAnswer.isCorrect ? 'is-correct' : 'is-wrong'}" aria-live="polite">
              <div class="feedback-head">
                <div class="feedback-verdict">
                  ${
                    lastAnswer.isCorrect
                      ? `Richtig! +${lastAnswer.earnedPoints} Punkte${lastAnswer.streakBonus ? ` (inkl. +${lastAnswer.streakBonus} Streak-Bonus)` : ''}`
                      : 'Daneben!'
                  }
                </div>
                <span class="pill ${currentCard.isReal ? 'pill-green' : 'pill-red'}">
                  ${currentCard.isReal ? 'War echt' : 'War erfunden'}
                </span>
              </div>
              ${
                currentCard.isReal
                  ? renderRealReveal(currentCard.episode)
                  : renderFakeReveal(currentCard.gag)
              }
              <div class="feedback-actions">
                <button type="button" class="btn btn-primary" id="next-episode-btn">
                  <span>${isLastTurn ? 'Auswertung ansehen' : 'Nächste Folge'}</span>
                  ${ui.arrowRightSvg()}
                </button>
              </div>
            </section>
          `
          : '';

      bodyHtml = `
        <section class="tvguide-card">
          <div class="tvguide-strip">
            <span class="tvguide-channel">
              ${ui.friendsDotsHtml()}
              <span>NBC · 90s TV Guide</span>
            </span>
            <span>Donnerstag · 20:00 Uhr</span>
          </div>
          <div class="tvguide-body">
            <p class="tvguide-eyebrow">Echte Friends-Folge oder erfunden?</p>
            <h2 class="tvguide-title">„${escapeHtml(currentCard.title)}“</h2>
          </div>
        </section>

        <div class="choice-row">
          <button type="button" class="${realClasses.join(' ')}" id="btn-pick-real" ${phase === 'answered' ? 'disabled' : ''}>
            <span>✓ Echte Folge!</span>
            <span class="choice-key" aria-hidden="true">A</span>
          </button>
          <button type="button" class="${fakeClasses.join(' ')}" id="btn-pick-fake" ${phase === 'answered' ? 'disabled' : ''}>
            <span>✕ Erfunden!</span>
            <span class="choice-key" aria-hidden="true">D</span>
          </button>
        </div>

        ${feedbackHtml}

        <p class="keyboard-hint">
          Tipp: <kbd>A</kbd> / <kbd>←</kbd> für „Echte Folge!“ · <kbd>D</kbd> / <kbd>→</kbd> für „Erfunden!“ · <kbd>Enter</kbd> für weiter
        </p>
      `;
    }

    container.innerHTML = `
      <div class="game-stage">
        <div class="game-topbar">
          <div class="game-title-block">
            <h1>📺 Echt oder erfunden?</h1>
            <p>Alle ${allRealEpisodes.length} „The One…“-Episoden gegen fiese 90s-Fakes.</p>
          </div>
          <div class="mode-pills" role="group" aria-label="Spielmodus wählen">
            ${modePillsHtml}
          </div>
        </div>
        ${hudHtml}
        ${bodyHtml}
      </div>
    `;

    // Safe Polaroid image error fallback
    container.querySelectorAll('img[data-fallback-code]').forEach((img) => {
      img.addEventListener(
        'error',
        () => {
          const code = img.getAttribute('data-fallback-code') || 'Friends';
          const fallback = document.createElement('div');
          fallback.className = 'polaroid-fallback';
          fallback.textContent = `📺 ${code}`;
          img.replaceWith(fallback);
        },
        { once: true }
      );
    });

    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.getAttribute('data-mode');
        if (nextMode && (nextMode !== mode || phase === 'gameover')) {
          startNewRun(nextMode);
        }
      });
    });

    container.querySelector('#btn-pick-real')?.addEventListener('click', (e) => {
      handleGuess(true, e.currentTarget);
    });
    container.querySelector('#btn-pick-fake')?.addEventListener('click', (e) => {
      handleGuess(false, e.currentTarget);
    });
    container.querySelector('#next-episode-btn')?.addEventListener('click', handleNext);
    container.querySelector('#play-again-btn')?.addEventListener('click', () => startNewRun());
  }

  window.addEventListener('keydown', handleKeyDown);
  startNewRun('endless');

  return {
    unmount() {
      destroyed = true;
      window.removeEventListener('keydown', handleKeyDown);
    },
  };
}
