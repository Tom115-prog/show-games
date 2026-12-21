/**
 * Game #3: "Episode-Detektiv" (Globle / Wordle-Style)
 * 1 blurred/zoomed episode image, 6 guesses of Season + Episode.
 * Every wrong guess sharpens the image, reveals Higher/Lower + temperature clues,
 * and progressively unlocks extra hints (year -> masked title -> plot clue).
 */

import {
  createFairEpisodeDeck,
  episodeKey,
  loadImagePool,
  maskEpisodeTitle,
  sanitizeSummaryHint,
} from '../../core/imagePool.js';
import {
  escapeHtml,
  extractYear,
  formatEpisodeCode,
  truncateText,
} from '../../core/utils.js';

const MAX_GUESSES = 6;
const BLUR_STEPS = [18, 12, 7, 3.5, 1.2, 0];
const SCALE_STEPS = [1.22, 1.15, 1.1, 1.05, 1.02, 1.0];

function getTemperatureMeta(distance) {
  if (distance === 0) return { label: 'Volltreffer!', emoji: '🎯', cls: 'temp-hit' };
  if (distance <= 3) return { label: 'Glühend heiß', emoji: '🔥', cls: 'temp-hot' };
  if (distance <= 10) return { label: 'Sehr warm', emoji: '☀️', cls: 'temp-warm' };
  if (distance <= 25) return { label: 'Lauwarm', emoji: '☕', cls: 'temp-mild' };
  if (distance <= 60) return { label: 'Kühl', emoji: '🧥', cls: 'temp-cool' };
  return { label: 'Eiskalt', emoji: '❄️', cls: 'temp-ice' };
}

function getCompareBadge(guessVal, targetVal, label) {
  if (guessVal === targetVal) {
    return { text: `${label}: Genau!`, cls: 'pill-green' };
  }
  if (guessVal < targetVal) {
    return { text: `${label} ↑ höher`, cls: 'pill-purple' };
  }
  return { text: `${label} ↓ niedriger`, cls: 'pill-blue' };
}

export async function mount(container, { show, game, showData, storage, ui }) {
  const { pool, episodesWithImages, index, counts } = await loadImagePool(show.id, showData);

  if (episodesWithImages.length === 0 || index.total === 0) {
    container.innerHTML = `
      <div class="summary-card">
        <h2>Keine Episodenbilder verfügbar</h2>
        <p class="summary-subtitle">Bitte prüfe deine Internetverbindung und lade die TVMaze-Daten in der Friends-Lobby neu.</p>
        <a href="#/${encodeURIComponent(show.id)}" class="btn btn-primary">Zurück zu ${escapeHtml(show.title)}</a>
      </div>
    `;
    return { unmount() {} };
  }

  const fairDeck = createFairEpisodeDeck(episodesWithImages);
  let targetItem = null;
  let guesses = []; // [{ season, number, absIndex, distance, temp, seasonCmp, epCmp }]
  let selectedSeason = 5;
  let selectedEpisode = 1;
  let phase = 'playing'; // 'playing' | 'won' | 'lost'
  let runScore = 0;
  let winStreak = 0;
  let runBestStreak = 0;
  let runWins = 0;
  let runRounds = 0;
  let lastRoundScore = 0;
  let lastSavedResult = null;
  let destroyed = false;

  function getStats() {
    return storage.getGameStats(show.id, game.id);
  }

  function startNextRound({ resetRun = false } = {}) {
    if (resetRun) {
      runScore = 0;
      winStreak = 0;
      runBestStreak = 0;
      runWins = 0;
      runRounds = 0;
    }
    targetItem = fairDeck.next();
    guesses = [];
    selectedSeason = Math.min(index.seasonMeta.length, Math.max(1, 5));
    const sMeta = index.getSeasonMeta(selectedSeason);
    selectedEpisode = sMeta ? Math.max(1, Math.min(sMeta.count, 1)) : 1;
    phase = 'playing';
    lastRoundScore = 0;
    lastSavedResult = null;
    render();
  }

  function handleSeasonSelect(seasonNum) {
    if (phase !== 'playing') return;
    selectedSeason = seasonNum;
    const sMeta = index.getSeasonMeta(seasonNum);
    if (sMeta && selectedEpisode > sMeta.count) {
      selectedEpisode = sMeta.count;
    }
    render();
  }

  function handleEpisodeChange(value) {
    if (phase !== 'playing') return;
    const sMeta = index.getSeasonMeta(selectedSeason);
    const maxEp = sMeta ? sMeta.count : 24;
    selectedEpisode = Math.max(1, Math.min(maxEp, Number(value) || 1));
    const sliderEl = container.querySelector('#detective-ep-slider');
    const readoutEl = container.querySelector('#detective-ep-readout');
    if (sliderEl) sliderEl.value = String(selectedEpisode);
    if (readoutEl) {
      readoutEl.textContent = `Staffel ${selectedSeason} · Folge ${selectedEpisode}`;
    }
  }

  function submitGuess() {
    if (phase !== 'playing' || !targetItem) return;

    const gKey = episodeKey(selectedSeason, selectedEpisode);
    if (guesses.some((g) => episodeKey(g.season, g.number) === gKey)) {
      ui.showToast('Diese Folge hast du schon getippt!', 'error');
      return;
    }

    const targetEp = targetItem.episode;
    const guessAbs = index.toAbsoluteIndex(selectedSeason, selectedEpisode);
    const distance = Math.abs(guessAbs - targetEp.absoluteIndex);
    const temp = getTemperatureMeta(distance);

    const guessEntry = {
      season: selectedSeason,
      number: selectedEpisode,
      absIndex: guessAbs,
      distance,
      temp,
      seasonCmp: getCompareBadge(selectedSeason, targetEp.season, 'Staffel'),
      epCmp: getCompareBadge(selectedEpisode, targetEp.number, 'Folge'),
    };
    guesses.push(guessEntry);

    if (distance === 0) {
      phase = 'won';
      lastRoundScore = Math.max(250, 1000 - (guesses.length - 1) * 150);
      runScore += lastRoundScore;
      winStreak += 1;
      runBestStreak = Math.max(runBestStreak, winStreak);
      runWins += 1;
      runRounds += 1;
      lastSavedResult = storage.recordGameResult(show.id, game.id, {
        score: runScore,
        bestStreak: winStreak,
        correct: 1,
        total: 1,
      });
      render();
      ui.triggerMiniConfetti(container.querySelector('.detective-reveal-banner'));
      if (lastSavedResult?.isNewHighScore) {
        ui.showToast('🏆 Neuer Highscore im Episode-Detektiv!', 'success');
      }
      return;
    }

    if (guesses.length >= MAX_GUESSES) {
      phase = 'lost';
      runRounds += 1;
      lastRoundScore = 0;
      lastSavedResult = storage.recordGameResult(show.id, game.id, {
        score: runScore,
        bestStreak: runBestStreak,
        correct: 0,
        total: 1,
      });
      render();
      return;
    }

    render();
  }

  function handleKeyDown(event) {
    if (destroyed) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target && event.target.tagName === 'INPUT') {
      if (event.key === 'Enter' && phase === 'playing') {
        event.preventDefault();
        submitGuess();
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (phase === 'playing') {
        submitGuess();
      } else {
        startNextRound({ resetRun: phase === 'lost' });
      }
    }
  }

  function renderHintChips(targetEp) {
    const wrongCount = guesses.length;
    const chips = [];

    if (wrongCount >= 2 || phase !== 'playing') {
      const year = extractYear(targetEp.airdate);
      if (year) {
        chips.push(`<div class="hint-chip">📅 <strong>Jahr:</strong> ${escapeHtml(year)}</div>`);
      }
    }
    if (wrongCount >= 3 || phase !== 'playing') {
      const masked = maskEpisodeTitle(targetEp.name, wrongCount >= 5 ? 1 : 0);
      if (phase === 'playing') {
        chips.push(`<div class="hint-chip">🎬 <strong>Titel-Hinweis:</strong> „${escapeHtml(masked)}“</div>`);
      }
    }
    if (wrongCount >= 4 && phase === 'playing') {
      const hintPlot = truncateText(sanitizeSummaryHint(targetEp.summary, targetEp.name), 150);
      chips.push(`<div class="hint-chip hint-chip-wide">📝 <strong>Plot-Hinweis:</strong> ${escapeHtml(hintPlot)}</div>`);
    }

    if (chips.length === 0) {
      const nextHintAt = 2 - wrongCount;
      return `<p class="hint-teaser">Noch ${nextHintAt} ${nextHintAt === 1 ? 'Fehlversuch' : 'Fehlversuche'} bis zum ersten Zusatz-Tipp — und jedes Mal wird das Bild schärfer!</p>`;
    }
    return `<div class="hint-chips">${chips.join('')}</div>`;
  }

  function renderRadarStrip() {
    if (guesses.length === 0) return '';
    const dots = guesses
      .map((g, i) => {
        const pct = Math.max(2, Math.min(98, ((g.absIndex - 1) / Math.max(1, index.total - 1)) * 100));
        return `<span class="radar-dot ${g.temp.cls}" style="left: ${pct}%;" title="#${i + 1}: S${g.season} E${g.number} (${g.temp.label})"></span>`;
      })
      .join('');

    const targetDot =
      phase !== 'playing' && targetItem
        ? (() => {
            const pct = Math.max(
              2,
              Math.min(98, ((targetItem.episode.absoluteIndex - 1) / Math.max(1, index.total - 1)) * 100)
            );
            return `<span class="radar-target" style="left: ${pct}%;" title="Richtige Folge"></span>`;
          })()
        : '';

    return `
      <div class="mini-radar">
        <div class="mini-radar-labels"><span>S1</span><span>S5</span><span>S10</span></div>
        <div class="mini-radar-track">${dots}${targetDot}</div>
      </div>
    `;
  }

  function renderHistory() {
    if (guesses.length === 0) return '';
    const rows = guesses
      .slice()
      .reverse()
      .map((g, revIdx) => {
        const num = guesses.length - revIdx;
        const code = formatEpisodeCode(g.season, g.number);
        const distText =
          g.distance === 0 ? 'Exakt richtig!' : `${g.distance} ${g.distance === 1 ? 'Folge' : 'Folgen'} entfernt`;
        return `
          <div class="guess-row">
            <div class="guess-row-main">
              <span class="guess-index">#${num}</span>
              <span class="guess-code">${escapeHtml(code)}</span>
              <span class="temp-pill ${g.temp.cls}">${g.temp.emoji} ${escapeHtml(g.temp.label)}</span>
            </div>
            <div class="guess-row-clues">
              <span class="pill ${g.seasonCmp.cls}">${escapeHtml(g.seasonCmp.text)}</span>
              <span class="pill ${g.epCmp.cls}">${escapeHtml(g.epCmp.text)}</span>
              <span class="guess-distance">${escapeHtml(distText)}</span>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <section class="guess-history" aria-label="Bisherige Tipps">
        ${renderRadarStrip()}
        ${rows}
      </section>
    `;
  }

  function render() {
    if (destroyed || !targetItem) return;

    const targetEp = targetItem.episode;
    const stats = getStats();
    const displayHigh = Math.max(stats.highScore, runScore);
    const sMeta = index.getSeasonMeta(selectedSeason) || { season: selectedSeason, count: 24 };
    const stepIdx =
      phase === 'playing' ? Math.min(BLUR_STEPS.length - 1, guesses.length) : BLUR_STEPS.length - 1;
    const blurPx = BLUR_STEPS[stepIdx];
    const scaleVal = SCALE_STEPS[stepIdx];
    const useFullImg = phase !== 'playing' || guesses.length >= 2;
    const imageUrl = useFullImg ? targetItem.fullUrl : targetItem.thumbUrl;
    const clarityLabel =
      phase !== 'playing' || blurPx === 0 ? 'HD · Klar' : `Schärfe ${stepIdx + 1} / ${MAX_GUESSES}`;

    const seasonButtonsHtml = index.seasonMeta
      .map(
        (s) => `
          <button
            type="button"
            class="season-chip ${selectedSeason === s.season ? 'is-active' : ''}"
            data-season="${s.season}"
            aria-pressed="${selectedSeason === s.season}"
          >S${s.season}</button>
        `
      )
      .join('');

    const code = formatEpisodeCode(targetEp.season, targetEp.number);
    const year = extractYear(targetEp.airdate);

    const hudHtml = `
      <div class="game-hud" aria-label="Spielstatus">
        <div class="hud-box">
          <span class="hud-label">Versuche</span>
          <div class="hud-value">${guesses.length} / ${MAX_GUESSES}</div>
        </div>
        <div class="hud-box">
          <span class="hud-label">Lauf-Punkte</span>
          <div class="hud-value">${runScore}</div>
        </div>
        <div class="hud-box">
          <span class="hud-label">Win-Streak</span>
          <div class="hud-value">${winStreak}</div>
        </div>
        <div class="hud-box">
          <span class="hud-label">Highscore</span>
          <div class="hud-value">${displayHigh}</div>
        </div>
      </div>
    `;

    const controlsOrRevealHtml =
      phase === 'playing'
        ? `
          <section class="card picker-card" aria-label="Staffel und Folge wählen">
            <div class="picker-section">
              <div class="picker-label-row">
                <span>1. Staffel wählen</span>
                <span class="pill pill-purple">Staffel ${selectedSeason} (${sMeta.count} Folgen)</span>
              </div>
              <div class="season-picker-grid">${seasonButtonsHtml}</div>
            </div>

            <div class="picker-section">
              <div class="picker-label-row">
                <span>2. Folge wählen</span>
                <strong id="detective-ep-readout">Staffel ${selectedSeason} · Folge ${selectedEpisode}</strong>
              </div>
              <div class="episode-stepper">
                <button type="button" class="btn btn-secondary btn-sm stepper-btn" id="ep-minus-btn" aria-label="Vorherige Folge">−</button>
                <input
                  type="range"
                  id="detective-ep-slider"
                  class="timeline-slider"
                  min="1"
                  max="${sMeta.count}"
                  value="${selectedEpisode}"
                  aria-label="Folgennummer wählen"
                >
                <button type="button" class="btn btn-secondary btn-sm stepper-btn" id="ep-plus-btn" aria-label="Nächste Folge">+</button>
              </div>
            </div>

            <button type="button" class="btn btn-primary picker-submit" id="submit-guess-btn">
              <span>Tipp abgeben (${escapeHtml(formatEpisodeCode(selectedSeason, selectedEpisode))})</span>
              ${ui.arrowRightSvg()}
            </button>
          </section>
        `
        : `
          <section class="feedback-card detective-reveal-banner ${phase === 'won' ? 'is-correct' : 'is-wrong'}" aria-live="polite">
            <div class="feedback-head">
              <div class="feedback-verdict">
                ${
                  phase === 'won'
                    ? `🎯 Gelöst in ${guesses.length} ${guesses.length === 1 ? 'Versuch' : 'Versuchen'}! +${lastRoundScore} Punkte`
                    : `Schade! Gesucht war ${escapeHtml(code)}`
                }
              </div>
              <div class="episode-badges">
                <span class="pill pill-purple">${escapeHtml(code)}</span>
                ${year ? `<span class="pill pill-muted">${escapeHtml(year)}</span>` : ''}
                ${
                  targetEp.rating
                    ? `<span class="pill pill-yellow">${ui.starSvg()} ${Number(targetEp.rating).toFixed(1)}</span>`
                    : ''
                }
              </div>
            </div>
            <div>
              <h3 style="font-size: 1.35rem; margin-bottom: 0.35rem;">„${escapeHtml(targetEp.name)}“</h3>
              <p class="episode-summary">${escapeHtml(truncateText(targetEp.summary || 'Eine klassische Friends-Folge.', 260))}</p>
            </div>
            ${
              phase === 'lost'
                ? `<p class="feedback-copy" style="font-weight: 700;">Lauf beendet bei <strong>${runScore} Punkten</strong> &amp; Streak <strong>${runBestStreak}</strong>${lastSavedResult?.isNewHighScore ? ' — neuer Highscore! 🏆' : '.'}</p>`
                : ''
            }
            <div class="feedback-actions">
              <button type="button" class="btn btn-primary" id="next-round-btn">
                <span>${phase === 'won' ? 'Nächstes Bild (Streak halten!)' : 'Neuen Lauf starten'}</span>
                ${ui.arrowRightSvg()}
              </button>
              <a href="#/${encodeURIComponent(show.id)}" class="btn btn-secondary">Zurück zu ${escapeHtml(show.title)}</a>
            </div>
          </section>
        `;

    const sourceTag =
      phase !== 'playing'
        ? `<span class="detective-source-tag">Quelle: ${targetItem.source === 'tmdb' ? 'TMDB' : 'TVMaze'}</span>`
        : '';

    container.innerHTML = `
      <div class="game-stage">
        <div class="game-topbar">
          <div class="game-title-block">
            <h1>🔍 Episode-Detektiv</h1>
            <p>${counts.total} Szenenbilder · Errate Staffel &amp; Folge in ${MAX_GUESSES} Versuchen.</p>
          </div>
          <span class="pill pill-yellow">${escapeHtml(clarityLabel)}</span>
        </div>

        ${hudHtml}

        <section class="card detective-card">
          <div class="detective-frame">
            <img
              src="${escapeHtml(imageUrl)}"
              alt="${phase === 'playing' ? 'Verschwommenes Friends-Szenenbild zum Erraten' : `Standbild aus ${escapeHtml(targetEp.name)}`}"
              class="detective-img"
              style="filter: blur(${blurPx}px); transform: scale(${scaleVal});"
              decoding="async"
            >
            ${sourceTag}
          </div>
          <div class="detective-hints">
            ${renderHintChips(targetEp)}
          </div>
        </section>

        ${controlsOrRevealHtml}

        ${renderHistory()}

        <p class="keyboard-hint">
          Tipp: <kbd>Enter</kbd> loggt deinen Tipp ein oder lädt das nächste Bild
        </p>
      </div>
    `;

    // Wire image error fallback (try thumbUrl first, then offer clean skip without penalty)
    const detectiveImg = container.querySelector('.detective-img');
    detectiveImg?.addEventListener('error', () => {
      const triedThumb = detectiveImg.dataset.triedThumb === '1';
      if (!triedThumb && targetItem.thumbUrl && detectiveImg.src !== targetItem.thumbUrl) {
        detectiveImg.dataset.triedThumb = '1';
        detectiveImg.src = targetItem.thumbUrl;
        return;
      }
      const frame = container.querySelector('.detective-frame');
      if (frame) {
        frame.innerHTML = `
          <div class="img-error-fallback">
            <p>Dieses Bild konnte gerade nicht geladen werden.</p>
            <button type="button" class="btn btn-secondary btn-sm" id="skip-broken-img-btn">Anderes Bild laden</button>
          </div>
        `;
        frame.querySelector('#skip-broken-img-btn')?.addEventListener('click', () => {
          ui.showToast('Neues Bild geladen — dein Streak bleibt erhalten.');
          startNextRound({ resetRun: false });
        });
      }
    });

    // Wire events
    container.querySelectorAll('[data-season]').forEach((btn) => {
      btn.addEventListener('click', () => handleSeasonSelect(Number(btn.getAttribute('data-season'))));
    });

    const sliderEl = container.querySelector('#detective-ep-slider');
    sliderEl?.addEventListener('input', (e) => handleEpisodeChange(e.target.value));
    sliderEl?.addEventListener('change', (e) => handleEpisodeChange(e.target.value));

    container.querySelector('#ep-minus-btn')?.addEventListener('click', () => {
      handleEpisodeChange(selectedEpisode - 1);
    });
    container.querySelector('#ep-plus-btn')?.addEventListener('click', () => {
      handleEpisodeChange(selectedEpisode + 1);
    });

    container.querySelector('#submit-guess-btn')?.addEventListener('click', submitGuess);
    container.querySelector('#next-round-btn')?.addEventListener('click', () => {
      startNextRound({ resetRun: phase === 'lost' });
    });
  }

  window.addEventListener('keydown', handleKeyDown);
  startNextRound({ resetRun: true });

  return {
    unmount() {
      destroyed = true;
      window.removeEventListener('keydown', handleKeyDown);
    },
  };
}
