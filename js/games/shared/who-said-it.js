/**
 * Shared Game Engine: "Who Said It?" — Config-driven quote quiz.
 * Keeps Tyra-Modus as the hardest mode across every show while letting
 * each show define its own cast, quote framing, pad look, life icon & copy.
 */

import { loadLocalJson } from '../../core/tvmaze.js';
import { escapeHtml, shuffle } from '../../core/utils.js';

const DIFFICULTIES = [
  { id: 'all', label: 'Alle' },
  { id: 'casual', label: 'Casual' },
  { id: 'superfan', label: 'Superfan' },
  { id: 'tyra', label: 'Tyra-Modus' },
];

const MAX_LIVES = 3;

function getDifficultyLabel(diff) {
  if (diff === 'easy') return { text: 'Klassiker', cls: 'pill-green' };
  if (diff === 'medium') return { text: 'Fan-Favorit', cls: 'pill-blue' };
  return { text: 'Tyra-Level', cls: 'pill-purple' };
}

function buildPortraitMap(characters = [], cast = []) {
  const map = new Map();
  for (const char of characters) {
    const tokens = (Array.isArray(char.matchNames) && char.matchNames.length > 0
      ? char.matchNames
      : [char.id]
    ).map((t) => String(t).toLowerCase());

    const match = cast.find((entry) => {
      const nameLower = String(entry?.characterName || '').toLowerCase();
      return tokens.some((tok) => nameLower.includes(tok));
    });
    map.set(char.id, match?.image || null);
  }
  return map;
}

function filterQuotesByMode(quotes, difficultyMode) {
  if (difficultyMode === 'casual') {
    return quotes.filter((q) => q.difficulty === 'easy' || q.difficulty === 'medium');
  }
  if (difficultyMode === 'superfan') {
    return quotes.filter((q) => q.difficulty === 'medium' || q.difficulty === 'hard');
  }
  if (difficultyMode === 'tyra') {
    return quotes.filter((q) => q.difficulty === 'hard');
  }
  return quotes;
}

function buildEpisodeTitleMap(episodes = []) {
  const map = new Map();
  for (const ep of episodes) {
    if (ep?.season && ep?.number && ep?.name) {
      map.set(`${Number(ep.season)}-${Number(ep.number)}`, ep.name);
    }
  }
  return map;
}

export function createWhoSaidItGame(config) {
  const characters = config.characters || [];
  const lifeTheme = config.lifeTheme || 'coffee';
  const copy = config.whoSaidIt || {};
  const openQuote = copy.openQuote ?? '“';
  const closeQuote = copy.closeQuote ?? '”';

  async function mount(container, { show, game, showData, storage, ui }) {
    const allQuotes = await loadLocalJson(`./data/${show.id}/quotes.json`);
    const quotesById = new Map(allQuotes.map((q) => [q.id, q]));
    const portraitMap = buildPortraitMap(characters, showData?.cast || []);
    const episodeTitleMap = buildEpisodeTitleMap(showData?.episodes || []);

    function getQuoteEpisodeTitle(quote) {
      if (!quote?.season || !quote?.episode) return '';
      return episodeTitleMap.get(`${Number(quote.season)}-${Number(quote.episode)}`) || '';
    }

    let difficultyMode = 'all';
    let deck = [];
    let usedQuoteIds = [];
    let currentQuote = null;
    let score = 0;
    let lives = MAX_LIVES;
    let streak = 0;
    let bestStreak = 0;
    let correctCount = 0;
    let answeredCount = 0;
    let hintUsed = false;
    let phase = 'playing'; // 'playing' | 'answered' | 'gameover'
    let lastAnswer = null;
    let savedResult = null;
    let destroyed = false;

    function getStats() {
      return storage.getGameStats(show.id, game.id);
    }

    function persistSession() {
      if (phase === 'gameover' || !currentQuote) {
        storage.clearGameSession(show.id, game.id);
        return;
      }
      storage.saveGameSession(show.id, game.id, {
        difficultyMode,
        score,
        lives,
        streak,
        bestStreak,
        correctCount,
        answeredCount,
        currentQuoteId: currentQuote.id,
        usedQuoteIds: usedQuoteIds.slice(-400),
        hintUsed,
        phase,
        lastAnswer,
      });
    }

    function refillDeck() {
      const pool = filterQuotesByMode(allQuotes, difficultyMode);
      const usedSet = new Set(usedQuoteIds);
      const remaining = pool.filter((q) => !usedSet.has(q.id));
      if (remaining.length > 0) {
        deck = shuffle(remaining);
      } else {
        usedQuoteIds = [];
        deck = shuffle(pool);
      }
    }

    function drawNextQuote() {
      if (deck.length === 0) refillDeck();
      currentQuote = deck.pop() || null;
      if (currentQuote && !usedQuoteIds.includes(currentQuote.id)) {
        usedQuoteIds.push(currentQuote.id);
      }
      hintUsed = false;
      phase = 'playing';
      lastAnswer = null;
      persistSession();
    }

    function startNewRun(newDifficulty = difficultyMode) {
      difficultyMode = newDifficulty === 'hardcore' || newDifficulty === 'taira' ? 'tyra' : newDifficulty;
      score = 0;
      lives = MAX_LIVES;
      streak = 0;
      bestStreak = 0;
      correctCount = 0;
      answeredCount = 0;
      usedQuoteIds = [];
      deck = [];
      savedResult = null;
      storage.clearGameSession(show.id, game.id);
      refillDeck();
      drawNextQuote();
      render();
    }

    function tryRestoreSession() {
      const saved = storage.loadGameSession(show.id, game.id);
      if (!saved || !saved.currentQuoteId) return false;
      const restoredQuote = quotesById.get(saved.currentQuoteId);
      if (!restoredQuote) return false;

      difficultyMode =
        saved.difficultyMode === 'hardcore' || saved.difficultyMode === 'taira'
          ? 'tyra'
          : saved.difficultyMode || 'all';
      score = Number(saved.score) || 0;
      lives = Math.max(0, Math.min(MAX_LIVES, Number(saved.lives) ?? MAX_LIVES));
      streak = Number(saved.streak) || 0;
      bestStreak = Number(saved.bestStreak) || 0;
      correctCount = Number(saved.correctCount) || 0;
      answeredCount = Number(saved.answeredCount) || 0;
      usedQuoteIds = Array.isArray(saved.usedQuoteIds) ? saved.usedQuoteIds : [restoredQuote.id];
      currentQuote = restoredQuote;
      hintUsed = Boolean(saved.hintUsed);
      phase = saved.phase === 'answered' ? 'answered' : 'playing';
      lastAnswer = saved.lastAnswer || null;
      refillDeck();
      return true;
    }

    function handleGuess(characterId, triggerEl) {
      if (phase !== 'playing' || !currentQuote) return;

      const isCorrect = characterId === currentQuote.speaker;
      answeredCount += 1;

      if (isCorrect) {
        correctCount += 1;
        streak += 1;
        bestStreak = Math.max(bestStreak, streak);
        const earnedPoints = hintUsed ? 50 : 100;
        score += earnedPoints;
        lastAnswer = { pickedId: characterId, isCorrect: true, earnedPoints };
        storage.syncLiveHighScore(show.id, game.id, { score, bestStreak });
        if (streak > 0 && streak % 5 === 0) {
          ui.triggerMiniConfetti(triggerEl);
          const msg =
            typeof copy.streakToast === 'function'
              ? copy.streakToast(streak)
              : `${streak}er-Streak! Stark!`;
          ui.showToast(msg, 'success');
        }
      } else {
        streak = 0;
        lives = Math.max(0, lives - 1);
        lastAnswer = { pickedId: characterId, isCorrect: false, earnedPoints: 0 };
      }

      phase = 'answered';
      persistSession();
      render();
    }

    function handleNext() {
      if (phase !== 'answered') return;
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
      drawNextQuote();
      render();
    }

    function handleKeyDown(event) {
      if (destroyed) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;

      if (phase === 'playing') {
        const idx = Number(event.key) - 1;
        if (Number.isInteger(idx) && idx >= 0 && idx < characters.length) {
          event.preventDefault();
          const char = characters[idx];
          const btn = container.querySelector(`[data-char-id="${char.id}"]`);
          handleGuess(char.id, btn);
          return;
        }
        if (event.key.toLowerCase() === 'h' && !hintUsed) {
          event.preventDefault();
          hintUsed = true;
          persistSession();
          render();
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

    function renderAvatar(char) {
      const imgUrl = portraitMap.get(char.id);
      if (imgUrl) {
        return `
          <span class="character-avatar" style="--char-ring: ${char.ring};">
            <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(char.name)}" loading="lazy" decoding="async" data-fallback-initial="${escapeHtml(char.initial)}">
          </span>
        `;
      }
      return `
        <span class="character-avatar" style="--char-ring: ${char.ring}; background: ${char.ring}22;">
          <span class="character-monogram">${escapeHtml(char.initial)}</span>
        </span>
      `;
    }

    function renderSummary() {
      const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
      const isNewBest = Boolean(savedResult?.isNewHighScore);
      const hl = copy.summaryHeadlines || {};
      const headline = isNewBest
        ? hl.newBest || 'Neuer Highscore!'
        : correctCount >= 8
          ? hl.high || 'Stark abgeräumt!'
          : correctCount >= 4
            ? hl.mid || 'Starke Runde!'
            : hl.low || 'Auf zur nächsten Runde!';

      return `
        <section class="summary-card">
          ${isNewBest ? '<span class="pill pill-yellow">🏆 Neuer Rekord</span>' : '<span class="pill pill-purple">Runde beendet</span>'}
          <h2>${escapeHtml(headline)}</h2>
          <p class="summary-subtitle">
            Du hast <strong>${correctCount}</strong> von <strong>${answeredCount}</strong> Zitaten richtig zugeordnet.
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
      const diffBadge = currentQuote ? getDifficultyLabel(currentQuote.difficulty) : null;
      const speakerMeta = currentQuote
        ? characters.find((c) => c.id === currentQuote.speaker)
        : null;

      const pillsHtml = DIFFICULTIES.map(
        (d) => `
          <button
            type="button"
            class="mode-pill ${difficultyMode === d.id ? 'is-active' : ''}"
            data-diff="${d.id}"
            aria-pressed="${difficultyMode === d.id}"
          >${escapeHtml(d.label)}</button>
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

      let bodyHtml = '';
      if (phase === 'gameover') {
        bodyHtml = renderSummary();
      } else if (currentQuote) {
        const charactersHtml = characters
          .map((char, index) => {
            const classes = ['character-btn', 'character-btn-compact'];
            if (phase === 'answered' && lastAnswer) {
              if (char.id === currentQuote.speaker) {
                classes.push('is-correct');
              } else if (char.id === lastAnswer.pickedId && !lastAnswer.isCorrect) {
                classes.push('is-wrong');
              } else {
                classes.push('is-dimmed');
              }
            }
            return `
              <button
                type="button"
                class="${classes.join(' ')}"
                data-char-id="${escapeHtml(char.id)}"
                ${phase === 'answered' ? 'disabled' : ''}
                aria-label="${escapeHtml(char.name)} auswählen (Taste ${index + 1})"
              >
                <span class="character-key" aria-hidden="true">${index + 1}</span>
                ${renderAvatar(char)}
                <span class="character-name">${escapeHtml(char.name)}</span>
              </button>
            `;
          })
          .join('');

        const epTitle = getQuoteEpisodeTitle(currentQuote);
        const epRef = currentQuote.episode
          ? `Staffel ${currentQuote.season}, Folge ${currentQuote.episode}${epTitle ? ` — „${epTitle}“` : ''}`
          : `Staffel ${currentQuote.season}`;
        const hintText =
          currentQuote.source === 'transcript' && epTitle
            ? `Folge: „${epTitle}“ (Staffel ${currentQuote.season}, Folge ${currentQuote.episode})`
            : `${epRef}: ${currentQuote.context}`;

        const hintAreaHtml = hintUsed
          ? `<div class="quote-hint-box">💡 ${escapeHtml(hintText)}</div>`
          : phase === 'playing'
            ? `<button type="button" class="btn btn-secondary btn-sm" id="hint-btn">💡 Tipp (50 Pkt.)</button>`
            : '';

        const feedbackHtml =
          phase === 'answered' && lastAnswer
            ? `
              <section class="feedback-card ${lastAnswer.isCorrect ? 'is-correct' : 'is-wrong'}" aria-live="polite">
                <div class="feedback-head">
                  <div class="feedback-verdict">
                    ${
                      lastAnswer.isCorrect
                        ? `Richtig! +${lastAnswer.earnedPoints} Punkte`
                        : `Knapp daneben — das war ${escapeHtml(speakerMeta?.name || currentQuote.speaker)}!`
                    }
                  </div>
                  <span class="pill ${lastAnswer.isCorrect ? 'pill-green' : 'pill-red'}">
                    ${escapeHtml(
                      currentQuote.episode
                        ? `S${String(currentQuote.season).padStart(2, '0')} · E${String(currentQuote.episode).padStart(2, '0')}`
                        : `Staffel ${currentQuote.season}`
                    )}
                  </span>
                </div>
                <p class="feedback-copy">
                  ${currentQuote.curated ? escapeHtml(currentQuote.context) : escapeHtml(epRef)}
                </p>
                <div class="feedback-actions">
                  <button type="button" class="btn btn-primary" id="next-quote-btn">
                    <span>${lives > 0 ? 'Nächstes Zitat' : 'Auswertung ansehen'}</span>
                    ${ui.arrowRightSvg()}
                  </button>
                </div>
              </section>
            `
            : '';

        const padExtraClass = copy.padClass ? ` ${copy.padClass}` : '';
        bodyHtml = `
          <div class="who-play-grid">
            <section class="quote-note-card quote-note-torn${padExtraClass}">
              <div class="quote-note-tape" aria-hidden="true"></div>
              <div class="quote-pad-header">
                <span class="quote-pad-brand">${escapeHtml(copy.padBrand || show.title)}</span>
                <span class="pill ${diffBadge.cls}" style="font-size: 0.72rem; padding: 0.16rem 0.55rem;">${escapeHtml(diffBadge.text)}</span>
              </div>
              <blockquote class="quote-text quote-text-compact">${escapeHtml(openQuote)}${escapeHtml(currentQuote.quote)}${escapeHtml(closeQuote)}</blockquote>
              <div class="quote-hint-area">
                ${hintAreaHtml}
              </div>
            </section>

            <section class="characters-grid characters-grid-side is-count-${characters.length}" aria-label="Charakter wählen">
              ${charactersHtml}
            </section>
          </div>

          ${feedbackHtml}

          <p class="keyboard-hint">
            Tipp: <kbd>1</kbd>–<kbd>${characters.length}</kbd> Charakter · <kbd>H</kbd> Tipp · <kbd>Enter</kbd> weiter
          </p>
        `;
      }

      const subtitleText =
        typeof copy.subtitle === 'function'
          ? copy.subtitle(allQuotes.length)
          : `${allQuotes.length} Zitate · ${copy.subtitle || 'Wer hat diesen Satz rausgehauen?'}`;

      container.innerHTML = `
        <div class="game-stage game-stage-wide">
          <div class="game-topbar">
            <div class="game-title-block">
              <h1>${escapeHtml(copy.icon || '💬')} ${escapeHtml(copy.title || 'Who Said It?')}</h1>
              <p>${escapeHtml(subtitleText)}</p>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem;">
              <div class="mode-pills" role="group" aria-label="Schwierigkeit wählen">
                ${pillsHtml}
              </div>
              ${answeredCount > 0 && phase !== 'gameover' ? '<button type="button" class="btn btn-secondary btn-sm" id="restart-run-btn" title="Neue Runde starten">Neu starten</button>' : ''}
            </div>
          </div>
          ${hudHtml}
          ${bodyHtml}
        </div>
      `;

      container.querySelectorAll('img[data-fallback-initial]').forEach((img) => {
        img.addEventListener(
          'error',
          () => {
            const initial = img.getAttribute('data-fallback-initial') || '?';
            const parent = img.parentElement;
            if (parent) {
              const mono = document.createElement('span');
              mono.className = 'character-monogram';
              mono.textContent = initial;
              img.replaceWith(mono);
            }
          },
          { once: true }
        );
      });

      container.querySelectorAll('[data-diff]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextDiff = btn.getAttribute('data-diff');
          if (nextDiff && (nextDiff !== difficultyMode || phase === 'gameover')) {
            startNewRun(nextDiff);
          }
        });
      });

      container.querySelectorAll('[data-char-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          handleGuess(btn.getAttribute('data-char-id'), btn);
        });
      });

      container.querySelector('#hint-btn')?.addEventListener('click', () => {
        hintUsed = true;
        persistSession();
        render();
      });

      container.querySelector('#restart-run-btn')?.addEventListener('click', () => startNewRun());
      container.querySelector('#next-quote-btn')?.addEventListener('click', handleNext);
      container.querySelector('#play-again-btn')?.addEventListener('click', () => startNewRun());
    }

    window.addEventListener('keydown', handleKeyDown);
    if (tryRestoreSession()) {
      render();
      ui.showToast(copy.restoreToast || 'Laufende Runde fortgesetzt!');
    } else {
      startNewRun('all');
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
