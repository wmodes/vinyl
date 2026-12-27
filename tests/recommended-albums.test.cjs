/**
 * Tests for the "Recommended albums" row: RecommenderClient, AlbumMatcher,
 * RecommendedAlbumsKeeper, RecommendedAlbumsDealer and RecommendedAlbumsFinder, through their
 * public interfaces, with a pretend recommender and Spotify.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
globalThis.Album = require('../js/album.js');
globalThis.OtherAlbumsDealer = require('../js/other-albums-dealer.js');
globalThis.AlbumMatcher = require('../js/album-matcher.js');
globalThis.RecommendedAlbumsDealer = require('../js/recommended-albums-dealer.js');
const RecommenderClient = require('../js/recommender-client.js');
const RecommendedAlbumsKeeper = require('../js/recommended-albums-keeper.js');
const RecommendedAlbumsFinder = require('../js/recommended-albums-finder.js');
const RecordKeeper = require('../js/record-keeper.js');

const idOf = (name) => (name.replace(/[^A-Za-z0-9]/g, '') + '0'.repeat(22)).slice(0, 22);
const item = (name, artist, album_type = 'album') => ({ id: idOf(name + artist), name, artists: [{ name: artist }], album_type });
const album = (name, artist = 'X') => Album.fromSpotify(item(name, artist));
const names = (albums) => albums.map((a) => a.name);
class FakeStorage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
}

test('RecommenderClient sends the album and artist only, and gives back the picks', async () => {
  const sent = [];
  const fetchFn = async (address, options) => {
    sent.push([address, options.method, JSON.parse(options.body)]);
    return { ok: true, json: async () => ({ picks: [{ kind: 'first', album: 'P', artist: 'Q' }, { album: 3 }, { album: 'no artist' }, null] }) };
  };
  const client = new RecommenderClient({ address: 'http://r.test/picks', timeoutSeconds: 5, fetchFn });
  assert.deepEqual(await client.picksFor(album('A', 'B')), [{ album: 'P', artist: 'Q' }]);
  assert.deepEqual(sent, [['http://r.test/picks', 'POST', { album: 'A', artist: 'B' }]]);
});

test('RecommenderClient: a failure is a warning without the album, and no picks', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  for (const fetchFn of [async () => { throw new Error('offline'); }, async () => ({ ok: false, status: 503 }), async () => ({ ok: true, json: async () => ({}) })]) {
    const client = new RecommenderClient({ address: 'http://r.test', timeoutSeconds: 5, fetchFn });
    assert.deepEqual(await client.picksFor(album('Secret', 'Hidden')), []);
  }
  assert.equal(warn.mock.callCount(), 3);
  assert.ok(warn.mock.calls.every((call) => !/Secret|Hidden/.test(call.arguments[0])));
});

test('AlbumMatcher forgives the small slips the model makes', () => {
  const found = (name, artist, pick) => AlbumMatcher.find([item(name, artist)], { album: pick[0], artist: pick[1] }, 85) !== null;
  assert.ok(found('Extension of a Man', 'Donny Hathaway', ['Extensions of a Man', 'Donny Hathaway']));
  assert.ok(found('Blues Breakers With Eric Clapton', 'John Mayall & The Bluesbreakers', ['Bluesbreakers with Eric Clapton', 'John Mayall']));
  assert.ok(found('Music From Big Pink (Expanded Edition)', 'The Band', ['Music from Big Pink', 'The Band']));
  assert.ok(found('Ambient 1: Music For Airports', 'Brian Eno', ['Music for Airports', 'Brian Eno']));
  assert.ok(found('Super Ape', 'The Upsetters', ['Super Ape', 'Lee "Scratch" Perry & The Upsetters']));
  assert.ok(found('Vibrações', 'Jacob do Bandolim', ['Vibracoes', 'Jacob Do Bandolim']));
});

test('AlbumMatcher refuses another album, another artist, and nameless items', () => {
  const none = (name, artist, pick) => assert.equal(AlbumMatcher.find([item(name, artist), null, {}], { album: pick[0], artist: pick[1] }, 85), null);
  none('Rumours Live', 'Fleetwood Mac', ['Rumours', 'Fleetwood Mac']);
  none('Closing Time', 'Semisonic', ['Closing Time', 'Tom Waits']);
  none('Live', 'The Allman Brothers Band', ['Live', 'The Steve Miller Band']);
  none('???', '!!!', ['...', '...']);
});

test('AlbumMatcher takes the closest title, then a proper album, then the plain edition', () => {
  const best = (items) => AlbumMatcher.find(items, { album: 'Blues Live', artist: 'X' }, 80);
  const [near, collection, special, plain] = [item('Blues Lives', 'X'), item('Blues Live', 'X', 'compilation'), item('Blues Live (Deluxe)', 'X'), item('Blues Live', 'X')];
  assert.equal(best([near, collection, special, plain]), plain);
  assert.equal(best([near, collection, special]), special);
  assert.equal(best([near, collection]), collection);
  assert.equal(best([near]), near);
});

test('RecommendedAlbumsKeeper keeps recommendations until their days are up, between visits', () => {
  const storage = new FakeStorage();
  const clock = { ms: 0 };
  const make = () => new RecommendedAlbumsKeeper({ storage, keptDays: 7, keptCount: 2, now: () => clock.ms });
  make().add('one', [album('A')]);
  assert.deepEqual(make().get('one'), [album('A')]);
  assert.equal(make().get('two'), null);
  clock.ms = 7 * 24 * 3600 * 1000;
  assert.equal(make().get('one'), null);
  const keeper = make();
  ['a', 'b', 'c'].forEach((id) => keeper.add(id, [album(id)]));
  assert.deepEqual(['a', 'b', 'c'].map((id) => keeper.get(id) !== null), [false, true, true]);
});

test('RecommendedAlbumsKeeper starts over from an unreadable store', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const storage = new FakeStorage();
  storage.setItem(RecommendedAlbumsKeeper.KEY, '{broken');
  assert.equal(new RecommendedAlbumsKeeper({ storage, keptDays: 7, keptCount: 2 }).get('one'), null);
  assert.equal(warn.mock.callCount(), 1);
});

test('RecommendedAlbumsDealer deals from each pile in turn, without repeats or albums heard', () => {
  const piles = [[album('A1'), album('Same'), album('A3')], [album('Heard (Remastered)'), album('Same'), album('B3')]];
  const heard = [album('Heard')];
  assert.deepEqual(names(RecommendedAlbumsDealer.deal({ piles, heard, count: 10 })), ['A1', 'Same', 'A3', 'B3']);
  assert.deepEqual(names(RecommendedAlbumsDealer.deal({ piles, heard, count: 3 })), ['A1', 'Same', 'A3']);
  const porgy = [album('Porgy and Bess', 'Ella Fitzgerald')];
  assert.equal(RecommendedAlbumsDealer.deal({ piles: [[album('Porgy and Bess', 'Miles Davis')]], heard: porgy, count: 5 }).length, 1);
  assert.deepEqual(RecommendedAlbumsDealer.deal({ piles: [], heard, count: 3 }), []);
});

/** A finder over a pretend recommender (three picks for each album played) and Spotify. */
function makeFinder({ missing = [], looseOnly = [], fromCount = 10 } = {}) {
  const asked = [];
  const searched = [];
  const recommender = { picksFor: async (played) => { asked.push(played.name); return [1, 2, 3].map((n) => ({ album: `${played.name} pick ${n}`, artist: 'Someone' })); } };
  const api = {
    searchAlbums: async (query) => {
      searched.push(query);
      const name = query.match(/[A-Z] pick \d/)[0];
      return missing.includes(name) || (looseOnly.includes(name) && query.startsWith('album:')) ? [] : [item(name, 'Someone')];
    },
  };
  const storage = new FakeStorage();
  const records = new RecordKeeper({ storage, recentCount: 2, throwbackCount: 5 });
  const make = () => new RecommendedAlbumsFinder({
    recommender, api, records, fromCount, count: 10, resultsLookedAt: 10, titleMatchPercent: 85,
    keeper: new RecommendedAlbumsKeeper({ storage, keptDays: 7, keptCount: 10 }),
  });
  return { make, finder: make(), records, asked, searched };
}

test('RecommendedAlbumsFinder: nothing played, nothing asked; one album played gives its three', async () => {
  const { finder, records, asked } = makeFinder();
  assert.deepEqual(await finder.find(), []);
  assert.deepEqual(asked, []);
  records.add(album('A'));
  assert.deepEqual(names(await finder.find()), ['A pick 1', 'A pick 2', 'A pick 3']);
});

test('RecommendedAlbumsFinder asks about each album once, over visits, the newest first between equals', async () => {
  const { make, finder, records, asked } = makeFinder({ fromCount: 3 });
  ['A', 'B', 'C', 'D'].forEach((name) => records.add(album(name)));
  const [row] = await Promise.all([finder.find(), finder.find()]);
  assert.deepEqual(names(row).slice(0, 4), ['D pick 1', 'C pick 1', 'B pick 1', 'D pick 2']);
  await make().find();
  assert.deepEqual(asked, ['D', 'C', 'B']);
});

test('RecommendedAlbumsFinder goes by the last played, then the most played before the most recent', async () => {
  const { finder, records, asked } = makeFinder({ fromCount: 3 });
  ['A', 'A', 'A', 'B', 'B', 'C', 'D'].forEach((name) => records.add(album(name)));
  assert.deepEqual(names(await finder.find()).slice(0, 3), ['D pick 1', 'A pick 1', 'B pick 1']);
  assert.deepEqual(asked, ['D', 'A', 'B']);
  records.add(album('A'));   // the last played and the most played at once: still counted once
  assert.deepEqual(names(await finder.find()).slice(0, 3), ['A pick 1', 'B pick 1', 'D pick 1']);
});

test('RecommendedAlbumsFinder leaves out albums not on Spotify, after a loose search too', async () => {
  const { finder, records, searched } = makeFinder({ missing: ['A pick 1'], looseOnly: ['A pick 2'] });
  records.add(album('A'));
  assert.deepEqual(names(await finder.find()), ['A pick 2', 'A pick 3']);
  assert.ok(searched.includes('album:"A pick 1" artist:"Someone"') && searched.includes('A pick 1 Someone'));
});

test('RecommendedAlbumsFinder asks again another time when nothing was found', async () => {
  const { finder, records, asked } = makeFinder({ missing: ['A pick 1', 'A pick 2', 'A pick 3'] });
  records.add(album('A'));
  assert.deepEqual(await finder.find(), []);
  await finder.find();
  assert.deepEqual(asked, ['A', 'A']);
});

test('RecommenderClient waits as long as it is told, then does without', async (t) => {
  const waits = t.mock.method(AbortSignal, 'timeout', () => 'the signal');
  let signal;
  const fetchFn = async (address, options) => { signal = options.signal; return { ok: true, json: async () => ({ picks: [] }) }; };
  await new RecommenderClient({ address: 'http://r.test', timeoutSeconds: 5, fetchFn }).picksFor(album('A', 'B'));
  assert.deepEqual(waits.mock.calls[0].arguments, [5000]);
  assert.equal(signal, 'the signal');
});

test('AlbumMatcher compares artists past accents and apostrophes, and never two nameless ones', () => {
  assert.ok(AlbumMatcher.shareName('Björk', 'Bjork'));
  assert.ok(AlbumMatcher.shareName('D’Angelo', 'DAngelo'));
  assert.equal(AlbumMatcher.shareName('!!!', '???'), false);
});

test('AlbumMatcher counts a changed letter once, takes a title just alike enough, and keeps Spotify\'s order', () => {
  assert.equal(AlbumMatcher.titlesAlikePercent('abcdefghij', 'abcdefghix'), 90);
  const twins = [item('abcdefghij', 'X'), item('abcdefghij', 'X')];
  assert.equal(AlbumMatcher.find(twins, { album: 'abcdefghix', artist: 'X' }, 90), twins[0]);
});

test('RecommendedAlbumsKeeper: a first visit has no warning, and new recommendations replace the old', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const keeper = new RecommendedAlbumsKeeper({ storage: new FakeStorage(), keptDays: 7, keptCount: 2 });
  assert.equal(warn.mock.callCount(), 0);
  keeper.add('one', [album('A')]);
  keeper.add('two', [album('B')]);
  keeper.add('two', [album('C')]);
  assert.deepEqual([names(keeper.get('one')), names(keeper.get('two'))], [['A'], ['C']]);
});

test('RecommendedAlbumsDealer takes an artist in other capitals as the same one', () => {
  const piles = [[album('Low', 'DAVID BOWIE')]];
  assert.deepEqual(RecommendedAlbumsDealer.deal({ piles, heard: [album('Low', 'David Bowie')], count: 3 }), []);
});

test('RecommendedAlbumsFinder does not ask about an album whose artist is not known', async () => {
  const { finder, records, asked } = makeFinder();
  records.add(album('A', ''));
  assert.deepEqual(await finder.find(), []);
  assert.deepEqual(asked, []);
});
