/**
 * Tests for HomePanel, through its public interface, with plain stand-ins for the page's
 * elements and storage.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const Album = require('../js/album.js');
const HomePanel = require('../js/home-panel.js');

const GREETINGS = [
  { beforeHour: 12, text: 'Good morning' },
  { beforeHour: 18, text: 'Good afternoon' },
  { beforeHour: 24, text: 'Good evening' },
];
const LABELS = { onTheTurntable: 'On the turntable', lastOnTheTurntable: 'Last on the turntable', listenOnSpotify: 'Listen on Spotify', playOnSpotify: 'Play on' };
const SPOTIFY_ALBUM_ADDRESS = 'https://open.spotify.com/album/';
const RAIN_DOGS = new Album({ id: '51CvLH7MxsLuFgTwVvzApx', name: 'Rain Dogs', artist: 'Tom Waits', imageUrl: 'cover', year: '1985' });

/** A Storage-like map; can be made to fail. */
class FakeStorage {
  constructor(entries = {}) { this.map = new Map(Object.entries(entries)); this.fail = false; }
  getItem(key) { if (this.fail) { throw new Error('blocked'); } return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { if (this.fail) { throw new Error('blocked'); } this.map.set(key, String(value)); }
}

/** A stand-in element: style, text, attributes, classes, and click listeners. */
function element() {
  const classes = new Set();
  const listeners = [];
  const properties = {};
  const attributes = {};
  return {
    setAttribute: (name, value) => { attributes[name] = String(value); },
    getAttribute: (name) => (name in attributes ? attributes[name] : null),
    style: { display: '', setProperty: (name, value) => { properties[name] = value; }, getPropertyValue: (name) => properties[name] || '' },
    dataset: {},
    textContent: '',
    scrollHeight: 64,
    getBoundingClientRect: () => ({}),
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), contains: (name) => classes.has(name) },
    addEventListener: (type, fn) => listeners.push(fn),
    // A click hands each listener an event; returns it, to see whether a listener stopped it.
    click: () => {
      const event = { stopped: false, stopPropagation() { this.stopped = true; } };
      listeners.forEach((fn) => fn(event));
      return event;
    },
  };
}

/** A stand-in AlbumGrid that remembers what it was shown. */
function grid() {
  return { shown: null, show(albums) { this.shown = albums; } };
}

/** A home panel on stand-in elements. */
function makePanel({ storage = new FakeStorage(), hour = 9, spotifyAlbumAddress = SPOTIFY_ALBUM_ADDRESS } = {}) {
  const picked = [];
  const timers = [];
  const page = {
    greeting: element(),
    greetingBox: element(),
    card: { section: element(), label: element(), card: element(), cover: element(), name: element(), artist: element(), year: element(), spotify: element(), spotifyWords: element() },
    recents: element(),
    recentsGrid: grid(),
    jumpBackIn: element(),
    jumpBackInGrid: grid(),
    otherAlbums: element(),
    otherAlbumsGrid: grid(),
    welcome: element(),
    closer: element(),
  };
  const panel = new HomePanel({
    greeting: page.greeting,
    greetingBox: page.greetingBox,
    turntableCard: page.card,
    recents: page.recents,
    recentsGrid: page.recentsGrid,
    jumpBackIn: page.jumpBackIn,
    jumpBackInGrid: page.jumpBackInGrid,
    otherAlbums: page.otherAlbums,
    otherAlbumsGrid: page.otherAlbumsGrid,
    welcome: page.welcome,
    welcomeCloser: page.closer,
    storage,
    greetings: GREETINGS,
    labels: LABELS,
    onPick: (album) => picked.push(album),
    coverColors: { colorOf: (image) => `color of ${image.src}` },
    titleSizeStepsChars: [5, 10],
    spotifyAlbumAddress,
    now: () => new Date(2026, 0, 1, hour),
    setTimer: (fn, ms) => timers.push({ fn, ms }),
  });
  return { panel, page, storage, picked, timers };
}

const visible = (el) => el.style.display !== 'none';
const EMPTY = { album: null, onTurntable: false, recents: [], jumpBackIn: [], hasHistory: false };

test('the greeting fits the hour', () => {
  const { panel, page } = makePanel({ hour: 15 });
  panel.show(EMPTY);
  assert.equal(page.greeting.textContent, 'Good afternoon');
});

test('a new listener sees the welcome, and no card or rows', () => {
  const { panel, page } = makePanel();
  panel.show(EMPTY);
  panel.showOtherAlbums([]);
  assert.equal(visible(page.welcome), true);
  assert.equal(visible(page.card.section), false);
  assert.equal(visible(page.recents), false);
  assert.equal(visible(page.jumpBackIn), false);
  assert.equal(visible(page.otherAlbums), false);
});

test('the recents show in their row, which hides when there are none', () => {
  const { panel, page } = makePanel();
  panel.show({ ...EMPTY, album: RAIN_DOGS, recents: [RAIN_DOGS], hasHistory: true });
  assert.deepEqual(page.recentsGrid.shown, [RAIN_DOGS]);
  assert.equal(visible(page.recents), true);
  panel.show(EMPTY);
  assert.deepEqual(page.recentsGrid.shown, []);
  assert.equal(visible(page.recents), false);
});

test('the album on the turntable shows on the card, which does not play it again', () => {
  const { panel, page, picked } = makePanel();
  panel.show({ album: RAIN_DOGS, onTurntable: true, recents: [], jumpBackIn: [], hasHistory: true });
  assert.equal(visible(page.card.section), true);
  assert.equal(page.card.label.textContent, 'On the turntable');
  assert.equal(page.card.name.textContent, 'Rain Dogs');
  assert.equal(page.card.year.textContent, '1985');
  assert.equal(page.card.artist.textContent, 'Tom Waits');
  assert.equal(page.card.cover.src, 'cover');
  assert.equal(page.card.card.classList.contains('playable'), false);
  page.card.card.click();
  assert.deepEqual(picked, []);
  assert.equal(visible(page.welcome), false);
});

test('the card\'s Spotify logo links to the album on Spotify, with its tooltip and words', () => {
  const { panel, page } = makePanel();
  panel.show({ album: RAIN_DOGS, onTurntable: true, recents: [], jumpBackIn: [], hasHistory: true });
  assert.equal(page.card.spotify.href, 'https://open.spotify.com/album/51CvLH7MxsLuFgTwVvzApx');
  assert.equal(page.card.spotify.title, 'Listen on Spotify');
  assert.equal(page.card.spotify.getAttribute('aria-label'), 'Listen on Spotify');
  assert.equal(page.card.spotifyWords.textContent, 'Play on');
});

test('the Spotify logo leads to the album address it is handed', () => {
  const { panel, page } = makePanel({ spotifyAlbumAddress: 'https://example.test/album/' });
  panel.show({ album: RAIN_DOGS, onTurntable: true, recents: [], jumpBackIn: [], hasHistory: true });
  assert.equal(page.card.spotify.href, 'https://example.test/album/51CvLH7MxsLuFgTwVvzApx');
});

test('a click on the Spotify logo stops there, so it does not put the record on', () => {
  const { panel, page, picked } = makePanel();
  panel.show({ album: RAIN_DOGS, onTurntable: false, recents: [], jumpBackIn: [], hasHistory: true });
  assert.equal(page.card.spotify.click().stopped, true);
  assert.deepEqual(picked, []);
});

test('a bad Spotify album address falls back to Spotify\'s, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { panel, page } = makePanel({ spotifyAlbumAddress: 42 });
  panel.show({ album: RAIN_DOGS, onTurntable: true, recents: [], jumpBackIn: [], hasHistory: true });
  assert.equal(page.card.spotify.href, 'https://open.spotify.com/album/51CvLH7MxsLuFgTwVvzApx');
  assert.equal(warn.mock.callCount(), 1);
});

test('before anything plays, the card offers the last album played', () => {
  const { panel, page, picked } = makePanel();
  panel.show({ album: RAIN_DOGS, onTurntable: false, recents: [], jumpBackIn: [], hasHistory: true });
  assert.equal(page.card.label.textContent, 'Last on the turntable');
  assert.equal(page.card.card.classList.contains('playable'), true);
  page.card.card.click();
  assert.deepEqual(picked, [RAIN_DOGS]);
});

test('the rows show when they have albums', () => {
  const { panel, page } = makePanel();
  panel.show({ album: RAIN_DOGS, onTurntable: false, recents: [], jumpBackIn: ['a', 'b'], hasHistory: true });
  panel.showOtherAlbums(['c']);
  assert.deepEqual(page.jumpBackInGrid.shown, ['a', 'b']);
  assert.deepEqual(page.otherAlbumsGrid.shown, ['c']);
  assert.equal(visible(page.jumpBackIn), true);
  assert.equal(visible(page.otherAlbums), true);
  panel.showOtherAlbums([]);
  assert.equal(visible(page.otherAlbums), false);
});

test('closing the welcome hides it and keeps it closed on later visits', () => {
  const { panel, page, storage } = makePanel();
  panel.show(EMPTY);
  page.closer.click();
  assert.equal(visible(page.welcome), false);
  panel.show(EMPTY);
  assert.equal(visible(page.welcome), false);
  const later = makePanel({ storage });
  later.panel.show(EMPTY);
  assert.equal(visible(later.page.welcome), false);
});

test('storage that fails: the welcome shows and closes for this visit, with warnings', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const storage = new FakeStorage();
  storage.fail = true;
  const { panel, page } = makePanel({ storage });
  panel.show(EMPTY);
  assert.equal(visible(page.welcome), true);
  page.closer.click();
  assert.equal(visible(page.welcome), false);
  assert.equal(warn.mock.callCount(), 2);
});

test('greetingFor picks the first greeting whose hour has not come', () => {
  assert.equal(HomePanel.greetingFor(0, GREETINGS), 'Good morning');
  assert.equal(HomePanel.greetingFor(11, GREETINGS), 'Good morning');
  assert.equal(HomePanel.greetingFor(12, GREETINGS), 'Good afternoon');
  assert.equal(HomePanel.greetingFor(23, GREETINGS), 'Good evening');
});

test('greetingFor uses the last greeting past them all, and nothing without any', () => {
  assert.equal(HomePanel.greetingFor(20, GREETINGS.slice(0, 2)), 'Good afternoon');
  assert.equal(HomePanel.greetingFor(9, []), '');
  assert.equal(HomePanel.greetingFor(9, null), '');
});

test('the greeting fades after its delay, from its own height', () => {
  const { panel, page, timers } = makePanel();
  panel.fadeGreetingAfter(300000);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 300000);
  assert.equal(page.greetingBox.classList.contains('greeting-gone'), false);
  timers[0].fn();
  assert.equal(page.greetingBox.classList.contains('greeting-gone'), true);
  assert.equal(page.greetingBox.style.height, '64px');
});

test('a bad fade delay falls back to 5 minutes, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { panel, timers } = makePanel();
  panel.fadeGreetingAfter('soon');
  assert.equal(timers[0].ms, 300000);
  assert.equal(warn.mock.callCount(), 1);
});

test('the card\'s title steps down a size for each step its length is past', () => {
  const { panel, page } = makePanel();
  panel.show({ album: RAIN_DOGS, onTurntable: true, recents: [], jumpBackIn: [], hasHistory: true });   // 9 characters
  assert.equal(page.card.name.dataset.titleSize, '1');
  assert.equal(HomePanel.titleSize('Blue', [5, 10]), 0);
  assert.equal(HomePanel.titleSize('Bluer', [5, 10]), 0);
  assert.equal(HomePanel.titleSize('Bluest', [5, 10]), 1);
  assert.equal(HomePanel.titleSize('Back In Black', [5, 10]), 2);
});

test('the card takes its cover\'s color once the cover loads, asking for the pixels anonymously', () => {
  const { panel, page } = makePanel();
  panel.show({ album: RAIN_DOGS, onTurntable: true, recents: [], jumpBackIn: [], hasHistory: true });
  assert.equal(page.card.cover.crossOrigin, 'anonymous');
  assert.equal(page.card.card.style.getPropertyValue('--card-color'), '');
  page.card.cover.onload();
  assert.equal(page.card.card.style.getPropertyValue('--card-color'), 'color of cover');
});

test('bad title steps fall back to the default, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { page } = makePanel();
  const panel = new HomePanel({
    greeting: page.greeting, greetingBox: page.greetingBox, turntableCard: page.card,
    recents: page.recents, recentsGrid: page.recentsGrid, jumpBackIn: page.jumpBackIn, jumpBackInGrid: page.jumpBackInGrid, otherAlbums: page.otherAlbums,
    otherAlbumsGrid: page.otherAlbumsGrid, welcome: page.welcome, welcomeCloser: page.closer,
    storage: new FakeStorage(), greetings: GREETINGS, labels: LABELS, onPick: () => {},
    coverColors: { colorOf: () => '' }, titleSizeStepsChars: [10, 5], spotifyAlbumAddress: SPOTIFY_ALBUM_ADDRESS,
  });
  panel.show({ album: RAIN_DOGS, onTurntable: true, recents: [], jumpBackIn: [], hasHistory: true });
  assert.equal(page.card.name.dataset.titleSize, '0');   // 9 characters, under the default 12
  assert.equal(warn.mock.callCount(), 1);
});
