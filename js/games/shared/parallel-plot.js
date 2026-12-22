/**
 * Shared Game Engine: "Parallel-Plot" — Zero-Backend A/B-Plot Game.
 * Uses data/<showId>/subplots.json in two modes:
 *   1. Quiz mode (4 options matching Plot A -> Plot B or vice versa)
 *   2. Mix mode (match 3 Plot-A / Plot-B pairs from the same episodes)
 */

import { loadLocalJson } from '../../core/tvmaze.js';
import { loadImagePool } from '../../core/imagePool.js';
import {
  escapeHtml,
  extractYear,
  formatEpisodeCode,
  shuffle,
} from '../../core/utils.js';

const MAX_LIVES = 3;

export function createParallelPlotGame(config) {
  const lifeTheme = config.lifeTheme || 'coffee';
  const copy = config.parallelPlot || {};
  const modesCopy = copy.modes || {};
  const MODES = [
    { id: 'quiz', label: modesCopy.quizLabel || 'Was machten die anderen?' },
    { id: 'mix', label: modesCopy.mixLabel || 'Plot-Mix (3 Paare)' },
  ];

  async function mount(container, { show, game, showData, storage, ui }) {
    const [subplots, { episodesWithImages }] = await Promise.all([
      loadLocalJson(`./data/${show.id}/subplots.json`),
      loadImagePool(show.id, showData),
    ]);

    if (!Array.isArray(subplots) || subplots.length < 6) {
      container.innerHTML = `
        <div class="summary-card">
          <h2>Keine Parallel-Plots verfügbar</h2>
          <p class="summary-subtitle">Die Subplot-Datenbank konnte nicht geladen werden.</p>
          <a href="#/${encodeURIComponent(show.id)}" class="btn btn-primary">Zurück zu ${escapeHtml(show.title)}</a>
        </div>
      `;
      return { unmount() {} };
    }

    const byId = new Map(subplots.map((sp) => [sp.id, sp]));
    const epStillMap = new Map(
      episodesWithImages.map((e) => [`${e.episode.season}-${e.episode.number}`, e])
    );

    function getEpisodeVisual(season, episode) {
      const entry = epStillMap.get(`${season}-${episode}`);
      if (!entry) return null;
      const still = entry.stills[0];
      return {
        url: still.fullUrl || still.thumbUrl,
        thumbUrl: still.thumbUrl || still.fullUrl,
        airdate: entry.episode.airdate,
        rating: entry.episode.rating,
      };
    }

    let mode = 'quiz';
    let score = 0;
    let lives = MAX_LIVES;
    let streak = 0;
    let bestStreak = 0;
    let correctCount = 0;
    let answeredCount = 0;
    let usedIds = [];
    let savedResult = null;
    let destroyed = false;

    let currentQuiz = null;
    let currentMix = null;
    let phase = 'playing'; // 'playing' | 'answered' | 'board_done' | 'gameover'

    function getStats() {
      return storage.getGameStats(show.id, game.id);
    }

    function drawUnused(count = 1) {
      const usedSet = new Set(usedIds);
      let pool = subplots.filter((sp) => !usedSet.has(sp.id));
      if (pool.length < count) {
        usedIds = [];
        pool = [...subplots];
      }
      const picked = shuffle(pool).slice(0, count);
      for (const sp of picked) {
        if (!usedIds.includes(sp.id)) usedIds.push(sp.id);
      }
      return picked;
    }

    function persistSession() {
      if (phase === 'gameover') {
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
        usedIds: usedIds.slice(-180),
        phase,
        currentQuiz,
        currentMix: currentMix
          ? {
              pairIds: currentMix.pairIds,
              rightOrder: currentMix.rightOrder,
              matchedIds: currentMix.matchedIds,
              mistakes: currentMix.mistakes,
            }
          : null,
      });
    }

    function setupQuizTurn() {
      const [target] = drawUnused(1);
      const distractors = shuffle(subplots.filter((sp) => sp.id !== target.id)).slice(0, 3);
      const flipPlots = Math.random() < 0.5;
      const options = shuffle([
        { epId: target.id, text: flipPlots ? target.plotA : target.plotB },
        ...distractors.map((d) => ({ epId: d.id, text: flipPlots ? d.plotA : d.plotB })),
      ]);

      currentQuiz = {
        targetId: target.id,
        flipPlots,
        options,
        hintUsed: false,
        lastAnswer: null,
      };
      phase = 'playing';
      persistSession();
    }

    function setupMixBoard() {
      const trio = drawUnused(3);
      const pairIds = trio.map((sp) => sp.id);
      let rightOrder = shuffle([...pairIds]);
      if (rightOrder.every((id, i) => id === pairIds[i])) {
        rightOrder = [pairIds[1], pairIds[2], pairIds[0]];
      }
      currentMix = {
        pairIds,
        rightOrder,
        selectedLeft: null,
        selectedRight: null,
        matchedIds: [],
        mistakes: 0,
        flashWrong: null,
      };
      phase = 'playing';
      persistSession();
    }

    function startNewRun(newMode = mode) {
      mode = newMode === 'mix' ? 'mix' : 'quiz';
      score = 0;
      lives = MAX_LIVES;
      streak = 0;
      bestStreak = 0;
      correctCount = 0;
      answeredCount = 0;
      usedIds = [];
      savedResult = null;
      currentQuiz = null;
      currentMix = null;
      storage.clearGameSession(show.id, game.id);
      if (mode === 'mix') {
        setupMixBoard();
      } else {
        setupQuizTurn();
      }
      render();
    }

    function tryRestoreSession() {
      const saved = storage.loadGameSession(show.id, game.id);
      if (!saved) return false;
      mode = saved.mode === 'mix' ? 'mix' : 'quiz';
      score = Number(saved.score) || 0;
      lives = Math.max(0, Math.min(MAX_LIVES, Number(saved.lives) ?? MAX_LIVES));
      streak = Number(saved.streak) || 0;
      bestStreak = Number(saved.bestStreak) || 0;
      correctCount = Number(saved.correctCount) || 0;
      answeredCount = Number(saved.answeredCount) || 0;
      usedIds = Array.isArray(saved.usedIds) ? saved.usedIds : [];

      if (mode === 'quiz' && saved.currentQuiz?.targetId && byId.has(saved.currentQuiz.targetId)) {
        currentQuiz = saved.currentQuiz;
        phase = saved.phase === 'answered' ? 'answered' : 'playing';
        return true;
      }
      if (
        mode === 'mix' &&
        Array.isArray(saved.currentMix?.pairIds) &&
        saved.currentMix.pairIds.every((id) => byId.has(id))
      ) {
        currentMix = {
          ...saved.currentMix,
          selectedLeft: null,
          selectedRight: null,
          flashWrong: null,
        };
        phase = saved.phase === 'board_done' ? 'board_done' : 'playing';
        return true;
      }
      return false;
    }

    function endGame() {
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
    }

    function handleQuizAnswer(epId, triggerEl) {
      if (phase !== 'playing' || !currentQuiz) return;
      const isCorrect = epId === currentQuiz.targetId;
      answeredCount += 1;

      if (isCorrect) {
        correctCount += 1;
        streak += 1;
        bestStreak = Math.max(bestStreak, streak);
        const earned = currentQuiz.hintUsed ? 50 : 100;
        score += earned;
        currentQuiz.lastAnswer = { pickedId: epId, isCorrect: true, earned };
        storage.syncLiveHighScore(show.id, game.id, { score, bestStreak });
        if (streak > 0 && streak % 5 === 0) {
          ui.triggerMiniConfetti(triggerEl);
          const msg =
            typeof copy.streakToast === 'function'
              ? copy.streakToast(streak)
              : `🔀 ${streak}er-Streak! Super Episoden-Gedächtnis!`;
          ui.showToast(msg, 'success');
        }
      } else {
        streak = 0;
        lives = Math.max(0, lives - 1);
        currentQuiz.lastAnswer = { pickedId: epId, isCorrect: false, earned: 0 };
      }

      phase = 'answered';
      persistSession();
      render();
    }

    function handleMixSelection(side, id) {
      if (phase !== 'playing' || !currentMix) return;
      if (currentMix.matchedIds.includes(id)) return;

      currentMix.flashWrong = null;
      if (side === 'left') {
        currentMix.selectedLeft = currentMix.selectedLeft === id ? null : id;
      } else {
        currentMix.selectedRight = currentMix.selectedRight === id ? null : id;
      }

      if (currentMix.selectedLeft && currentMix.selectedRight) {
        const leftId = currentMix.selectedLeft;
        const rightId = currentMix.selectedRight;
        answeredCount += 1;

        if (leftId === rightId) {
          currentMix.matchedIds.push(leftId);
          currentMix.selectedLeft = null;
          currentMix.selectedRight = null;
          correctCount += 1;
          streak += 1;
          bestStreak = Math.max(bestStreak, streak);
          score += 100;
          storage.syncLiveHighScore(show.id, game.id, { score, bestStreak });

          if (currentMix.matchedIds.length === currentMix.pairIds.length) {
            if (currentMix.mistakes === 0) {
              score += 100;
              storage.syncLiveHighScore(show.id, game.id, { score, bestStreak });
              ui.showToast(copy.perfectBoardToast || '✨ Perfektes Brett! +100 Bonus-Punkte!', 'success');
            }
            phase = 'board_done';
            persistSession();
            render();
            ui.triggerMiniConfetti(container.querySelector('.mix-done-banner'));
            return;
          }
        } else {
          streak = 0;
          currentMix.mistakes += 1;
          lives = Math.max(0, lives - 1);
          currentMix.flashWrong = { leftId, rightId };
          currentMix.selectedLeft = null;
          currentMix.selectedRight = null;

          if (lives <= 0) {
            endGame();
            return;
          }
        }
        persistSession();
      }
      render();
    }

    function handleNext() {
      if (mode === 'quiz' && phase === 'answered') {
        if (lives <= 0) {
          endGame();
          return;
        }
        setupQuizTurn();
        render();
        return;
      }
      if (mode === 'mix' && phase === 'board_done') {
        setupMixBoard();
        render();
      }
    }

    function handleKeyDown(event) {
      if (destroyed) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;

      if (mode === 'quiz' && phase === 'playing' && currentQuiz) {
        const idx = Number(event.key) - 1;
        if (Number.isInteger(idx) && idx >= 0 && idx < currentQuiz.options.length) {
          event.preventDefault();
          const opt = currentQuiz.options[idx];
          handleQuizAnswer(opt.epId, container.querySelector(`[data-opt-id="${opt.epId}"]`));
          return;
        }
        if (event.key.toLowerCase() === 'h' && !currentQuiz.hintUsed) {
          event.preventDefault();
          currentQuiz.hintUsed = true;
          persistSession();
          render();
        }
        return;
      }
      if ((phase === 'answered' || phase === 'board_done') && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        handleNext();
        return;
      }
      if (phase === 'gameover' && event.key === 'Enter') {
        event.preventDefault();
        startNewRun();
      }
    }

    function renderQuizBody() {
      if (!currentQuiz) return '';
      const target = byId.get(currentQuiz.targetId);
      if (!target) return '';

      const promptPlot = currentQuiz.flipPlots ? target.plotB : target.plotA;
      const answerPlot = currentQuiz.flipPlots ? target.plotA : target.plotB;
      const code = formatEpisodeCode(target.season, target.episode);
      const vis = getEpisodeVisual(target.season, target.episode);
      const year = extractYear(vis?.airdate || '');

      const optionsHtml = currentQuiz.options
        .map((opt, idx) => {
          const classes = ['card', 'plot-option-btn'];
          if (phase === 'answered' && currentQuiz.lastAnswer) {
            if (opt.epId === target.id) {
              classes.push('is-correct');
            } else if (opt.epId === currentQuiz.lastAnswer.pickedId && !currentQuiz.lastAnswer.isCorrect) {
              classes.push('is-wrong');
            } else {
              classes.push('is-dimmed');
            }
          }
          return `
            <button
              type="button"
              class="${classes.join(' ')}"
              data-opt-id="${escapeHtml(opt.epId)}"
              ${phase === 'answered' ? 'disabled' : ''}
            >
              <span class="plot-opt-key" aria-hidden="true">${idx + 1}</span>
              <span class="plot-opt-text">${escapeHtml(opt.text)}</span>
            </button>
          `;
        })
        .join('');

      const hintHtml = currentQuiz.hintUsed
        ? `<div class="quote-hint-box">💡 <strong>Folge:</strong> „${escapeHtml(target.title)}“ (Staffel ${target.season})</div>`
        : phase === 'playing'
          ? `<button type="button" class="btn btn-secondary btn-sm" id="hint-btn">💡 Folgentitel-Tipp (50 Pkt.)</button>`
          : '';

      const feedbackHtml =
        phase === 'answered' && currentQuiz.lastAnswer
          ? `
            <section class="feedback-card ${currentQuiz.lastAnswer.isCorrect ? 'is-correct' : 'is-wrong'}" aria-live="polite">
              <div class="feedback-head">
                <div class="feedback-verdict">
                  ${
                    currentQuiz.lastAnswer.isCorrect
                      ? `Richtig! +${currentQuiz.lastAnswer.earned} Punkte`
                      : 'Das war leider eine andere Folge!'
                  }
                </div>
                <span class="pill pill-purple">${escapeHtml(code)}${year ? ` · ${escapeHtml(year)}` : ''}</span>
              </div>
              <div class="polaroid-reveal">
                <div class="polaroid">
                  <div class="polaroid-photo">
                    ${
                      vis?.url
                        ? `<img src="${escapeHtml(vis.url)}" alt="${escapeHtml(target.title)}" loading="lazy" decoding="async">`
                        : `<div class="polaroid-fallback">📺 ${escapeHtml(code)}</div>`
                    }
                  </div>
                  <div class="polaroid-caption">${escapeHtml(code)}</div>
                </div>
                <div class="episode-details">
                  <h3 style="font-size: 1.25rem;">„${escapeHtml(target.title)}“</h3>
                  <p class="episode-summary"><strong>${escapeHtml(copy.plotALabel || 'Plot A')}:</strong> ${escapeHtml(promptPlot)}</p>
                  <p class="episode-summary"><strong>${escapeHtml(copy.plotBLabel || 'Plot B')}:</strong> ${escapeHtml(answerPlot)}</p>
                </div>
              </div>
              <div class="feedback-actions">
                <button type="button" class="btn btn-primary" id="next-turn-btn">
                  <span>${lives > 0 ? 'Nächste Folge' : 'Auswertung ansehen'}</span>
                  ${ui.arrowRightSvg()}
                </button>
              </div>
            </section>
          `
          : '';

      return `
        <section class="card plot-card-main">
          <div class="quote-pad-header">
            <span class="pill pill-purple">${escapeHtml(copy.mainPlotBadge || 'Haupthandlung')}</span>
            <span style="font-size: 0.8rem; font-weight: 700; color: var(--ink-secondary);">${escapeHtml(copy.mainPlotQuestion || 'Was passierte in GENAU derselben Folge?')}</span>
          </div>
          <p class="plot-main-text">${escapeHtml(promptPlot)}</p>
          <div class="quote-hint-area" style="margin-top: 0.75rem;">${hintHtml}</div>
        </section>

        <div class="plot-options-grid">${optionsHtml}</div>

        ${feedbackHtml}

        <p class="keyboard-hint">
          Tipp: <kbd>1</kbd>–<kbd>4</kbd> wählt den Parallel-Plot · <kbd>H</kbd> Folgentitel-Tipp · <kbd>Enter</kbd> weiter
        </p>
      `;
    }

    function renderMixBody() {
      if (!currentMix) return '';
      const colorClasses = ['is-matched-0', 'is-matched-1', 'is-matched-2'];
      const labelA = copy.plotALabel || 'Plot A';
      const labelB = copy.plotBLabel || 'Plot B';

      const leftHtml = currentMix.pairIds
        .map((id) => {
          const sp = byId.get(id);
          const matchIdx = currentMix.matchedIds.indexOf(id);
          const isMatched = matchIdx !== -1;
          const isSelected = currentMix.selectedLeft === id;
          const isWrong = currentMix.flashWrong?.leftId === id;
          const classes = ['card', 'mix-tile'];
          if (isMatched) classes.push(colorClasses[matchIdx % 3]);
          if (isSelected) classes.push('is-selected');
          if (isWrong) classes.push('is-wrong');
          return `
            <button
              type="button"
              class="${classes.join(' ')}"
              data-mix-side="left"
              data-mix-id="${escapeHtml(id)}"
              ${isMatched ? 'disabled' : ''}
            >
              ${
                isMatched
                  ? `<span class="pill pill-green" style="font-size: 0.7rem; padding: 0.12rem 0.5rem;">Paar ${matchIdx + 1} · ${escapeHtml(formatEpisodeCode(sp.season, sp.episode))}</span>`
                  : `<span class="pill pill-muted" style="font-size: 0.7rem; padding: 0.12rem 0.5rem;">${escapeHtml(labelA)}</span>`
              }
              <span class="mix-tile-text">${escapeHtml(sp.plotA)}</span>
              ${isMatched ? `<span class="mix-tile-ep">„${escapeHtml(sp.title)}“</span>` : ''}
            </button>
          `;
        })
        .join('');

      const rightHtml = currentMix.rightOrder
        .map((id) => {
          const sp = byId.get(id);
          const matchIdx = currentMix.matchedIds.indexOf(id);
          const isMatched = matchIdx !== -1;
          const isSelected = currentMix.selectedRight === id;
          const isWrong = currentMix.flashWrong?.rightId === id;
          const classes = ['card', 'mix-tile'];
          if (isMatched) classes.push(colorClasses[matchIdx % 3]);
          if (isSelected) classes.push('is-selected');
          if (isWrong) classes.push('is-wrong');
          return `
            <button
              type="button"
              class="${classes.join(' ')}"
              data-mix-side="right"
              data-mix-id="${escapeHtml(id)}"
              ${isMatched ? 'disabled' : ''}
            >
              ${
                isMatched
                  ? `<span class="pill pill-green" style="font-size: 0.7rem; padding: 0.12rem 0.5rem;">Paar ${matchIdx + 1} · ${escapeHtml(formatEpisodeCode(sp.season, sp.episode))}</span>`
                  : `<span class="pill pill-yellow" style="font-size: 0.7rem; padding: 0.12rem 0.5rem;">${escapeHtml(labelB)}</span>`
              }
              <span class="mix-tile-text">${escapeHtml(sp.plotB)}</span>
            </button>
          `;
        })
        .join('');

      return `
        <p class="hint-teaser" style="margin-bottom: 0.15rem;">
          ${escapeHtml(copy.mixHint || `Tippe links einen ${labelA} und rechts den passenden ${labelB} aus derselben Folge an!`)}
        </p>
        <div class="plot-mix-grid">
          <div class="plot-mix-col">${leftHtml}</div>
          <div class="plot-mix-col">${rightHtml}</div>
        </div>

        ${
          phase === 'board_done'
            ? `
              <section class="feedback-card is-correct mix-done-banner" aria-live="polite">
                <div class="feedback-head">
                  <div class="feedback-verdict">
                    Alle 3 Paare gelöst! ${currentMix.mistakes === 0 ? '+100 Perfekt-Bonus!' : ''}
                  </div>
                  <span class="pill pill-green">Brett geschafft</span>
                </div>
                <div class="feedback-actions">
                  <button type="button" class="btn btn-primary" id="next-turn-btn">
                    <span>Nächstes 3er-Brett</span>
                    ${ui.arrowRightSvg()}
                  </button>
                </div>
              </section>
            `
            : ''
        }
      `;
    }

    function renderSummary() {
      const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
      const isNewBest = Boolean(savedResult?.isNewHighScore);
      const hl = copy.summaryHeadlines || {};
      const headline = isNewBest
        ? hl.newBest || 'Neuer Rekord!'
        : correctCount >= 6
          ? hl.high || 'Wahres Episoden-Gedächtnis!'
          : hl.mid || 'Gute Runde!';

      return `
        <section class="summary-card">
          ${isNewBest ? '<span class="pill pill-yellow">🏆 Neuer Highscore</span>' : '<span class="pill pill-purple">Runde beendet</span>'}
          <h2>${escapeHtml(headline)}</h2>
          <p class="summary-subtitle">
            Du hast <strong>${correctCount}</strong> von <strong>${answeredCount}</strong> Parallel-Plots richtig zugeordnet.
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
            <div class="hud-value">${ui.renderShowLives(lives, MAX_LIVES, lifeTheme)}</div>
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

      const bodyHtml =
        phase === 'gameover'
          ? renderSummary()
          : mode === 'mix'
            ? renderMixBody()
            : renderQuizBody();

      const subtitleText =
        typeof copy.subtitle === 'function'
          ? copy.subtitle(subplots.length)
          : `${subplots.length} Folgen mit getrennten A/B-Plots · Welche Handlungen spielen zusammen?`;

      container.innerHTML = `
        <div class="game-stage game-stage-wide">
          <div class="game-topbar">
            <div class="game-title-block">
              <h1>${escapeHtml(copy.icon || '🔀')} ${escapeHtml(copy.title || 'Parallel-Plot')}</h1>
              <p>${escapeHtml(subtitleText)}</p>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem;">
              <div class="mode-pills" role="group" aria-label="Modus wählen">
                ${pillsHtml}
              </div>
              ${answeredCount > 0 && phase !== 'gameover' ? '<button type="button" class="btn btn-secondary btn-sm" id="restart-run-btn">Neu starten</button>' : ''}
            </div>
          </div>
          ${hudHtml}
          ${bodyHtml}
        </div>
      `;

      container.querySelectorAll('[data-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextMode = btn.getAttribute('data-mode');
          if (nextMode && (nextMode !== mode || phase === 'gameover')) {
            startNewRun(nextMode);
          }
        });
      });

      container.querySelectorAll('[data-opt-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          handleQuizAnswer(btn.getAttribute('data-opt-id'), btn);
        });
      });

      container.querySelectorAll('[data-mix-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          handleMixSelection(btn.getAttribute('data-mix-side'), btn.getAttribute('data-mix-id'));
        });
      });

      container.querySelector('#hint-btn')?.addEventListener('click', () => {
        if (currentQuiz) {
          currentQuiz.hintUsed = true;
          persistSession();
          render();
        }
      });

      container.querySelector('#next-turn-btn')?.addEventListener('click', handleNext);
      container.querySelector('#restart-run-btn')?.addEventListener('click', () => startNewRun());
      container.querySelector('#play-again-btn')?.addEventListener('click', () => startNewRun());
    }

    window.addEventListener('keydown', handleKeyDown);
    if (tryRestoreSession()) {
      render();
      ui.showToast(copy.restoreToast || 'Laufende Runde fortgesetzt! 🔀');
    } else {
      startNewRun('quiz');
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
