/**
 * Central Show & Game Registry (Single Source of Truth).
 * Supports active playable shows ('active') and design-world previews ('preview').
 */

export const SHOWS = [
  {
    id: 'friends',
    title: 'Friends',
    tvmazeId: 431,
    years: '1994 – 2004',
    episodeCount: 236,
    posterUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/41/104565.jpg',
    tagline: 'Central Perk, sechs Freunde und 236 legendäre Episoden aus dem 90er-Jahre-New-York.',
    badge: 'Spielbar · 6 Spiele',
    ctaLabel: 'Ab ins Central Perk',
    insideJokes: ['Central Perk', 'Apt. 20', 'Pivot!', 'Smelly Cat', 'How you doin’?'],
    status: 'active',
    games: [
      {
        id: 'who-said-it',
        title: 'Who Said It?',
        subtitle: 'Ordne ikonische & knifflige Original-Zitate Rachel, Monica, Phoebe, Joey, Chandler oder Ross zu.',
        badge: 'Zitate · Tyra-Modus',
        icon: '☕',
        stripe: 'purple',
        detail: '~400 Zitate · inkl. Tyra-Modus',
        loadModule: () => import('./games/friends/who-said-it.js'),
      },
      {
        id: 'real-or-fake',
        title: 'Echt oder erfunden?',
        subtitle: '„The One Where…“ — erkennst du, welche Folgen es wirklich gab und welche frei erfunden sind?',
        badge: 'TV-Guide · Polaroids',
        icon: '📺',
        stripe: 'yellow',
        detail: '234 echte vs. 234 Fake-Titel',
        loadModule: () => import('./games/friends/real-or-fake.js'),
      },
      {
        id: 'episode-globle',
        title: 'Episode-Detektiv',
        subtitle: 'Suche die richtige Folge anhand eines unscharfen Bildes — mit Wärme-Tipps, Rating & Folgen-Metadaten.',
        badge: 'Suche · 6 Versuche',
        icon: '🔍',
        stripe: 'purple',
        detail: 'Wärme, Rating & Folgen-Metadaten',
        loadModule: () => import('./games/friends/episode-globle.js'),
      },
      {
        id: 'timeline-geoguessr',
        title: 'Friends-GeoGuessr',
        subtitle: '5 Runden mit klaren Szenenbildern: Setze deinen Pin möglichst genau auf den S1–S10-Zeitstrahl.',
        badge: 'Zeitstrahl · 5 Runden',
        icon: '📍',
        stripe: 'yellow',
        detail: 'Bis zu 1.000 Pkt./Runde · max. 5.000',
        loadModule: () => import('./games/friends/timeline-geoguessr.js'),
      },
      {
        id: 'higher-or-lower',
        title: 'Higher or Lower',
        subtitle: 'Zwei Folgen im direkten Duell: Welche hat das höhere echte IMDb-Fan-Rating?',
        badge: 'IMDb-Duell · Streak',
        icon: '⭐',
        stripe: 'purple',
        detail: 'Echte IMDb-Ratings · 3 oder 1 Leben',
        loadModule: () => import('./games/friends/higher-or-lower.js'),
      },
      {
        id: 'parallel-plot',
        title: 'Parallel-Plot',
        subtitle: 'Du siehst Plot A — weißt du noch, was die anderen Freunde in derselben Folge gemacht haben?',
        badge: 'A/B-Plots · 2 Modi',
        icon: '🔀',
        stripe: 'yellow',
        detail: '150+ Folgen · Auswahl & 3er-Mix',
        loadModule: () => import('./games/friends/parallel-plot.js'),
      },
    ],
  },
  {
    id: 'brooklyn-99',
    title: 'Brooklyn Nine-Nine',
    tvmazeId: 49,
    tmdbId: 48891,
    imdbId: 'tt2467372',
    language: 'de',
    localEpisodesPath: './data/brooklyn-99/episodes.json',
    loadingLabel: 'Hole Fallakten aus dem 99. Revier …',
    years: '2013 – 2021',
    episodeCount: 152,
    posterUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/402/1007484.jpg',
    tagline: 'Das 99. Revier in Brooklyn: Fallakten, Absperrband, Halloween Heists und das trockenste Lächeln von Captain Holt.',
    badge: 'Spielbar · 5 Spiele (DE)',
    ctaLabel: 'Ins 99. Revier',
    insideJokes: ['Nine-Nine!', 'Cool, cool, cool', 'Halloween Heist', 'Cheddar', 'Noice & Toit', 'Genugtuung!'],
    status: 'active',
    games: [
      {
        id: 'who-said-it',
        title: 'Cold Open: Who Said It?',
        subtitle: 'Ordne deutsche Synchro-Zitate Jake, Amy, Capt. Holt, Rosa, Terry, Boyle oder Gina zu.',
        badge: 'Zitate · Tyra-Modus',
        icon: '🗂️',
        stripe: 'purple',
        detail: '140 DE-Zitate · inkl. Tyra-Modus',
        loadModule: async () => {
          const [{ createWhoSaidItGame }, { B99_CONFIG }] = await Promise.all([
            import('./games/shared/who-said-it.js'),
            import('./games/brooklyn-99/config.js'),
          ]);
          return createWhoSaidItGame(B99_CONFIG);
        },
      },
      {
        id: 'episode-globle',
        title: 'Beweisfoto-Detektiv',
        subtitle: 'Vom verschwommenen Tatort-Schnappschuss zur richtigen deutschen Fallakte in 6 Versuchen.',
        badge: 'Suche · 6 Versuche',
        icon: '🔍',
        stripe: 'yellow',
        detail: 'Wärme, IMDb-Rating & Wortanzahl',
        loadModule: async () => {
          const [{ createEpisodeGlobleGame }, { B99_CONFIG }] = await Promise.all([
            import('./games/shared/episode-globle.js'),
            import('./games/brooklyn-99/config.js'),
          ]);
          return createEpisodeGlobleGame(B99_CONFIG);
        },
      },
      {
        id: 'timeline-geoguessr',
        title: 'Precinct-Zeitstrahl',
        subtitle: '5 Runden mit Einsatzfotos: Setze deinen Pin präzise auf den S1–S8-Zeitstrahl.',
        badge: 'Zeitstrahl · 5 Runden',
        icon: '📍',
        stripe: 'purple',
        detail: 'Bis zu 1.000 Pkt./Runde · max. 5.000',
        loadModule: async () => {
          const [{ createTimelineGeoguessrGame }, { B99_CONFIG }] = await Promise.all([
            import('./games/shared/timeline-geoguessr.js'),
            import('./games/brooklyn-99/config.js'),
          ]);
          return createTimelineGeoguessrGame(B99_CONFIG);
        },
      },
      {
        id: 'higher-or-lower',
        title: 'Higher or Lower',
        subtitle: 'Zwei Einsätze aus dem 99. Revier im Duell: Welcher hat das höhere echte IMDb-Rating?',
        badge: 'IMDb-Duell · Streak',
        icon: '⭐',
        stripe: 'yellow',
        detail: 'Echte IMDb-Ratings · 3 oder 1 Leben',
        loadModule: async () => {
          const [{ createHigherOrLowerGame }, { B99_CONFIG }] = await Promise.all([
            import('./games/shared/higher-or-lower.js'),
            import('./games/brooklyn-99/config.js'),
          ]);
          return createHigherOrLowerGame(B99_CONFIG);
        },
      },
      {
        id: 'parallel-plot',
        title: 'Parallel-Plot',
        subtitle: 'Du siehst den Hauptfall — weißt du noch, was im Nebenfall derselben Folge lief?',
        badge: 'A/B-Plots · 2 Modi',
        icon: '🔀',
        stripe: 'purple',
        detail: '67 DE-Akten · Auswahl & 3er-Mix',
        loadModule: async () => {
          const [{ createParallelPlotGame }, { B99_CONFIG }] = await Promise.all([
            import('./games/shared/parallel-plot.js'),
            import('./games/brooklyn-99/config.js'),
          ]);
          return createParallelPlotGame(B99_CONFIG);
        },
      },
    ],
    upcomingGames: [
      {
        title: 'Demnächst: Cold Open → Fallakte',
        desc: 'Ordne legendäre B99-Cold-Opens (z. B. Backstreet Boys „I Want It That Way“, Boyle Bingo oder „Ehefrau oder Hund?“) der passenden Hauptfolge zu.',
        badge: 'Coming Soon · B99-Exklusiv',
      },
      {
        title: 'Demnächst: Revier-Gags & Insider',
        desc: 'Die kultigsten Running-Gags des 99. Reviers — von „Titel deines Sex-Tapes!“ bis Holt vs. Wuntch — gebündelt in einem eigenen Spezial-Quiz.',
        badge: 'Coming Soon · B99-Exklusiv',
      },
      {
        title: 'Demnächst: Serien-Connections (4×4-Puzzle)',
        desc: '16 Begriffe, 4 versteckte Kategorien à 4 — ein echtes Denkspiel für Superfans.',
        badge: 'Nächste Ausbaustufe',
      },
    ],
  },
  {
    id: 'himym',
    title: 'How I Met Your Mother',
    tvmazeId: 171,
    tmdbId: 1100,
    imdbId: 'tt0460649',
    language: 'en',
    loadingLabel: 'Hole Episoden aus dem MacLaren’s Pub …',
    years: '2005 – 2014',
    episodeCount: 208,
    posterUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/0/2451.jpg',
    tagline: 'Die rote Stamm-Booth im MacLaren’s Pub, ein gelber Regenschirm, ein blaues Waldhorn und legendäre Abende in Manhattan.',
    badge: 'Spielbar · 5 Spiele (EN)',
    ctaLabel: 'Ab ins MacLaren’s',
    insideJokes: ['Legen—wait for it—dary!', 'MacLaren’s Booth', 'Yellow Umbrella', 'Blue French Horn', 'Slap Bet', 'Suit Up!'],
    status: 'active',
    games: [
      {
        id: 'who-said-it',
        title: 'Bro Code: Who Said It?',
        subtitle: 'Ordne ikonische & knifflige Original-Zitate Ted, Marshall, Lily, Robin oder Barney zu.',
        badge: 'Zitate · Tyra-Modus',
        icon: '🍺',
        stripe: 'purple',
        detail: '150 EN-Zitate · inkl. Tyra-Modus',
        loadModule: async () => {
          const [{ createWhoSaidItGame }, { HIMYM_CONFIG }] = await Promise.all([
            import('./games/shared/who-said-it.js'),
            import('./games/himym/config.js'),
          ]);
          return createWhoSaidItGame(HIMYM_CONFIG);
        },
      },
      {
        id: 'episode-globle',
        title: 'Yellow Umbrella Detektiv',
        subtitle: 'Ein verschwommenes Bild, sechs Versuche — finde die richtige Nacht zwischen 2005 und 2014.',
        badge: 'Suche · 6 Versuche',
        icon: '☂️',
        stripe: 'yellow',
        detail: 'Wärme, IMDb-Rating & Wortanzahl',
        loadModule: async () => {
          const [{ createEpisodeGlobleGame }, { HIMYM_CONFIG }] = await Promise.all([
            import('./games/shared/episode-globle.js'),
            import('./games/himym/config.js'),
          ]);
          return createEpisodeGlobleGame(HIMYM_CONFIG);
        },
      },
      {
        id: 'timeline-geoguessr',
        title: 'MacLaren’s Zeitstrahl',
        subtitle: '5 Runden mit Szenenbildern: Pinn die Nacht direkt auf den S1–S9-Zeitstrahl.',
        badge: 'Zeitstrahl · 5 Runden',
        icon: '📍',
        stripe: 'purple',
        detail: 'Bis zu 1.000 Pkt./Runde · max. 5.000',
        loadModule: async () => {
          const [{ createTimelineGeoguessrGame }, { HIMYM_CONFIG }] = await Promise.all([
            import('./games/shared/timeline-geoguessr.js'),
            import('./games/himym/config.js'),
          ]);
          return createTimelineGeoguessrGame(HIMYM_CONFIG);
        },
      },
      {
        id: 'higher-or-lower',
        title: 'Higher or Lower',
        subtitle: 'Zwei Folgen im direkten Duell: Welche Nacht im MacLaren’s hat das höhere IMDb-Rating?',
        badge: 'IMDb-Duell · Streak',
        icon: '⭐',
        stripe: 'yellow',
        detail: 'Echte IMDb-Ratings · 3 oder 1 Leben',
        loadModule: async () => {
          const [{ createHigherOrLowerGame }, { HIMYM_CONFIG }] = await Promise.all([
            import('./games/shared/higher-or-lower.js'),
            import('./games/himym/config.js'),
          ]);
          return createHigherOrLowerGame(HIMYM_CONFIG);
        },
      },
      {
        id: 'parallel-plot',
        title: 'Parallel-Plot',
        subtitle: 'Du siehst Plot A — weißt du noch, was die anderen in derselben Folge gemacht haben?',
        badge: 'A/B-Plots · 2 Modi',
        icon: '🔀',
        stripe: 'purple',
        detail: '122 Folgen · Auswahl & 3er-Mix',
        loadModule: async () => {
          const [{ createParallelPlotGame }, { HIMYM_CONFIG }] = await Promise.all([
            import('./games/shared/parallel-plot.js'),
            import('./games/himym/config.js'),
          ]);
          return createParallelPlotGame(HIMYM_CONFIG);
        },
      },
    ],
    upcomingGames: [
      {
        title: 'Demnächst: The Playbook & HIMYM-Theorien',
        desc: 'Echte Plays & Kult-Theorien (Lorenzo Von Matterhorn, Olive Theory, Dobler-Dahmer …) erkennen, von Fakes unterscheiden und ihrer Regel zuordnen.',
        badge: 'Coming Soon · HIMYM-Exklusiv',
      },
      {
        title: 'Demnächst: Serien-Connections (4×4-Puzzle)',
        desc: '16 Begriffe, 4 versteckte Kategorien à 4 — ein echtes Denkspiel für Superfans.',
        badge: 'Nächste Ausbaustufe',
      },
    ],
  },
];

export function getShowById(showId) {
  return SHOWS.find((show) => show.id === showId) || null;
}

export function getGameById(show, gameId) {
  if (!show || !Array.isArray(show.games)) return null;
  return show.games.find((game) => game.id === gameId) || null;
}
