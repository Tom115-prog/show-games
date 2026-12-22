/**
 * Shared Game Engine: "Episode-Detektiv" (Blur + Search + Metadata Clue Edition).
 * Supports localized titles (plus originalName search fallback), optional IMDb ratings
 * merge, and configurable title clues ('wordCount' vs 'prefix').
 */

import { loadLocalJson } from '../../core/tvmaze.js';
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
  if (distance <= 22) return { label: 'Lauwarm', emoji: '🌤️', cls: 'temp-mild' };
  if (distance <= 50) return { label: 'Kühl', emoji: '🧥', cls: 'temp-cool' };
  return { label: 'Eiskalt', emoji: '❄️', cls: 'temp-ice' };
}

function getCompareBadge(guessVal, targetVal, label, { higherWord = 'höher', lowerWord = 'niedriger' } = {}) {
  if (guessVal === targetVal) {
    return { text: `${label}: ✓ Genau!`, cls: 'pill-green' };
  }
  if (guessVal < targetVal) {
    return { text: `${label} ↑ ${higherWord}`, cls: 'pill-purple' };
  }
  return { text: `${label} ↓ ${lowerWord}`, cls: 'pill-blue' };
}

function getRatingBadge(guessRating, targetRating) {
  if (guessRating == null || targetRating == null) {
    return {
      text: guessRating != null ? `⭐ ${Number(guessRating).toFixed(1)}` : '⭐ k. A.',
      cls: 'pill-muted',
    };
  }
  const g = Number(guessRating);
  const t = Number(targetRating);
  const gStr = g.toFixed(1);
  if (Math.abs(g - t) < 0.05) {
    return { text: `⭐ ${gStr} · ✓ Gleich!`, cls: 'pill-green' };
  }
  if (g < t) {
    return { text: `⭐ ${gStr} · ↑ höher`, cls: 'pill-purple' };
  }
  return { text: `⭐ ${gStr} · ↓ niedriger`, cls: 'pill-blue' };
}

function countTitleWords(title) {
  return String(title || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function getTitleClueBadge(guessTitle, targetTitle, mode = 'wordCount') {
  if (mode === 'prefix') {
    const typeOf = (t) => {
      const clean = String(t || '').trim();
      if (/^The One With\b/i.test(clean)) return 'The One With…';
      if (/^The One Where\b/i.test(clean)) return 'The One Where…';
      if (/^The One After\b/i.test(clean)) return 'The One After…';
      return 'Sonder-Titel';
    };
    const gp = typeOf(guessTitle);
    const tp = typeOf(targetTitle);
    if (gp === tp) return { text: `🏷️ „${gp}“ ✓`, cls: 'pill-green' };
    return { text: `🏷️ „${gp}“ ✕`, cls: 'pill-muted' };
  }

  const gw = countTitleWords(guessTitle);
  const tw = countTitleWords(targetTitle);
  const wordLabel = gw === 1 ? 'Wort' : 'Wörter';
  if (gw === tw) {
    return { text: `🏷️ ${gw} ${wordLabel} · ✓ Gleich!`, cls: 'pill-green' };
  }
  if (gw < tw) {
    return { text: `🏷️ ${gw} ${wordLabel} · ↑ länger`, cls: 'pill-purple' };
  }
  return { text: `🏷️ ${gw} ${wordLabel} · ↓ kürzer`, cls: 'pill-blue' };
}

function getRuntimeBadge(guessRuntime, targetRuntime) {
  const g = Number(guessRuntime) || 22;
  const t = Number(targetRuntime) || 22;
  const gSpecial = g >= 40;
  const tSpecial = t >= 40;
  if (!gSpecial && !tSpecial) return null;
  if (gSpecial && tSpecial) return { text: `⏱️ ${g} Min. (Doppelfolge) ✓`, cls: 'pill-green' };
  if (!gSpecial && tSpecial) return { text: `⏱️ ${g} Min. · gesucht: länger!`, cls: 'pill-yellow' };
  return { text: `⏱️ ${g} Min. · gesucht: normal`, cls: 'pill-blue' };
}

function searchEpisodes(episodes, rawQuery, maxSeason = 10) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return episodes.slice(0, 10);

  const sePatterns = [
    /(?:staffel|season|st|s)\s*(\d{1,2})\s*(?:episode|folge|ep|e|x|\.|,|-|\s)\s*(\d{1,2})/i,
    /^(\d{1,2})\s*[xX\.\-\/\s:]\s*(\d{1,2})$/,
  ];
  for (const re of sePatterns) {
    const m = q.match(re);
    if (m) {
      const seasonNum = Number(m[1]);
      const epPrefix = m[2];
      const epNum = Number(epPrefix);
      const exact = episodes.filter((ep) => ep.season === seasonNum && ep.number === epNum);
      const prefixMatches = episodes.filter(
        (ep) =>
          ep.season === seasonNum &&
          ep.number !== epNum &&
          String(ep.number).startsWith(epPrefix)
      );
      const combined = [...exact, ...prefixMatches];
      if (combined.length > 0) return combined.slice(0, 12);
    }
  }

  const seasonOnly = q.match(/^(?:staffel|season|st|s)\s*(\d{1,2})$/i) || q.match(/^(\d{1,2})$/);
  if (seasonOnly) {
    const sNum = Number(seasonOnly[1]);
    if (sNum >= 1 && sNum <= maxSeason) {
      return episodes.filter((ep) => ep.season === sNum).slice(0, 14);
    }
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = [];
  for (const ep of episodes) {
    const year = extractYear(ep.airdate);
    const codeCompact = `s${String(ep.season).padStart(2, '0')}e${String(ep.number).padStart(2, '0')}`;
    const codeSpaced = `staffel ${ep.season} episode ${ep.number} folge ${ep.number}`;
    const titleLower = String(ep.name || '').toLowerCase();
    const origLower = String(ep.originalName || '').toLowerCase();
    const haystack = `${titleLower} ${origLower} ${codeCompact} ${codeSpaced} ${year}`;

    if (tokens.every((tok) => haystack.includes(tok))) {
      let score = 0;
      if (titleLower.includes(q)) score += 10;
      else if (origLower && origLower.includes(q)) score += 8;
      if (codeCompact === q) score += 15;
      if (year === q) score += 8;
      scored.push({ ep, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.ep.season - b.ep.season || a.ep.number - b.ep.number);
  return scored.slice(0, 12).map((item) => item.ep);
}

export function createEpisodeGlobleGame(config) {
  const language = config.language || 'en';
  const copy = config.globle || {};
  const titleClueMode = copy.titleClueMode || 'wordCount';

  async function mount(container, { show, game, showData, storage, ui }) {
    const [{ episodesWithImages, index, counts }, ratingsPayload] = await Promise.all([
      loadImagePool(show.id, showData),
      loadLocalJson(`./data/${show.id}/ratings.json`).catch(() => ({ ratings: {} })),
    ]);

    const ratingsMap = ratingsPayload?.ratings || {};
    const ratingSource = ratingsPayload?.source === 'imdb' ? 'IMDb' : 'Rating';
    for (const ep of index.episodes) {
      const imdbEntry = ratingsMap[`${ep.season}-${ep.number}`];
      if (imdbEntry?.rating != null) {
        ep.rating = Number(imdbEntry.rating);
      }
    }

    const maxSeason = index.seasonMeta.reduce((acc, s) => Math.max(acc, s.season), 1);

    if (episodesWithImages.length === 0 || index.total === 0) {
      container.innerHTML = `
        <div class="summary-card">
          <h2>Keine Episodenbilder verfügbar</h2>
          <p class="summary-subtitle">Bitte prüfe deine Datenverbindung und lade die ${escapeHtml(show.title)}-Übersicht neu.</p>
          <a href="#/${encodeURIComponent(show.id)}" class="btn btn-primary">Zurück zu ${escapeHtml(show.title)}</a>
        </div>
      `;
      return { unmount() {} };
    }

    const fairDeck = createFairEpisodeDeck(episodesWithImages);
    let targetItem = null;
    let guesses = [];
    let phase = 'playing'; // 'playing' | 'won' | 'lost'
    let runScore = 0;
    let winStreak = 0;
    let runBestStreak = 0;
    let lastRoundScore = 0;
    let lastSavedResult = null;

    let searchQuery = '';
    let selectedEpisode = null;
    let dropdownOpen = false;
    let highlightedIdx = 0;
    let destroyed = false;

    function getStats() {
      return storage.getGameStats(show.id, game.id);
    }

    function persistSession() {
      if (!targetItem || phase === 'lost') {
        storage.clearGameSession(show.id, game.id);
        return;
      }
      storage.saveGameSession(show.id, game.id, {
        targetEpisodeId: targetItem.episode.id,
        targetSeason: targetItem.episode.season,
        targetNumber: targetItem.episode.number,
        targetThumbUrl: targetItem.thumbUrl,
        targetFullUrl: targetItem.fullUrl,
        targetSource: targetItem.source,
        guesses,
        phase,
        runScore,
        winStreak,
        runBestStreak,
        lastRoundScore,
      });
    }

    function startNextRound({ resetRun = false } = {}) {
      if (resetRun) {
        runScore = 0;
        winStreak = 0;
        runBestStreak = 0;
        storage.clearGameSession(show.id, game.id);
      }
      targetItem = fairDeck.next();
      guesses = [];
      phase = 'playing';
      lastRoundScore = 0;
      lastSavedResult = null;
      searchQuery = '';
      selectedEpisode = null;
      dropdownOpen = false;
      highlightedIdx = 0;
      persistSession();
      render();
    }

    function tryRestoreSession() {
      const saved = storage.loadGameSession(show.id, game.id);
      if (!saved || !saved.targetSeason || !saved.targetNumber) return false;
      const ep = index.getEpisode(saved.targetSeason, saved.targetNumber);
      if (!ep) return false;

      targetItem = {
        episode: ep,
        thumbUrl: saved.targetThumbUrl || ep.image || ep.imageOriginal,
        fullUrl: saved.targetFullUrl || ep.imageOriginal || ep.image,
        source: saved.targetSource || 'tvmaze',
      };
      guesses = Array.isArray(saved.guesses) ? saved.guesses : [];
      phase = saved.phase === 'won' ? 'won' : 'playing';
      runScore = Number(saved.runScore) || 0;
      winStreak = Number(saved.winStreak) || 0;
      runBestStreak = Number(saved.runBestStreak) || 0;
      lastRoundScore = Number(saved.lastRoundScore) || 0;
      return true;
    }

    function submitGuess(epToGuess = selectedEpisode) {
      if (phase !== 'playing' || !targetItem || !epToGuess) return;

      const gKey = episodeKey(epToGuess.season, epToGuess.number);
      if (guesses.some((g) => episodeKey(g.season, g.number) === gKey)) {
        ui.showToast('Diese Folge hast du schon getippt!', 'error');
        return;
      }

      const targetEp = index.getEpisode(targetItem.episode.season, targetItem.episode.number) || targetItem.episode;
      const distance = Math.abs(epToGuess.absoluteIndex - targetEp.absoluteIndex);
      const temp = getTemperatureMeta(distance);
      const guessYear = Number(extractYear(epToGuess.airdate)) || null;
      const targetYear = Number(extractYear(targetEp.airdate)) || null;

      const yearBadge =
        guessYear && targetYear
          ? getCompareBadge(guessYear, targetYear, `📅 ${guessYear}`, {
              higherWord: 'später',
              lowerWord: 'früher',
            })
          : null;

      const runtimeBadge = getRuntimeBadge(epToGuess.runtime, targetEp.runtime);

      const guessEntry = {
        season: epToGuess.season,
        number: epToGuess.number,
        name: epToGuess.name,
        absIndex: epToGuess.absoluteIndex,
        distance,
        temp,
        seasonCmp: getCompareBadge(epToGuess.season, targetEp.season, `Staffel ${epToGuess.season}`),
        epCmp: getCompareBadge(epToGuess.number, targetEp.number, `Folge ${epToGuess.number}`),
        ratingCmp: getRatingBadge(epToGuess.rating, targetEp.rating),
        yearCmp: yearBadge,
        prefixCmp: getTitleClueBadge(epToGuess.name, targetEp.name, titleClueMode),
        runtimeCmp: runtimeBadge,
      };
      guesses.push(guessEntry);
      searchQuery = '';
      selectedEpisode = null;
      dropdownOpen = false;
      highlightedIdx = 0;

      if (distance === 0) {
        phase = 'won';
        lastRoundScore = Math.max(250, 1000 - (guesses.length - 1) * 150);
        runScore += lastRoundScore;
        winStreak += 1;
        runBestStreak = Math.max(runBestStreak, winStreak);
        storage.syncLiveHighScore(show.id, game.id, { score: runScore, bestStreak: winStreak });
        lastSavedResult = storage.recordGameResult(show.id, game.id, {
          score: runScore,
          bestStreak: winStreak,
          correct: 1,
          total: 1,
        });
        persistSession();
        render();
        ui.triggerMiniConfetti(container.querySelector('.detective-reveal-banner'));
        if (lastSavedResult?.isNewHighScore) {
          ui.showToast(`🏆 Neuer Highscore im ${copy.title || 'Episode-Detektiv'}!`, 'success');
        }
        return;
      }

      if (guesses.length >= MAX_GUESSES) {
        phase = 'lost';
        lastRoundScore = 0;
        storage.clearGameSession(show.id, game.id);
        lastSavedResult = storage.recordGameResult(show.id, game.id, {
          score: runScore,
          bestStreak: runBestStreak,
          correct: 0,
          total: 1,
        });
        render();
        return;
      }

      persistSession();
      render();
      container.querySelector('#detective-search-input')?.focus();
    }

    function handleGlobalKeyDown(event) {
      if (destroyed) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target && event.target.id === 'detective-search-input') return;
      if (event.target && event.target.tagName === 'INPUT') return;

      if (event.key === 'Enter' && phase !== 'playing') {
        event.preventDefault();
        startNextRound({ resetRun: phase === 'lost' });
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
      if (wrongCount >= 3 && phase === 'playing') {
        const masked = maskEpisodeTitle(targetEp.name, wrongCount >= 5 ? 1 : 0);
        chips.push(`<div class="hint-chip">🎬 <strong>Titel-Hinweis:</strong> „${escapeHtml(masked)}“</div>`);
      }
      if (wrongCount >= 4 && phase === 'playing') {
        const hintPlot = truncateText(
          sanitizeSummaryHint(targetEp.summary, targetEp.name, {
            fallbackText: copy.fallbackSummary || `Eine Episode aus ${show.title}.`,
            language,
          }),
          160
        );
        chips.push(`<div class="hint-chip hint-chip-wide">📝 <strong>Plot-Hinweis:</strong> ${escapeHtml(hintPlot)}</div>`);
      }

      if (chips.length === 0) {
        const nextHintAt = 2 - wrongCount;
        return `<p class="hint-teaser">Noch ${nextHintAt} ${nextHintAt === 1 ? 'Fehlversuch' : 'Fehlversuche'} bis zum ersten Zusatz-Tipp — jedes Mal wird das Bild schärfer!</p>`;
      }
      return `<div class="hint-chips">${chips.join('')}</div>`;
    }

    function renderHistory() {
      if (guesses.length === 0) return '';
      const rows = guesses
        .slice()
        .reverse()
        .map((g, revIdx) => {
          const num = guesses.length - revIdx;
          const code = formatEpisodeCode(g.season, g.number);
          return `
            <div class="guess-row">
              <div class="guess-row-main">
                <span class="guess-index">#${num}</span>
                <span class="guess-code">${escapeHtml(code)}</span>
                ${g.name ? `<span class="guess-ep-name">${escapeHtml(g.name)}</span>` : ''}
                <span class="temp-pill ${g.temp.cls}">${g.temp.emoji} ${escapeHtml(g.temp.label)}</span>
              </div>
              <div class="guess-row-clues">
                <span class="pill ${g.seasonCmp.cls}">${escapeHtml(g.seasonCmp.text)}</span>
                <span class="pill ${g.epCmp.cls}">${escapeHtml(g.epCmp.text)}</span>
                ${g.ratingCmp ? `<span class="pill ${g.ratingCmp.cls}">${escapeHtml(g.ratingCmp.text)}</span>` : ''}
                ${g.yearCmp ? `<span class="pill ${g.yearCmp.cls}">${escapeHtml(g.yearCmp.text)}</span>` : ''}
                ${g.prefixCmp ? `<span class="pill ${g.prefixCmp.cls}">${escapeHtml(g.prefixCmp.text)}</span>` : ''}
                ${g.runtimeCmp ? `<span class="pill ${g.runtimeCmp.cls}">${escapeHtml(g.runtimeCmp.text)}</span>` : ''}
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <section class="guess-history" aria-label="Bisherige Tipps">
          ${rows}
        </section>
      `;
    }

    function renderDropdownContent() {
      const matches = searchEpisodes(index.episodes, searchQuery, maxSeason);
      const guessedSet = new Set(guesses.map((g) => episodeKey(g.season, g.number)));

      if (matches.length === 0) {
        return `<div class="search-empty">${escapeHtml(copy.searchEmptyHint || 'Keine passende Episode gefunden.')}</div>`;
      }

      return matches
        .map((ep, idx) => {
          const isUsed = guessedSet.has(episodeKey(ep.season, ep.number));
          const year = extractYear(ep.airdate);
          const code = formatEpisodeCode(ep.season, ep.number);
          const origHint =
            ep.originalName && ep.originalName.toLowerCase() !== ep.name.toLowerCase()
              ? ` <span style="opacity:0.62;font-weight:500;">(${escapeHtml(ep.originalName)})</span>`
              : '';
          return `
            <button
              type="button"
              class="search-option ${idx === highlightedIdx ? 'is-active' : ''} ${isUsed ? 'is-used' : ''}"
              data-ep-id="${ep.id}"
              role="option"
              aria-selected="${idx === highlightedIdx}"
              ${isUsed ? 'disabled' : ''}
            >
              <span class="pill pill-purple" style="font-size: 0.75rem; padding: 0.16rem 0.5rem;">${escapeHtml(code)}</span>
              <span class="search-option-title">${escapeHtml(ep.name)}${origHint}</span>
              <span class="search-option-meta">${isUsed ? 'Schon getippt' : escapeHtml(year)}</span>
            </button>
          `;
        })
        .join('');
    }

    function refreshDropdownDom() {
      const dropdown = container.querySelector('#detective-search-dropdown');
      if (!dropdown) return;
      if (!dropdownOpen) {
        dropdown.hidden = true;
        return;
      }
      dropdown.hidden = false;
      dropdown.innerHTML = renderDropdownContent();

      dropdown.querySelectorAll('.search-option[data-ep-id]:not(:disabled)').forEach((btn) => {
        btn.addEventListener('mousedown', (event) => {
          event.preventDefault();
          const epId = Number(btn.getAttribute('data-ep-id'));
          const ep = index.episodes.find((item) => item.id === epId);
          if (ep) {
            selectedEpisode = ep;
            searchQuery = `${formatEpisodeCode(ep.season, ep.number)} — ${ep.name}`;
            dropdownOpen = false;
            render();
            container.querySelector('#submit-guess-btn')?.focus();
          }
        });
      });
    }

    function render() {
      if (destroyed || !targetItem) return;

      const targetEp = index.getEpisode(targetItem.episode.season, targetItem.episode.number) || targetItem.episode;
      const stats = getStats();
      const displayHigh = Math.max(stats.highScore, runScore);
      const stepIdx =
        phase === 'playing' ? Math.min(BLUR_STEPS.length - 1, guesses.length) : BLUR_STEPS.length - 1;
      const blurPx = BLUR_STEPS[stepIdx];
      const scaleVal = SCALE_STEPS[stepIdx];
      const useFullImg = phase !== 'playing' || guesses.length >= 2;
      const imageUrl = useFullImg ? targetItem.fullUrl : targetItem.thumbUrl;
      const clarityLabel =
        phase !== 'playing' || blurPx === 0 ? 'HD · Klar' : `Schärfe ${stepIdx + 1} / ${MAX_GUESSES}`;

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

      const selectedBarHtml = selectedEpisode
        ? `
          <div class="selected-ep-bar">
            <span class="pill pill-purple">${escapeHtml(formatEpisodeCode(selectedEpisode.season, selectedEpisode.number))}</span>
            <strong>${escapeHtml(selectedEpisode.name)}</strong>
            <button type="button" class="btn btn-ghost btn-sm" id="clear-selected-btn" aria-label="Auswahl entfernen">✕</button>
          </div>
        `
        : '';

      const controlsOrRevealHtml =
        phase === 'playing'
          ? `
            <section class="card picker-card" aria-label="Episode suchen">
              <div class="picker-section">
                <div class="picker-label-row">
                  <label for="detective-search-input">Episode suchen (Staffel, Nummer oder Titel)</label>
                  <span style="font-size: 0.78rem;">${escapeHtml(copy.searchExample || 'z. B. S02E09')}</span>
                </div>
                <div class="search-box-wrap">
                  <input
                    type="text"
                    id="detective-search-input"
                    class="search-input"
                    placeholder="${escapeHtml(copy.searchPlaceholder || 'Staffel, Folge oder Episodentitel …')}"
                    value="${escapeHtml(searchQuery)}"
                    autocomplete="off"
                    role="combobox"
                    aria-expanded="${dropdownOpen}"
                    aria-controls="detective-search-dropdown"
                  >
                  <div id="detective-search-dropdown" class="search-dropdown" role="listbox" ${dropdownOpen ? '' : 'hidden'}></div>
                </div>
                ${selectedBarHtml}
              </div>

              <button type="button" class="btn btn-primary picker-submit" id="submit-guess-btn" ${selectedEpisode ? '' : 'disabled'}>
                <span>${selectedEpisode ? `Tipp abgeben (${escapeHtml(formatEpisodeCode(selectedEpisode.season, selectedEpisode.number))})` : 'Erst eine Episode auswählen'}</span>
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
                    targetEp.rating != null
                      ? `<span class="pill pill-yellow">${ui.starSvg()} ${Number(targetEp.rating).toFixed(1)} ${escapeHtml(ratingSource)}</span>`
                      : ''
                  }
                  ${targetEp.runtime >= 40 ? `<span class="pill pill-blue">⏱️ ${targetEp.runtime} Min.</span>` : ''}
                </div>
              </div>
              <div>
                <h3 style="font-size: 1.35rem; margin-bottom: 0.35rem;">„${escapeHtml(targetEp.name)}“</h3>
                ${
                  targetEp.originalName && targetEp.originalName.toLowerCase() !== targetEp.name.toLowerCase()
                    ? `<p style="font-size: 0.85rem; font-weight: 600; color: var(--ink-secondary); margin-bottom: 0.35rem;">Originaltitel: ${escapeHtml(targetEp.originalName)}</p>`
                    : ''
                }
                <p class="episode-summary">${escapeHtml(truncateText(targetEp.summary || copy.fallbackSummary || `Eine Folge aus ${show.title}.`, 260))}</p>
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

      const subtitleText =
        typeof copy.subtitle === 'function'
          ? copy.subtitle(counts.total)
          : `${counts.total} Szenenbilder · Errate Staffel & Folge über Wärme & Metadaten.`;

      container.innerHTML = `
        <div class="game-stage">
          <div class="game-topbar">
            <div class="game-title-block">
              <h1>${escapeHtml(copy.icon || '🔍')} ${escapeHtml(copy.title || 'Episode-Detektiv')}</h1>
              <p>${escapeHtml(subtitleText)}</p>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem;">
              <span class="pill pill-yellow">${escapeHtml(clarityLabel)}</span>
              ${(guesses.length > 0 || runScore > 0) && phase === 'playing' ? '<button type="button" class="btn btn-secondary btn-sm" id="restart-run-btn">Neuer Lauf</button>' : ''}
            </div>
          </div>

          ${hudHtml}

          <section class="card detective-card">
            <div class="detective-frame">
              <img
                src="${escapeHtml(imageUrl)}"
                alt="${phase === 'playing' ? `Verschwommenes ${escapeHtml(show.title)}-Szenenbild zum Erraten` : `Standbild aus ${escapeHtml(targetEp.name)}`}"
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
            Tipp: Tippe z. B. <kbd>${escapeHtml(copy.keyboardCode || '2x09')}</kbd> oder <kbd>${escapeHtml(copy.keyboardExample || 'Pilot')}</kbd> · <kbd>↑</kbd><kbd>↓</kbd> wählen · <kbd>Enter</kbd> abgeben
          </p>
        </div>
      `;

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

      const inputEl = container.querySelector('#detective-search-input');
      if (inputEl) {
        inputEl.addEventListener('focus', () => {
          dropdownOpen = true;
          highlightedIdx = 0;
          inputEl.setAttribute('aria-expanded', 'true');
          refreshDropdownDom();
        });

        inputEl.addEventListener('input', (event) => {
          searchQuery = event.target.value;
          selectedEpisode = null;
          dropdownOpen = true;
          highlightedIdx = 0;
          inputEl.setAttribute('aria-expanded', 'true');
          const submitBtn = container.querySelector('#submit-guess-btn');
          if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<span>Erst eine Episode auswählen</span>${ui.arrowRightSvg()}`;
          }
          container.querySelector('.selected-ep-bar')?.remove();
          refreshDropdownDom();
        });

        inputEl.addEventListener('keydown', (event) => {
          const matches = searchEpisodes(index.episodes, searchQuery, maxSeason);
          const guessedSet = new Set(guesses.map((g) => episodeKey(g.season, g.number)));
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            dropdownOpen = true;
            highlightedIdx = Math.min(Math.max(0, matches.length - 1), highlightedIdx + 1);
            refreshDropdownDom();
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            highlightedIdx = Math.max(0, highlightedIdx - 1);
            refreshDropdownDom();
          } else if (event.key === 'Escape') {
            dropdownOpen = false;
            inputEl.setAttribute('aria-expanded', 'false');
            refreshDropdownDom();
          } else if (event.key === 'Enter') {
            event.preventDefault();
            if (selectedEpisode) {
              submitGuess(selectedEpisode);
              return;
            }
            const candidate = matches[highlightedIdx];
            if (candidate && !guessedSet.has(episodeKey(candidate.season, candidate.number))) {
              selectedEpisode = candidate;
              searchQuery = `${formatEpisodeCode(candidate.season, candidate.number)} — ${candidate.name}`;
              dropdownOpen = false;
              render();
              container.querySelector('#submit-guess-btn')?.focus();
            }
          }
        });

        inputEl.addEventListener('blur', () => {
          window.setTimeout(() => {
            dropdownOpen = false;
            inputEl.setAttribute('aria-expanded', 'false');
            refreshDropdownDom();
          }, 120);
        });

        if (dropdownOpen) refreshDropdownDom();
      }

      container.querySelector('#clear-selected-btn')?.addEventListener('click', () => {
        selectedEpisode = null;
        searchQuery = '';
        dropdownOpen = true;
        render();
        container.querySelector('#detective-search-input')?.focus();
      });

      container.querySelector('#submit-guess-btn')?.addEventListener('click', () => submitGuess());
      container.querySelector('#restart-run-btn')?.addEventListener('click', () => startNextRound({ resetRun: true }));
      container.querySelector('#next-round-btn')?.addEventListener('click', () => {
        startNextRound({ resetRun: phase === 'lost' });
      });
    }

    window.addEventListener('keydown', handleGlobalKeyDown);
    if (tryRestoreSession()) {
      render();
      ui.showToast(copy.restoreToast || 'Laufende Runde fortgesetzt! 🔍');
    } else {
      startNextRound({ resetRun: true });
    }

    return {
      unmount() {
        destroyed = true;
        window.removeEventListener('keydown', handleGlobalKeyDown);
      },
    };
  }

  return { mount };
}
