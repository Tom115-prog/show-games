/**
 * Shared Game Engine: "Timeline-GeoGuessr" (5-Round Proportional Timeline Pin).
 * Scales score decay & season range dynamically to each show's episode count.
 */

import { loadLocalJson } from '../../core/tvmaze.js';
import { createFairEpisodeDeck, loadImagePool, pickFairRoundItems } from '../../core/imagePool.js';
import {
  escapeHtml,
  extractYear,
  formatEpisodeCode,
  truncateText,
} from '../../core/utils.js';

const TOTAL_ROUNDS = 5;

function calculateGeoScore(distance, totalEpisodes) {
  if (distance === 0) return 1000;
  if (distance === 1) return 960;
  const decay = Math.max(20, Math.round(totalEpisodes * 0.15));
  return Math.max(0, Math.min(940, Math.round(1000 * Math.exp(-distance / decay))));
}

function defaultRankTitle(totalScore) {
  if (totalScore >= 4500) return 'Serien-Legende 👑';
  if (totalScore >= 3600) return 'Echter Superfan';
  if (totalScore >= 2400) return 'Solider Couch-Profi';
  if (totalScore >= 1200) return 'Guter Rewatch-Kandidat';
  return 'Zeit für einen Rewatch!';
}

export function createTimelineGeoguessrGame(config) {
  const copy = config.geoguessr || {};

  async function mount(container, { show, game, showData, storage, ui }) {
    const [{ episodesWithImages, index, counts }, ratingsPayload] = await Promise.all([
      loadImagePool(show.id, showData),
      loadLocalJson(`./data/${show.id}/ratings.json`).catch(() => ({ ratings: {} })),
    ]);

    const ratingsMap = ratingsPayload?.ratings || {};
    for (const ep of index.episodes) {
      const imdbEntry = ratingsMap[`${ep.season}-${ep.number}`];
      if (imdbEntry?.rating != null) {
        ep.rating = Number(imdbEntry.rating);
      }
    }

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

    const firstSeason = index.seasonMeta[0]?.season ?? 1;
    const lastSeason = index.seasonMeta[index.seasonMeta.length - 1]?.season ?? 1;
    const fallbackDeck = createFairEpisodeDeck(episodesWithImages);

    let roundItems = [];
    let roundIndex = 0;
    let pinAbs = Math.max(1, Math.round(index.total / 2));
    let totalScore = 0;
    let closeStreak = 0;
    let bestCloseStreak = 0;
    let closeHits = 0;
    let roundResults = [];
    let phase = 'playing'; // 'playing' | 'revealed' | 'summary'
    let lastSavedResult = null;
    let destroyed = false;

    function getStats() {
      return storage.getGameStats(show.id, game.id);
    }

    function persistSession() {
      if (phase === 'summary' || roundItems.length === 0) {
        storage.clearGameSession(show.id, game.id);
        return;
      }
      storage.saveGameSession(show.id, game.id, {
        roundRefs: roundItems.map((it) => ({
          season: it.episode.season,
          number: it.episode.number,
          thumbUrl: it.thumbUrl,
          fullUrl: it.fullUrl,
          source: it.source,
        })),
        roundIndex,
        pinAbs,
        totalScore,
        closeStreak,
        bestCloseStreak,
        closeHits,
        roundResults: roundResults.map((r) => ({
          guessSeason: r.guessEp.season,
          guessNumber: r.guessEp.number,
          targetSeason: r.targetEp.season,
          targetNumber: r.targetEp.number,
          distance: r.distance,
          points: r.points,
        })),
        phase,
      });
    }

    function startNewGame() {
      roundItems = pickFairRoundItems(episodesWithImages, Math.min(TOTAL_ROUNDS, episodesWithImages.length));
      roundIndex = 0;
      pinAbs = Math.max(1, Math.round(index.total / 2));
      totalScore = 0;
      closeStreak = 0;
      bestCloseStreak = 0;
      closeHits = 0;
      roundResults = [];
      phase = 'playing';
      lastSavedResult = null;
      storage.clearGameSession(show.id, game.id);
      persistSession();
      render();
    }

    function tryRestoreSession() {
      const saved = storage.loadGameSession(show.id, game.id);
      if (!saved || !Array.isArray(saved.roundRefs) || saved.roundRefs.length === 0) return false;

      const restoredItems = [];
      for (const ref of saved.roundRefs) {
        const ep = index.getEpisode(ref.season, ref.number);
        if (!ep) return false;
        restoredItems.push({
          episode: ep,
          thumbUrl: ref.thumbUrl || ep.image || ep.imageOriginal,
          fullUrl: ref.fullUrl || ep.imageOriginal || ep.image,
          source: ref.source || 'tvmaze',
        });
      }

      const restoredResults = [];
      if (Array.isArray(saved.roundResults)) {
        for (const rr of saved.roundResults) {
          const gEp = index.getEpisode(rr.guessSeason, rr.guessNumber);
          const tEp = index.getEpisode(rr.targetSeason, rr.targetNumber);
          if (!gEp || !tEp) return false;
          restoredResults.push({
            guessEp: gEp,
            targetEp: tEp,
            distance: Number(rr.distance) || 0,
            points: Number(rr.points) || 0,
          });
        }
      }

      roundItems = restoredItems;
      roundIndex = Math.max(0, Math.min(restoredItems.length - 1, Number(saved.roundIndex) || 0));
      pinAbs = Math.max(1, Math.min(index.total, Number(saved.pinAbs) || Math.round(index.total / 2)));
      totalScore = Number(saved.totalScore) || 0;
      closeStreak = Number(saved.closeStreak) || 0;
      bestCloseStreak = Number(saved.bestCloseStreak) || 0;
      closeHits = Number(saved.closeHits) || 0;
      roundResults = restoredResults;
      phase = saved.phase === 'revealed' && roundResults[roundIndex] ? 'revealed' : 'playing';
      return true;
    }

    function updatePin(newAbs) {
      if (phase !== 'playing') return;
      pinAbs = Math.max(1, Math.min(index.total, Math.round(Number(newAbs) || 1)));
      const ep = index.fromAbsoluteIndex(pinAbs);
      const slider = container.querySelector('#geo-timeline-slider');
      const readout = container.querySelector('#geo-pin-readout');
      if (slider) slider.value = String(pinAbs);
      if (readout && ep) {
        readout.textContent = `Staffel ${ep.season} · Folge ${ep.number} (#${ep.absoluteIndex} von ${index.total})`;
      }
      container.querySelectorAll('.timeline-season-block').forEach((el) => {
        el.classList.toggle('is-active', Number(el.getAttribute('data-season')) === ep?.season);
      });
    }

    function lockPin() {
      if (phase !== 'playing') return;
      const item = roundItems[roundIndex];
      const targetEp = index.getEpisode(item.episode.season, item.episode.number) || item.episode;
      const guessEp = index.fromAbsoluteIndex(pinAbs);
      const distance = Math.abs(guessEp.absoluteIndex - targetEp.absoluteIndex);
      const points = calculateGeoScore(distance, index.total);

      totalScore += points;
      if (distance <= 10) {
        closeHits += 1;
        closeStreak += 1;
        bestCloseStreak = Math.max(bestCloseStreak, closeStreak);
      } else {
        closeStreak = 0;
      }

      roundResults.push({ guessEp, targetEp, distance, points });
      storage.syncLiveHighScore(show.id, game.id, { score: totalScore, bestStreak: bestCloseStreak });
      phase = 'revealed';
      persistSession();
      render();

      if (distance <= 3) {
        ui.triggerMiniConfetti(container.querySelector('.geo-points-row'));
      }
    }

    function nextStep() {
      if (phase !== 'revealed') return;
      if (roundIndex + 1 >= roundItems.length) {
        phase = 'summary';
        storage.clearGameSession(show.id, game.id);
        lastSavedResult = storage.recordGameResult(show.id, game.id, {
          score: totalScore,
          bestStreak: bestCloseStreak,
          correct: closeHits,
          total: roundItems.length,
        });
        render();
        if (lastSavedResult?.isNewHighScore) {
          ui.triggerMiniConfetti(container.querySelector('.summary-card'));
        }
        return;
      }
      roundIndex += 1;
      pinAbs = Math.max(1, Math.round(index.total / 2));
      phase = 'playing';
      persistSession();
      render();
    }

    function handleKeyDown(event) {
      if (destroyed) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
      if (phase === 'playing' && event.key === 'Enter') {
        event.preventDefault();
        lockPin();
      } else if (phase === 'revealed' && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        nextStep();
      } else if (phase === 'summary' && event.key === 'Enter') {
        event.preventDefault();
        startNewGame();
      }
    }

    function renderSeasonBar(activeSeason = null) {
      const blocks = index.seasonMeta
        .map((s) => {
          const flexGrow = Math.max(1, s.count);
          const midAbs = Math.round((s.startIndex + s.endIndex) / 2);
          return `
            <button
              type="button"
              class="timeline-season-block ${activeSeason === s.season ? 'is-active' : ''}"
              style="flex: ${flexGrow};"
              data-season="${s.season}"
              data-mid="${midAbs}"
              title="Zu Staffel ${s.season} springen (${s.count} Folgen)"
              ${phase !== 'playing' ? 'disabled' : ''}
            >S${s.season}</button>
          `;
        })
        .join('');
      return `<div class="timeline-seasons" aria-label="Staffel-Leiste">${blocks}</div>`;
    }

    function renderResultTimeline(result) {
      const denom = Math.max(1, index.total - 1);
      const guessPct = ((result.guessEp.absoluteIndex - 1) / denom) * 100;
      const targetPct = ((result.targetEp.absoluteIndex - 1) / denom) * 100;
      const gapLeft = Math.min(guessPct, targetPct);
      const gapWidth = Math.max(1.2, Math.abs(targetPct - guessPct));

      return `
        <div class="timeline-result-wrap">
          ${renderSeasonBar(result.targetEp.season)}
          <div class="timeline-result-bar">
            <span class="timeline-gap" style="left: ${gapLeft}%; width: ${gapWidth}%;"></span>
            <span class="timeline-marker is-guess" style="left: ${guessPct}%;" title="Dein Pin: ${escapeHtml(formatEpisodeCode(result.guessEp.season, result.guessEp.number))}">
              <span class="marker-label">Du</span>
            </span>
            <span class="timeline-marker is-target" style="left: ${targetPct}%;" title="Echte Folge: ${escapeHtml(formatEpisodeCode(result.targetEp.season, result.targetEp.number))}">
              <span class="marker-label">Echt</span>
            </span>
          </div>
          <div class="timeline-legend">
            <span>📍 Dein Pin: <strong>${escapeHtml(formatEpisodeCode(result.guessEp.season, result.guessEp.number))}</strong></span>
            <span>🎯 Echt: <strong>${escapeHtml(formatEpisodeCode(result.targetEp.season, result.targetEp.number))}</strong></span>
          </div>
        </div>
      `;
    }

    function renderSummary() {
      const maxTotal = roundItems.length * 1000;
      const pct = Math.round((totalScore / maxTotal) * 100);
      const isNewBest = Boolean(lastSavedResult?.isNewHighScore);
      const rankTitle =
        typeof copy.rankTitles === 'function' ? copy.rankTitles(totalScore) : defaultRankTitle(totalScore);

      const recapRows = roundResults
        .map((r, i) => {
          const distLabel = r.distance === 0 ? 'Exakt!' : `±${r.distance}`;
          return `
            <div class="geo-recap-row">
              <span class="guess-index">R${i + 1}</span>
              <div class="geo-recap-title">
                <strong>${escapeHtml(r.targetEp.name)}</strong>
                <span>Dein Pin: ${escapeHtml(formatEpisodeCode(r.guessEp.season, r.guessEp.number))} · Echt: ${escapeHtml(formatEpisodeCode(r.targetEp.season, r.targetEp.number))}</span>
              </div>
              <div class="geo-recap-score">
                <span class="pill ${r.distance <= 5 ? 'pill-green' : r.distance <= 20 ? 'pill-yellow' : 'pill-muted'}">${escapeHtml(distLabel)}</span>
                <strong>${r.points} Pkt.</strong>
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <section class="summary-card">
          ${isNewBest ? '<span class="pill pill-yellow">🏆 Neuer Highscore</span>' : '<span class="pill pill-purple">5 Runden abgeschlossen</span>'}
          <h2>${escapeHtml(rankTitle)}</h2>
          <div class="geo-total-score">
            <span class="geo-total-num">${totalScore}</span>
            <span class="geo-total-max">/ ${maxTotal} Punkte</span>
          </div>
          <div class="score-progress-bar" aria-label="${pct}% der Maximalpunktzahl">
            <span style="width: ${pct}%;"></span>
          </div>
          <div class="geo-recap-list">${recapRows}</div>
          <div class="summary-actions">
            <button type="button" class="btn btn-primary" id="play-again-btn">Neue 5 Runden spielen</button>
            <a href="#/${encodeURIComponent(show.id)}" class="btn btn-secondary">Zurück zu ${escapeHtml(show.title)}</a>
          </div>
        </section>
      `;
    }

    function render() {
      if (destroyed) return;
      const stats = getStats();
      const displayHigh = Math.max(stats.highScore, totalScore);
      const lastResult = roundResults[roundResults.length - 1] || null;
      const currentItem = roundItems[roundIndex];
      const pinEp = index.fromAbsoluteIndex(pinAbs);
      const maxTotal = roundItems.length * 1000;

      const hudHtml = `
        <div class="game-hud" aria-label="Spielstatus">
          <div class="hud-box">
            <span class="hud-label">Runde</span>
            <div class="hud-value">${Math.min(roundIndex + 1, roundItems.length)} / ${roundItems.length}</div>
          </div>
          <div class="hud-box">
            <span class="hud-label">Punkte</span>
            <div class="hud-value">${totalScore}</div>
          </div>
          <div class="hud-box">
            <span class="hud-label">Letzte Distanz</span>
            <div class="hud-value">${lastResult && phase !== 'playing' ? (lastResult.distance === 0 ? 'Exakt!' : `±${lastResult.distance}`) : '—'}</div>
          </div>
          <div class="hud-box">
            <span class="hud-label">Highscore</span>
            <div class="hud-value">${displayHigh}</div>
          </div>
        </div>
      `;

      if (phase === 'summary') {
        const sumSub =
          typeof copy.summarySubtitle === 'function'
            ? copy.summarySubtitle(maxTotal)
            : `Dein Zeitstrahl-Endergebnis (max. ${maxTotal} Punkte).`;
        container.innerHTML = `
          <div class="game-stage">
            <div class="game-topbar">
              <div class="game-title-block">
                <h1>${escapeHtml(copy.icon || '📍')} ${escapeHtml(copy.title || 'Zeitstrahl-GeoGuessr')}</h1>
                <p>${escapeHtml(sumSub)}</p>
              </div>
            </div>
            ${hudHtml}
            ${renderSummary()}
          </div>
        `;
        container.querySelector('#play-again-btn')?.addEventListener('click', startNewGame);
        return;
      }

      const isLastRound = roundIndex + 1 >= roundItems.length;
      const targetEp = index.getEpisode(currentItem.episode.season, currentItem.episode.number) || currentItem.episode;
      const code = formatEpisodeCode(targetEp.season, targetEp.number);
      const year = extractYear(targetEp.airdate);

      const pinPrompt =
        typeof copy.pinPrompt === 'function'
          ? copy.pinPrompt(firstSeason, lastSeason)
          : `Setze deinen Pin auf dem Zeitstrahl (S${firstSeason}–S${lastSeason})`;

      const actionCardHtml =
        phase === 'playing'
          ? `
            <section class="card timeline-widget" aria-label="Zeitstrahl-Tipp">
              <div class="picker-label-row">
                <span>${escapeHtml(pinPrompt)}</span>
                <strong id="geo-pin-readout">Staffel ${pinEp.season} · Folge ${pinEp.number} (#${pinEp.absoluteIndex} von ${index.total})</strong>
              </div>

              ${renderSeasonBar(pinEp.season)}

              <div class="episode-stepper">
                <button type="button" class="btn btn-secondary btn-sm stepper-btn" id="geo-minus-btn" aria-label="Eine Folge früher">−</button>
                <input
                  type="range"
                  id="geo-timeline-slider"
                  class="timeline-slider"
                  min="1"
                  max="${index.total}"
                  value="${pinAbs}"
                  aria-label="Episode auf dem Zeitstrahl wählen"
                >
                <button type="button" class="btn btn-secondary btn-sm stepper-btn" id="geo-plus-btn" aria-label="Eine Folge später">+</button>
              </div>

              <button type="button" class="btn btn-primary picker-submit" id="geo-lock-btn">
                <span>📍 Pin einloggen!</span>
                ${ui.arrowRightSvg()}
              </button>
            </section>
          `
          : `
            <section class="feedback-card ${lastResult.distance <= 10 ? 'is-correct' : ''}" aria-live="polite">
              <div class="geo-points-row">
                <div class="feedback-verdict">
                  +${lastResult.points} <span style="font-size: 0.95rem; font-weight: 700; color: var(--ink-secondary);">/ 1.000 Punkte</span>
                </div>
                <span class="pill ${lastResult.distance === 0 ? 'pill-green' : lastResult.distance <= 10 ? 'pill-yellow' : 'pill-purple'}">
                  ${lastResult.distance === 0 ? '🎯 Volltreffer!' : `${lastResult.distance} ${lastResult.distance === 1 ? 'Folge' : 'Folgen'} daneben`}
                </span>
              </div>

              <div class="score-progress-bar">
                <span style="width: ${Math.round((lastResult.points / 1000) * 100)}%;"></span>
              </div>

              ${renderResultTimeline(lastResult)}

              <div>
                <div class="episode-badges" style="margin-bottom: 0.4rem;">
                  <span class="pill pill-purple">${escapeHtml(code)}</span>
                  ${year ? `<span class="pill pill-muted">${escapeHtml(year)}</span>` : ''}
                  ${
                    targetEp.rating != null
                      ? `<span class="pill pill-yellow">${ui.starSvg()} ${Number(targetEp.rating).toFixed(1)}</span>`
                      : ''
                  }
                </div>
                <h3 style="font-size: 1.3rem; margin-bottom: 0.3rem;">„${escapeHtml(targetEp.name)}“</h3>
                <p class="episode-summary">${escapeHtml(truncateText(targetEp.summary || copy.fallbackSummary || `Eine Episode aus ${show.title}.`, 240))}</p>
              </div>

              <div class="feedback-actions">
                <button type="button" class="btn btn-primary" id="geo-next-btn">
                  <span>${isLastRound ? 'Endergebnis ansehen' : 'Nächste Runde'}</span>
                  ${ui.arrowRightSvg()}
                </button>
              </div>
            </section>
          `;

      const subtitleText =
        typeof copy.subtitle === 'function'
          ? copy.subtitle(counts.total)
          : `${counts.total} Szenenbilder · Wo auf dem Zeitstrahl gehört dieses Bild hin?`;

      container.innerHTML = `
        <div class="game-stage">
          <div class="game-topbar">
            <div class="game-title-block">
              <h1>${escapeHtml(copy.icon || '📍')} ${escapeHtml(copy.title || 'Zeitstrahl-GeoGuessr')}</h1>
              <p>${escapeHtml(subtitleText)}</p>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem;">
              <span class="pill pill-yellow">Runde ${roundIndex + 1} / ${roundItems.length}</span>
              ${(roundIndex > 0 || phase === 'revealed') ? '<button type="button" class="btn btn-secondary btn-sm" id="restart-run-btn">Neue Runde</button>' : ''}
            </div>
          </div>

          ${hudHtml}

          <section class="card geo-card">
            <div class="geo-frame">
              <img
                src="${escapeHtml(currentItem.fullUrl)}"
                alt="${phase === 'playing' ? escapeHtml(copy.altPlaying || `${show.title}-Szenenbild zum Einordnen`) : `Standbild aus ${escapeHtml(targetEp.name)}`}"
                class="geo-img"
                decoding="async"
              >
              ${
                phase !== 'playing'
                  ? `<span class="detective-source-tag">Quelle: ${currentItem.source === 'tmdb' ? 'TMDB' : 'TVMaze'}</span>`
                  : ''
              }
            </div>
          </section>

          ${actionCardHtml}

          <p class="keyboard-hint">
            Tipp: Klicke eine Staffel oben an für einen schnellen Sprung · <kbd>Enter</kbd> loggt den Pin ein
          </p>
        </div>
      `;

      const geoImg = container.querySelector('.geo-img');
      geoImg?.addEventListener('error', () => {
        const triedThumb = geoImg.dataset.triedThumb === '1';
        if (!triedThumb && currentItem.thumbUrl && geoImg.src !== currentItem.thumbUrl) {
          geoImg.dataset.triedThumb = '1';
          geoImg.src = currentItem.thumbUrl;
          return;
        }
        const frame = container.querySelector('.geo-frame');
        if (frame) {
          frame.innerHTML = `
            <div class="img-error-fallback">
              <p>Dieses Bild konnte gerade nicht geladen werden.</p>
              <button type="button" class="btn btn-secondary btn-sm" id="swap-broken-geo-btn">Anderes Bild laden</button>
            </div>
          `;
          frame.querySelector('#swap-broken-geo-btn')?.addEventListener('click', () => {
            const usedIds = new Set(roundItems.map((it) => it.episode.id));
            const replacement = fallbackDeck.nextExcluding(usedIds);
            if (replacement) {
              roundItems[roundIndex] = replacement;
              persistSession();
              render();
            }
          });
        }
      });

      container.querySelectorAll('.timeline-season-block[data-mid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          updatePin(Number(btn.getAttribute('data-mid')));
        });
      });

      const slider = container.querySelector('#geo-timeline-slider');
      slider?.addEventListener('input', (e) => updatePin(e.target.value));
      slider?.addEventListener('change', (e) => updatePin(e.target.value));

      container.querySelector('#geo-minus-btn')?.addEventListener('click', () => updatePin(pinAbs - 1));
      container.querySelector('#geo-plus-btn')?.addEventListener('click', () => updatePin(pinAbs + 1));
      container.querySelector('#geo-lock-btn')?.addEventListener('click', lockPin);
      container.querySelector('#geo-next-btn')?.addEventListener('click', nextStep);
      container.querySelector('#restart-run-btn')?.addEventListener('click', startNewGame);
    }

    window.addEventListener('keydown', handleKeyDown);
    if (tryRestoreSession()) {
      render();
      ui.showToast(copy.restoreToast || 'Laufende Runde fortgesetzt! 📍');
    } else {
      startNewGame();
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
