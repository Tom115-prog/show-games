/**
 * Brooklyn Nine-Nine — Show Game Config (DE, 99th Precinct Edition).
 * Plugs into the 5 shared game engines in js/games/shared/.
 */

export const B99_CONFIG = {
  language: 'de',
  lifeTheme: 'badge',
  characters: [
    { id: 'jake', name: 'Jake', initial: 'J', ring: '#1E4E79', matchNames: ['jake', 'peralta'] },
    { id: 'amy', name: 'Amy', initial: 'A', ring: '#2E8B6E', matchNames: ['amy', 'santiago'] },
    { id: 'holt', name: 'Capt. Holt', initial: 'H', ring: '#142638', matchNames: ['raymond', 'holt'] },
    { id: 'rosa', name: 'Rosa', initial: 'R', ring: '#C83E3B', matchNames: ['rosa', 'diaz'] },
    { id: 'terry', name: 'Terry', initial: 'T', ring: '#D9822B', matchNames: ['terry', 'jeffords'] },
    { id: 'boyle', name: 'Boyle', initial: 'B', ring: '#6D5BA6', matchNames: ['charles', 'boyle'] },
    { id: 'gina', name: 'Gina', initial: 'G', ring: '#C44D87', matchNames: ['gina', 'linetti'] },
  ],
  whoSaidIt: {
    icon: '🗂️',
    title: 'Cold Open: Who Said It?',
    subtitle: (count) => `${count} deutsche Synchro-Zitate · Wer im 99. Revier hat das gesagt?`,
    padBrand: 'NYPD 99. Revier · Verhörprotokoll',
    padClass: 'quote-pad-b99',
    openQuote: '„',
    closeQuote: '“',
    streakToast: (streak) => `🚨 ${streak}er-Streak! Nine-Nine!`,
    restoreToast: 'Laufendes Verhör fortgesetzt! 🗂️',
    summaryHeadlines: {
      newBest: 'Ultimate Detective/Genius! Neuer Rekord!',
      high: 'Noice & Toit — Fall brillant gelöst!',
      mid: 'Solide Schicht im 99. Revier!',
      low: 'Zurück ins Verhörtraining — Cool, cool, cool!',
    },
  },
  globle: {
    icon: '🔍',
    title: 'Beweisfoto-Detektiv',
    subtitle: (count) => `${count} Beweisfotos · Errate die Fallakte in 6 Versuchen.`,
    searchPlaceholder: 'Staffel 5 Episode 4, Halloween, Pontiac oder Titel …',
    searchExample: 'z. B. Staffel 5 Episode 4 oder Halloween',
    searchEmptyHint: 'Keine passende Akte gefunden — probiere z. B. „Staffel 5 Episode 4“ oder „Pontiac“.',
    keyboardCode: '5x04',
    keyboardExample: 'Halloween',
    fallbackSummary: 'Eine Einsatzakte aus dem 99. Revier in Brooklyn.',
    titleClueMode: 'wordCount',
    restoreToast: 'Laufende Ermittlung fortgesetzt! 🔍',
  },
  geoguessr: {
    icon: '📍',
    title: 'Precinct-Zeitstrahl',
    subtitle: (count) => `${count} Einsatzfotos · Ordne die Akte zwischen Staffel 1 und 8 ein.`,
    summarySubtitle: (maxTotal) => `Deine Precinct-Auswertung (max. ${maxTotal} Punkte).`,
    pinPrompt: (first, last) => `Setze deine Markierung auf dem Zeitstrahl (S${first}–S${last})`,
    fallbackSummary: 'Eine Einsatzakte aus dem 99. Revier in Brooklyn.',
    altPlaying: 'Brooklyn-Nine-Nine-Beweisfoto zum Einordnen',
    restoreToast: 'Laufenden Zeitstrahl-Einsatz fortgesetzt! 📍',
    rankTitles: (score) => {
      if (score >= 4500) return 'Ultimate Detective/Genius 🚨👑';
      if (score >= 3600) return 'Ehren-Captain im 99. Revier';
      if (score >= 2400) return 'Solider Squad-Ermittler';
      if (score >= 1200) return 'Auf dem Weg zum Sergeant';
      return 'Zurück ins Archiv (S1–S8)!';
    },
  },
  higherOrLower: {
    icon: '⭐',
    title: 'Higher or Lower',
    subtitle: (count, source) => `${count} Einsätze im 99. Revier mit echten ${source}-Fan-Ratings im Duell.`,
    streakToast: (streak) => `⭐ ${streak}er-Streak! Noice & Toit!`,
    restoreToast: 'Laufendes Akten-Duell fortgesetzt! ⭐',
    fallbackSummary: 'Ein Einsatz aus dem 99. Revier in Brooklyn.',
    summaryHeadlines: {
      newBest: 'Genugtuung! Neuer Highscore!',
      high: 'Noice & Toit — starkes Rating-Gespür!',
      mid: 'Gute Schicht im 99. Revier!',
    },
  },
  parallelPlot: {
    icon: '🔀',
    title: 'Parallel-Plot',
    subtitle: (count) => `${count} Fallakten mit getrennten A/B-Plots · Welche Nebenfälle gehören zusammen?`,
    modes: {
      quizLabel: 'Was lief im Nebenfall?',
      mixLabel: 'Fall-Mix (3 Paare)',
    },
    mainPlotBadge: 'Hauptfall (Plot A)',
    mainPlotQuestion: 'Was passierte in GENAU derselben Folge?',
    mixHint: 'Tippe links einen Hauptfall (Plot A) und rechts den passenden Nebenfall (Plot B) an!',
    plotALabel: 'Hauptfall',
    plotBLabel: 'Nebenfall',
    streakToast: (streak) => `🔀 ${streak}er-Streak! Nine-Nine!`,
    perfectBoardToast: '🚨 Perfekte Fallakte! +100 Bonus-Punkte!',
    restoreToast: 'Laufende Fallakten-Runde fortgesetzt! 🔀',
    summaryHeadlines: {
      newBest: 'Neuer Rekord im 99. Revier!',
      high: 'Akte geschlossen — starkes Gedächtnis!',
      mid: 'Solide Schicht im Bullpen!',
    },
  },
};
