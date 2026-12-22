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
    years: '2013 – 2021',
    episodeCount: 153,
    posterUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/402/1007484.jpg',
    tagline: 'Das 99. Revier in Brooklyn: Fallakten, Absperrband, Halloween Heists und das trockenste Lächeln von Captain Holt.',
    badge: 'Design-Vorschau',
    ctaLabel: 'Ins 99. Revier',
    insideJokes: ['Nine-Nine!', 'Cool, cool, cool', 'Halloween Heist', 'Cheddar', 'Noice & Toit', 'Terry Loves Yogurt'],
    status: 'preview',
    games: [],
    previewGames: [
      {
        code: 'CASE #01',
        title: 'Cold Open: Who Said It?',
        desc: 'Zitate-Verhör mit Jake, Amy, Holt, Rosa, Terry, Boyle & Gina — frisch aus den Akten des 99. Reviers.',
        icon: '🗂️',
      },
      {
        code: 'CASE #02',
        title: 'Akte Echt oder Fake?',
        desc: 'Stammt dieser Falltitel wirklich aus Brooklyn Nine-Nine oder war es ein Streich von Jake Peralta?',
        icon: '🚨',
      },
      {
        code: 'CASE #03',
        title: 'Beweisfoto-Detektiv',
        desc: 'Vom verpixelten Tatort-Schnappschuss zur klaren Akte in 6 Ermittlungs-Versuchen.',
        icon: '🔍',
      },
      {
        code: 'CASE #04',
        title: 'Precinct-Zeitstrahl',
        desc: 'Ordne Einsatzfotos präzise zwischen Staffel 1 und dem großen Finale in Staffel 8 ein.',
        icon: '📍',
      },
    ],
  },
  {
    id: 'himym',
    title: 'How I Met Your Mother',
    tvmazeId: 171,
    years: '2005 – 2014',
    episodeCount: 208,
    posterUrl: 'https://static.tvmaze.com/uploads/images/medium_portrait/0/2451.jpg',
    tagline: 'Die rote Stamm-Booth im MacLaren’s Pub, ein gelber Regenschirm, ein blaues Waldhorn und legendäre Abende in Manhattan.',
    badge: 'Design-Vorschau',
    ctaLabel: 'Ab ins MacLaren’s',
    insideJokes: ['Legen—wait for it—dary!', 'MacLaren’s Booth', 'Yellow Umbrella', 'Blue French Horn', 'Slap Bet', 'Suit Up!'],
    status: 'preview',
    games: [],
    previewGames: [
      {
        code: 'RULE #01',
        title: 'Bro Code: Who Said It?',
        desc: 'Wer hat’s am Tresen gesagt — Ted, Marshall, Lily, Robin oder Barney Stinson?',
        icon: '🍺',
      },
      {
        code: 'RULE #02',
        title: 'Slap Bet: Echt oder Fake?',
        desc: 'Echte Episode aus dem MacLaren’s-Archiv oder frisch aus dem Playbook erfunden?',
        icon: '☂️',
      },
      {
        code: 'RULE #03',
        title: 'Yellow Umbrella Detektiv',
        desc: 'Ein Bild, sechs Versuche — finde die richtige Nacht zwischen 2005 und 2014.',
        icon: '🎺',
      },
      {
        code: 'RULE #04',
        title: 'MacLaren’s Zeitstrahl',
        desc: 'Pinn die Szene direkt auf die richtige Folge von Staffel 1 bis 9.',
        icon: '📍',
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
