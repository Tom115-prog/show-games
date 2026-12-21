/**
 * Game #2: "Who Said It?" — Central Perk Quote Rush
 * Uses curated data/friends/quotes.json + TVMaze cast portraits.
 */

import { loadLocalJson } from '../../core/tvmaze.js';
import { escapeHtml, shuffle } from '../../core/utils.js';

const CHARACTERS = [
  { id: 'rachel', name: 'Rachel', initial: 'R', ring: '#E34B4B' },
  { id: 'monica', name: 'Monica', initial: 'M', ring: '#8B6BB8' },
  { id: 'phoebe', name: 'Phoebe', initial: 'P', ring: '#F2C14E' },
  { id: 'joey', name: 'Joey', initial: 'J', ring: '#3B9AD9' },
  { id: 'chandler', name: 'Chandler', initial: 'C', ring: '#2E8B6E' },
  { id: 'ross', name: 'Ross', initial: 'R', ring: '#C97B4B' },
];

const DIFFICULTIES = [
  { id: 'all', label: 'Alle' },
  { id: 'casual', label: 'Casual' },
  { id: 'superfan', label: 'Superfan' },
  { id: 'hardcore', label: 'Hardcore (1,5×)' },
];

const MAX_LIVES = 3;

function getDifficultyLabel(diff) {
  if (diff === 'easy') return { text: 'Klassiker', cls: 'pill-green' };
  if (diff === 'medium') return { text: 'Fan-Favorit', cls: 'pill-blue' };
  return { text: 'Superfan', cls: 'pill-purple' };
}

function buildPortraitMap(cast = []) {
  const map = new Map();
  for (const char of CHARACTERS) {
    const match = cast.find((entry) =>
      String(entry.characterName || '')
        .toLowerCase()
        .startsWith(char.id)
    );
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
  if (difficultyMode === 'hardcore') {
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

export async function mount(container, { show, game, showData, storage, ui }) {
  const allQuotes = await loadLocalJson(`./data/${show.id}/quotes.json`);
  const portraitMap = buildPortraitMap(showData?.cast || []);
  const episodeTitleMap = buildEpisodeTitleMap(showData?.episodes || []);

  function getQuoteEpisodeTitle(quote) {
    if (!quote?.season || !quote?.episode) return '';
    return episodeTitleMap.get(`${Number(quote.season)}-${Number(quote.episode)}`) || '';
  }

  let difficultyMode = 'all';
  let deck = [];
  let currentQuote = null;
  let score = 0;
  let lives = MAX_LIVES;
  let streak = 0;
  let bestStreak = 0;
  let correctCount = 0;
  let answeredCount = 0;
  let hintUsed = false;
  let phase = 'playing'; // 'playing' | 'answered' | 'gameover'
  let lastAnswer = null; // { pickedId, isCorrect, earnedPoints }
  let savedResult = null;
  let destroyed = false;

  function getStats() {
    return storage.getGameStats(show.id, game.id);
  }

  function refillDeck() {
    const pool = filterQuotesByMode(allQuotes, difficultyMode);
    deck = shuffle(pool);
  }

  function drawNextQuote() {
    if (deck.length === 0) refillDeck();
    currentQuote = deck.pop() || null;
    hintUsed = false;
    phase = 'playing';
    lastAnswer = null;
  }

  function startNewRun(newDifficulty = difficultyMode) {
    difficultyMode = newDifficulty;
    score = 0;
    lives = MAX_LIVES;
    streak = 0;
    bestStreak = 0;
    correctCount = 0;
    answeredCount = 0;
    savedResult = null;
    refillDeck();
    drawNextQuote();
    render();
  }

  function handleGuess(characterId, triggerEl) {
    if (phase !== 'playing' || !currentQuote) return;

    const isCorrect = characterId === currentQuote.speaker;
    answeredCount += 1;

    if (isCorrect) {
      correctCount += 1;
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
      const combo = Math.min(5, Math.max(1, streak));
      const modeMultiplier = difficultyMode === 'hardcore' ? 1.5 : 1;
      const basePoints = hintUsed ? 50 : 100;
      const earnedPoints = Math.round(basePoints * combo * modeMultiplier);
      score += earnedPoints;
      lastAnswer = { pickedId: characterId, isCorrect: true, earnedPoints, combo };
      if (streak > 0 && streak % 5 === 0) {
        ui.triggerMiniConfetti(triggerEl);
        ui.showToast(`☕ ${streak}er-Streak! Combo x${combo}!`, 'success');
      }
    } else {
      streak = 0;
      lives = Math.max(0, lives - 1);
      lastAnswer = { pickedId: characterId, isCorrect: false, earnedPoints: 0, combo: 1 };
    }

    phase = 'answered';
    render();
  }

  function handleNext() {
    if (phase !== 'answered') return;
    if (lives <= 0) {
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
      return;
    }
    drawNextQuote();
    render();
  }

  function handleKeyDown(event) {
    if (destroyed) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (phase === 'playing') {
      const idx = Number(event.key) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < CHARACTERS.length) {
        event.preventDefault();
        const char = CHARACTERS[idx];
        const btn = container.querySelector(`[data-char-id="${char.id}"]`);
        handleGuess(char.id, btn);
        return;
      }
      if (event.key.toLowerCase() === 'h' && !hintUsed) {
        event.preventDefault();
        hintUsed = true;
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
    const headline = isNewBest
      ? 'Neuer Highscore!'
      : correctCount >= 8
        ? 'Stark abgeräumt!'
        : correctCount >= 4
          ? 'Gute Runde im Central Perk!'
          : 'Zeit für einen zweiten Kaffee!';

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
    const combo = Math.min(5, Math.max(1, streak));
    const displayHigh = Math.max(stats.highScore, score);
    const diffBadge = currentQuote ? getDifficultyLabel(currentQuote.difficulty) : null;
    const speakerMeta = currentQuote
      ? CHARACTERS.find((c) => c.id === currentQuote.speaker)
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
      <div class="game-hud" aria-label="Spielstatus">
        <div class="hud-box">
          <span class="hud-label">Kaffee-Leben</span>
          <div class="hud-value">${ui.renderCoffeeLives(lives, MAX_LIVES)}</div>
        </div>
        <div class="hud-box">
          <span class="hud-label">Punkte</span>
          <div class="hud-value">${score}</div>
        </div>
        <div class="hud-box">
          <span class="hud-label">Streak</span>
          <div class="hud-value">
            <span>${streak}</span>
            ${streak >= 2 ? `<span class="combo-badge">x${combo}</span>` : ''}
          </div>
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
      const charactersHtml = CHARACTERS.map((char, index) => {
        const classes = ['character-btn'];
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
            data-char-id="${char.id}"
            ${phase === 'answered' ? 'disabled' : ''}
            aria-label="${escapeHtml(char.name)} auswählen (Taste ${index + 1})"
          >
            <span class="character-key" aria-hidden="true">${index + 1}</span>
            ${renderAvatar(char)}
            <span class="character-name">${escapeHtml(char.name)}</span>
          </button>
        `;
      }).join('');

      const epTitle = getQuoteEpisodeTitle(currentQuote);
      const epRef = currentQuote.episode
        ? `Staffel ${currentQuote.season}, Folge ${currentQuote.episode}${epTitle ? ` — „${epTitle}“` : ''}`
        : `Staffel ${currentQuote.season}`;
      const hintText = currentQuote.source === 'transcript' && epTitle
        ? `Folge: „${epTitle}“ (Staffel ${currentQuote.season}, Folge ${currentQuote.episode})`
        : `${epRef}: ${currentQuote.context}`;

      const hintAreaHtml = hintUsed
        ? `<div class="quote-hint-box">💡 ${escapeHtml(hintText)}</div>`
        : phase === 'playing'
          ? `<button type="button" class="btn btn-secondary btn-sm" id="hint-btn">💡 Szene-Tipp (halbe Punkte)</button>`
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
                  ${escapeHtml(currentQuote.episode ? `S${String(currentQuote.season).padStart(2, '0')} · E${String(currentQuote.episode).padStart(2, '0')}` : `Staffel ${currentQuote.season}`)}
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

      bodyHtml = `
        <section class="quote-note-card">
          <div class="quote-note-tape" aria-hidden="true"></div>
          <div class="quote-note-meta">
            <span class="pill pill-yellow">Central Perk Notizzettel</span>
            <span class="pill ${diffBadge.cls}">${escapeHtml(diffBadge.text)}</span>
          </div>
          <blockquote class="quote-text">“${escapeHtml(currentQuote.quote)}”</blockquote>
          <div class="quote-hint-area">
            ${hintAreaHtml}
          </div>
        </section>

        <section class="characters-grid" aria-label="Charakter wählen">
          ${charactersHtml}
        </section>

        ${feedbackHtml}

        <p class="keyboard-hint">
          Tipp: <kbd>1</kbd>–<kbd>6</kbd> wählt direkt den Charakter · <kbd>H</kbd> für Tipp · <kbd>Enter</kbd> für weiter
        </p>
      `;
    }

    container.innerHTML = `
      <div class="game-stage">
        <div class="game-topbar">
          <div class="game-title-block">
            <h1>☕ Who Said It?</h1>
            <p>${allQuotes.length} Zitate · Wer aus der Clique hat diesen Satz rausgehauen?</p>
          </div>
          <div class="mode-pills" role="group" aria-label="Schwierigkeit wählen">
            ${pillsHtml}
          </div>
        </div>
        ${hudHtml}
        ${bodyHtml}
      </div>
    `;

    // Wire image error fallbacks cleanly (no inline onerror handlers)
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

    // Difficulty buttons
    container.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextDiff = btn.getAttribute('data-diff');
        if (nextDiff && (nextDiff !== difficultyMode || phase === 'gameover')) {
          startNewRun(nextDiff);
        }
      });
    });

    // Character guess buttons
    container.querySelectorAll('[data-char-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handleGuess(btn.getAttribute('data-char-id'), btn);
      });
    });

    // Hint button
    container.querySelector('#hint-btn')?.addEventListener('click', () => {
      hintUsed = true;
      render();
    });

    // Next / Play again
    container.querySelector('#next-quote-btn')?.addEventListener('click', handleNext);
    container.querySelector('#play-again-btn')?.addEventListener('click', () => startNewRun());
  }

  window.addEventListener('keydown', handleKeyDown);
  startNewRun('all');

  return {
    unmount() {
      destroyed = true;
      window.removeEventListener('keydown', handleKeyDown);
    },
  };
}
