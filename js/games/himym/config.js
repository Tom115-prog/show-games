/**
 * How I Met Your Mother — Show Game Config (EN, MacLaren's Pub Edition).
 * Plugs into the 5 shared game engines in js/games/shared/.
 */

export const HIMYM_CONFIG = {
  language: 'en',
  lifeTheme: 'umbrella',
  characters: [
    { id: 'ted', name: 'Ted', initial: 'T', ring: '#2B6CB0', matchNames: ['ted'] },
    { id: 'marshall', name: 'Marshall', initial: 'M', ring: '#1E5C45', matchNames: ['marshall'] },
    { id: 'lily', name: 'Lily', initial: 'L', ring: '#A63434', matchNames: ['lily'] },
    { id: 'robin', name: 'Robin', initial: 'R', ring: '#7B5EA7', matchNames: ['robin'] },
    { id: 'barney', name: 'Barney', initial: 'B', ring: '#D99B16', matchNames: ['barney'] },
  ],
  whoSaidIt: {
    icon: '🍺',
    title: 'Bro Code: Who Said It?',
    subtitle: (count) => `${count} Original-Zitate · Wer in der Stamm-Booth hat diesen Satz rausgehauen?`,
    padBrand: 'MacLaren’s Pub · Bro Code',
    padClass: 'quote-pad-himym',
    openQuote: '“',
    closeQuote: '”',
    streakToast: (streak) => `☂️ ${streak}er-Streak! Legen—wait for it—dary!`,
    restoreToast: 'Laufende Runde im MacLaren’s fortgesetzt! 🍺',
    summaryHeadlines: {
      newBest: 'Legen—wait for it—dary! Neuer Rekord!',
      high: 'True Story — absolut stark abgeräumt!',
      mid: 'Gute Runde in der roten Stamm-Booth!',
      low: 'Zeit für einen Scotch und eine zweite Runde!',
    },
  },
  globle: {
    icon: '☂️',
    title: 'Yellow Umbrella Detektiv',
    subtitle: (count) => `${count} Szenenbilder · Finde die richtige Nacht zwischen 2005 und 2014.`,
    searchPlaceholder: 'Staffel 2 Episode 9, S02E09, Slap Bet oder Pineapple …',
    searchExample: 'z. B. Staffel 2 Episode 9 oder Slap Bet',
    searchEmptyHint: 'Keine passende Episode gefunden — probiere z. B. „Staffel 2 Episode 9“ oder „Pineapple“.',
    keyboardCode: '2x09',
    keyboardExample: 'Slap Bet',
    fallbackSummary: 'Eine legendäre Nacht im MacLaren’s Pub.',
    titleClueMode: 'wordCount',
    restoreToast: 'Laufende Suche fortgesetzt! ☂️',
  },
  geoguessr: {
    icon: '📍',
    title: 'MacLaren’s Zeitstrahl',
    subtitle: (count) => `${count} Szenenbilder · Pinn die Szene zwischen Staffel 1 und 9.`,
    summarySubtitle: (maxTotal) => `Dein MacLaren’s-Endergebnis (max. ${maxTotal} Punkte).`,
    pinPrompt: (first, last) => `Setze deinen Pin auf dem Zeitstrahl (S${first}–S${last})`,
    fallbackSummary: 'Eine legendäre Nacht im MacLaren’s Pub.',
    altPlaying: 'HIMYM-Szenenbild zum Einordnen',
    restoreToast: 'Laufende Zeitstrahl-Runde fortgesetzt! 📍',
    rankTitles: (score) => {
      if (score >= 4500) return 'Legen—wait for it—dary! ☂️👑';
      if (score >= 3600) return 'Stammgast in der roten Booth';
      if (score >= 2400) return 'Ehrenmitglied im Bro Code';
      if (score >= 1200) return 'Guter Rewatch-Kandidat';
      return 'Zeit für Staffel 1 bis 9 — Suit up!';
    },
  },
  higherOrLower: {
    icon: '⭐',
    title: 'Higher or Lower',
    subtitle: (count, source) => `${count} Nächte im MacLaren’s mit echten ${source}-Fan-Ratings im Duell.`,
    streakToast: (streak) => `⭐ ${streak}er-Streak! High Five!`,
    restoreToast: 'Laufendes Duell fortgesetzt! ⭐',
    fallbackSummary: 'Eine legendäre Episode aus How I Met Your Mother.',
    summaryHeadlines: {
      newBest: 'Legen—wait for it—dary! Neuer Highscore!',
      high: 'Challenge accepted — starkes Rating-Gespür!',
      mid: 'Gute Runde im MacLaren’s Pub!',
    },
  },
  parallelPlot: {
    icon: '🔀',
    title: 'Parallel-Plot',
    subtitle: (count) => `${count} Folgen mit getrennten A/B-Plots · Welche Abende gehören zusammen?`,
    modes: {
      quizLabel: 'Was machten die anderen?',
      mixLabel: 'Plot-Mix (3 Paare)',
    },
    mainPlotBadge: 'Haupthandlung',
    mainPlotQuestion: 'Was passierte in GENAU derselben Folge?',
    mixHint: 'Tippe links einen Plot A und rechts den passenden Plot B aus derselben Folge an!',
    plotALabel: 'Plot A',
    plotBLabel: 'Plot B',
    streakToast: (streak) => `🔀 ${streak}er-Streak! Bro-Code-Gedächtnis!`,
    perfectBoardToast: '☂️ Perfektes Brett! +100 Bonus-Punkte!',
    restoreToast: 'Laufende Parallel-Plot-Runde fortgesetzt! 🔀',
    summaryHeadlines: {
      newBest: 'Neuer Rekord im MacLaren’s-Archiv!',
      high: 'Starkes Episoden-Gedächtnis — True Story!',
      mid: 'Gute Runde in der Stamm-Booth!',
    },
  },
};
