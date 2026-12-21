/**
 * Central Show & Game Registry (Single Source of Truth).
 * Add a new show by registering it here, adding its theme override in css/tokens.css,
 * and creating data/<showId>/ + js/games/<showId>/.
 */

export const SHOWS = [
  {
    id: 'friends',
    title: 'Friends',
    tvmazeId: 431,
    years: '1994 – 2004',
    tagline: 'Central Perk, sechs Freunde und 236 legendäre Episoden aus dem 90er-Jahre-New-York.',
    badge: 'Spielbar · MVP',
    status: 'active',
    games: [
      {
        id: 'who-said-it',
        title: 'Who Said It?',
        subtitle: 'Ordne ikonische Zitate blitzschnell Rachel, Monica, Phoebe, Joey, Chandler oder Ross zu.',
        badge: 'Zitate · Combo-Rush',
        icon: '☕',
        stripe: 'purple',
        detail: '72 kuratierte Zitate · 3 Leben',
        loadModule: () => import('./games/friends/who-said-it.js'),
      },
      {
        id: 'real-or-fake',
        title: 'Echt oder erfunden?',
        subtitle: '„The One Where…“ — erkennst du, welche Folgen es wirklich gab und welche frei erfunden sind?',
        badge: 'TV-Guide · Polaroids',
        icon: '📺',
        stripe: 'yellow',
        detail: 'Endless & 10er-Runde · Live-Episoden',
        loadModule: () => import('./games/friends/real-or-fake.js'),
      },
    ],
  },
  {
    id: 'the-office',
    title: 'The Office',
    years: '2005 – 2013',
    tagline: 'Papierkram, Dundies und trockener Humor aus Scranton — bald als nächstes Serien-Deck.',
    status: 'coming-soon',
  },
  {
    id: 'himym',
    title: 'How I Met Your Mother',
    years: '2005 – 2014',
    tagline: 'Legendäre Geschichten aus dem MacLaren’s Pub — irgendwann nach dem nächsten Kaffee.',
    status: 'coming-soon',
  },
  {
    id: 'more',
    title: 'Weitere Serien',
    years: 'Wunschliste offen',
    tagline: 'Die Struktur ist multi-show-fähig gebaut. Weitere Minispiele & vielleicht Multiplayer folgen später.',
    status: 'coming-soon',
  },
];

export function getShowById(showId) {
  return SHOWS.find((show) => show.id === showId) || null;
}

export function getGameById(show, gameId) {
  if (!show || !Array.isArray(show.games)) return null;
  return show.games.find((game) => game.id === gameId) || null;
}
