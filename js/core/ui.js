/**
 * Reusable inline SVG icons, loaders, toasts & mini confetti burst.
 */

import { escapeHtml } from './utils.js';

export function friendsDotsHtml(extraClass = '') {
  return `<span class="friends-dots ${extraClass}" aria-hidden="true"><span class="dot dot-red"></span><span class="dot dot-yellow"></span><span class="dot dot-blue"></span></span>`;
}

export function stylizedFriendsTitleHtml() {
  return [
    'F',
    '<span class="sep-dot dot-red" aria-hidden="true"></span>',
    'R',
    '<span class="sep-dot dot-blue" aria-hidden="true"></span>',
    'I',
    '<span class="sep-dot dot-yellow" aria-hidden="true"></span>',
    'E',
    '<span class="sep-dot dot-red" aria-hidden="true"></span>',
    'N',
    '<span class="sep-dot dot-yellow" aria-hidden="true"></span>',
    'D',
    '<span class="sep-dot dot-blue" aria-hidden="true"></span>',
    'S',
  ].join('');
}

export function peepholeFrameSvg(className = 'peephole-emblem') {
  return `
    <svg class="${className}" viewBox="0 0 120 146" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="10" y="10" width="100" height="126" rx="18" fill="#F2C14E" stroke="#2B2129" stroke-width="4.5"/>
      <path d="M60 3C66 3 71 7 73 12H47C49 7 54 3 60 3Z" fill="#F2C14E" stroke="#2B2129" stroke-width="4" stroke-linejoin="round"/>
      <rect x="24" y="25" width="72" height="96" rx="10" fill="#70519B" stroke="#2B2129" stroke-width="4"/>
      <rect x="31" y="32" width="58" height="82" rx="6" fill="#5B3F87"/>
      <circle cx="60" cy="68" r="13" fill="#FAF4EA" stroke="#2B2129" stroke-width="3.5"/>
      <circle cx="60" cy="68" r="5" fill="#2B2129"/>
      <circle cx="57" cy="65" r="2" fill="#FFFDF8"/>
      <circle cx="24" cy="18" r="3" fill="#FFFDF8" opacity="0.7"/>
      <circle cx="96" cy="18" r="3" fill="#FFFDF8" opacity="0.7"/>
      <circle cx="24" cy="128" r="3" fill="#FFFDF8" opacity="0.7"/>
      <circle cx="96" cy="128" r="3" fill="#FFFDF8" opacity="0.7"/>
    </svg>
  `;
}

export function clapperboardSvg(className = 'hollywood-emblem') {
  return `
    <svg class="${className}" viewBox="0 0 120 110" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="10" y="36" width="100" height="66" rx="10" fill="#241C20" stroke="#241C20" stroke-width="4"/>
      <path d="M12 36L20 12L106 4L110 26L12 36Z" fill="#E8B53E" stroke="#241C20" stroke-width="4" stroke-linejoin="round"/>
      <path d="M32 11L26 35M56 9L50 32M80 6L74 30M100 4L95 27" stroke="#241C20" stroke-width="6" stroke-linecap="round"/>
      <rect x="18" y="45" width="84" height="48" rx="6" fill="#FFFDF7"/>
      <polygon points="60 51 64 62 76 63 67 71 70 83 60 76 50 83 53 71 44 63 56 62" fill="#E8B53E" stroke="#241C20" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="28" cy="54" r="3" fill="#C93838"/>
      <circle cx="92" cy="54" r="3" fill="#C93838"/>
    </svg>
  `;
}

export function b99BadgeSvg(className = 'b99-emblem') {
  return `
    <svg class="${className}" viewBox="0 0 120 140" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M60 8L104 22V66C104 98 84 120 60 132C36 120 16 98 16 66V22L60 8Z" fill="#F4C430" stroke="#142638" stroke-width="5" stroke-linejoin="round"/>
      <path d="M60 19L94 30V65C94 91 78 109 60 119C42 109 26 91 26 65V30L60 19Z" fill="#1E4E79" stroke="#142638" stroke-width="3.5" stroke-linejoin="round"/>
      <text x="60" y="38" text-anchor="middle" fill="#F4C430" font-family="Oswald, sans-serif" font-size="13" font-weight="700" letter-spacing="1.5">NYPD</text>
      <text x="60" y="82" text-anchor="middle" fill="#FFFDF7" font-family="Oswald, sans-serif" font-size="44" font-weight="700">99</text>
      <polygon points="60 91 63 98 70.5 98.5 64.7 103.3 66.5 110.5 60 106.5 53.5 110.5 55.3 103.3 49.5 98.5 57 98" fill="#F4C430"/>
    </svg>
  `;
}

export function crimeTapeHtml(text = 'CRIME SCENE · DO NOT CROSS · NINE-NINE! · ', extraClass = '') {
  return `
    <div class="crime-tape ${extraClass}" aria-hidden="true">
      <span>${escapeHtml(text.repeat(5))}</span>
    </div>
  `;
}

export function himymUmbrellaSvg(className = 'himym-emblem') {
  return `
    <svg class="${className}" viewBox="0 0 132 132" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <!-- Yellow Umbrella -->
      <path d="M18 62C18 35 39 18 66 18C93 18 114 35 114 62C102 55 90 55 82 62C74 55 58 55 50 62C42 55 30 55 18 62Z" fill="#F2C53D" stroke="#2F1D16" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M66 18C56 30 50 45 50 62M66 18C76 30 82 45 82 62" stroke="#2F1D16" stroke-width="3"/>
      <path d="M66 10V18" stroke="#2F1D16" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M66 60V104C66 112 58 116 52 112C48 109 48 104 51 101" stroke="#2F1D16" stroke-width="5" stroke-linecap="round"/>
      <!-- Mini Blue French Horn badge -->
      <circle cx="96" cy="96" r="24" fill="#2B6CB0" stroke="#2F1D16" stroke-width="4"/>
      <circle cx="94" cy="98" r="10" fill="none" stroke="#FFFBF1" stroke-width="3.5"/>
      <circle cx="94" cy="98" r="4.5" fill="none" stroke="#FFFBF1" stroke-width="2.5"/>
      <path d="M101 90L110 81M105 80L112 87" stroke="#FFFBF1" stroke-width="3.5" stroke-linecap="round"/>
    </svg>
  `;
}

export function coffeeCupSvg(filled = true) {
  const cupColor = filled ? '#FFFDF8' : '#EFE5D5';
  const liquidColor = filled ? '#6B4226' : '#D2C2B0';
  return `
    <svg class="coffee-cup ${filled ? '' : 'is-lost'}" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M6 10H20V18C20 21.3137 17.3137 24 14 24H12C8.68629 24 6 21.3137 6 18V10Z" fill="${cupColor}" stroke="#2B2129" stroke-width="2" stroke-linejoin="round"/>
      <path d="M20 12H22C23.6569 12 25 13.3431 25 15C25 16.6569 23.6569 18 22 18H20" stroke="#2B2129" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="13" cy="10" rx="7" ry="2.2" fill="${liquidColor}" stroke="#2B2129" stroke-width="1.8"/>
      ${
        filled
          ? `<path d="M10.5 6C10.5 4.8 11.4 4.2 11.4 3M14.5 6C14.5 4.8 15.4 4.2 15.4 3" stroke="#8B6BB8" stroke-width="1.8" stroke-linecap="round"/>`
          : ''
      }
      <path d="M4 25H22" stroke="#2B2129" stroke-width="2" stroke-linecap="round"/>
    </svg>
  `;
}

export function renderCoffeeLives(lives, maxLives = 3) {
  let html = '';
  for (let i = 0; i < maxLives; i += 1) {
    html += coffeeCupSvg(i < lives);
  }
  return `<span class="coffee-lives" aria-label="${lives} von ${maxLives} Kaffeetassen übrig">${html}</span>`;
}

export function b99LifeBadgeSvg(filled = true) {
  const outer = filled ? '#F4C430' : '#D9DFE6';
  const inner = filled ? '#1E4E79' : '#B5C0CC';
  const textFill = filled ? '#FFFDF7' : '#6D7A87';
  return `
    <svg class="life-icon ${filled ? '' : 'is-lost'}" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M14 2L24 5.5V14C24 20 19.6 24.3 14 26.5C8.4 24.3 4 20 4 14V5.5L14 2Z" fill="${outer}" stroke="#142638" stroke-width="2" stroke-linejoin="round"/>
      <path d="M14 5L21 7.6V14C21 18.6 17.8 21.8 14 23.6C10.2 21.8 7 18.6 7 14V7.6L14 5Z" fill="${inner}" stroke="#142638" stroke-width="1.3" stroke-linejoin="round"/>
      <text x="14" y="17.2" text-anchor="middle" fill="${textFill}" font-family="Oswald, sans-serif" font-size="9.5" font-weight="700">99</text>
    </svg>
  `;
}

export function himymLifeUmbrellaSvg(filled = true) {
  const canopy = filled ? '#F2C53D' : '#DFD5C3';
  const handle = filled ? '#2F1D16' : '#9B8C80';
  return `
    <svg class="life-icon ${filled ? '' : 'is-lost'}" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M3.5 14C3.5 8.2 8.2 4.5 14 4.5C19.8 4.5 24.5 8.2 24.5 14C22 12.6 19.5 12.6 17.5 14C15.5 12.6 12.5 12.6 10.5 14C8.5 12.6 6 12.6 3.5 14Z" fill="${canopy}" stroke="${handle}" stroke-width="1.9" stroke-linejoin="round"/>
      <path d="M14 2.5V4.5" stroke="${handle}" stroke-width="2" stroke-linecap="round"/>
      <path d="M14 13.5V22.5C14 24.2 12.3 25 11 24.2C10.1 23.6 10.1 22.4 10.8 21.8" stroke="${handle}" stroke-width="2.1" stroke-linecap="round"/>
    </svg>
  `;
}

export function renderShowLives(lives, maxLives = 3, theme = 'coffee') {
  if (theme === 'badge') {
    let html = '';
    for (let i = 0; i < maxLives; i += 1) {
      html += b99LifeBadgeSvg(i < lives);
    }
    return `<span class="coffee-lives" aria-label="${lives} von ${maxLives} Dienstmarken übrig">${html}</span>`;
  }
  if (theme === 'umbrella') {
    let html = '';
    for (let i = 0; i < maxLives; i += 1) {
      html += himymLifeUmbrellaSvg(i < lives);
    }
    return `<span class="coffee-lives" aria-label="${lives} von ${maxLives} gelben Regenschirmen übrig">${html}</span>`;
  }
  return renderCoffeeLives(lives, maxLives);
}

export function arrowLeftSvg() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>`;
}

export function arrowRightSvg() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`;
}

export function refreshSvg() {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`;
}

export function starSvg() {
  return `<svg viewBox="0 0 24 24" width="14" height="14" fill="#F2C14E" stroke="#2B2129" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
}

export function loaderHtml(label = 'Lade Daten …') {
  return `
    <div class="container">
      <div class="loader-card">
        ${friendsDotsHtml('loader-dots')}
        <p>${escapeHtml(label)}</p>
      </div>
    </div>
  `;
}

export function showToast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
  toast.textContent = message;
  root.appendChild(toast);

  window.setTimeout(() => {
    toast.classList.add('is-leaving');
    window.setTimeout(() => toast.remove(), 260);
  }, 2800);
}

const CONFETTI_COLORS = ['#E34B4B', '#F2C14E', '#3B9AD9', '#8B6BB8', '#2E8B6E'];

export function triggerMiniConfetti(originEl) {
  const root = document.getElementById('confetti-root');
  if (!root) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  let originX = window.innerWidth / 2;
  let originY = window.innerHeight * 0.35;
  if (originEl && typeof originEl.getBoundingClientRect === 'function') {
    const rect = originEl.getBoundingClientRect();
    originX = rect.left + rect.width / 2;
    originY = rect.top + rect.height / 2;
  }

  const pieceCount = 24;
  for (let i = 0; i < pieceCount; i += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    const angle = (Math.PI * 2 * i) / pieceCount + (Math.random() - 0.5) * 0.4;
    const distance = 90 + Math.random() * 140;
    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance + 60;
    const rot = (Math.random() - 0.5) * 560;

    piece.style.left = `${originX}px`;
    piece.style.top = `${originY}px`;
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    piece.style.setProperty('--tx', `${tx}px`);
    piece.style.setProperty('--ty', `${ty}px`);
    piece.style.setProperty('--rot', `${rot}deg`);

    root.appendChild(piece);
    window.setTimeout(() => piece.remove(), 1000);
  }
}
