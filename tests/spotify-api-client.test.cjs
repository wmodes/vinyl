/**
 * Tests for SpotifyApiClient, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.ValueCheck = require('../js/value-check.js');
const SpotifyApiClient = require('../js/spotify-api-client.js');
const PlaybackSettings = require('../js/playback-settings.js');

const ALBUM = '51CvLH7MxsLuFgTwVvzApx';
const API = SpotifyApiClient.API_URL;

/** A fake fetch that records calls and answers with the queued replies in order. */
function fakeFetch(...replies) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined, init });
    const next = replies.shift();
    if (next instanceof Error) throw next;
    const text = next.text !== undefined ? next.text : (next.json !== undefined ? JSON.stringify(next.json) : '');
    return { ok: next.status >= 200 && next.status < 300, status: next.status, text: async () => text };
  };
  fn.calls = calls;
  return fn;
}

/** A client with fakes. */
function makeClient({ fetchFn = fakeFetch(), token = 'tok', strict = false } = {}) {
  const signedOut = { count: 0 };
  const api = new SpotifyApiClient({
    getAccessToken: async () => token,
    onSignedOut: () => { signedOut.count += 1; },
    fetchFn,
    strict,
  });
  return { api, fetchFn, signedOut };
}

test('requests carry the bearer token and a JSON body', async () => {
  const fetchFn = fakeFetch({ status: 204 });
  const { api } = makeClient({ fetchFn });
  await api.transferPlayback('dev1');
  assert.equal(fetchFn.calls[0].url, `${API}/me/player`);
  assert.equal(fetchFn.calls[0].method, 'PUT');
  assert.equal(fetchFn.calls[0].init.headers.Authorization, 'Bearer tok');
  assert.deepEqual(fetchFn.calls[0].body, { device_ids: ['dev1'], play: false });
});

test('getAlbumTracks follows pages and keeps album order', async () => {
  const fetchFn = fakeFetch(
    { status: 200, json: { items: [{ uri: 't1', name: 'One', artists: [{ name: 'A' }, { name: 'B' }], duration_ms: 61500 }, { uri: 't2', name: 'Two', duration_ms: -3 }], next: `${API}/albums/${ALBUM}/tracks?offset=2&limit=2` } },
    { status: 200, json: { items: [{ uri: 't3', name: 'Three', artists: [{ name: 'C' }] }], next: null } },
  );
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.getAlbumTracks(ALBUM), [
    { uri: 't1', name: 'One', artist: 'A, B', seconds: 61.5 }, { uri: 't2', name: 'Two', artist: '', seconds: 0 },
    { uri: 't3', name: 'Three', artist: 'C', seconds: 0 },
  ]);
  assert.equal(fetchFn.calls[0].url, `${API}/albums/${ALBUM}/tracks?limit=50&market=from_token`);
  assert.equal(fetchFn.calls[1].url, `${API}/albums/${ALBUM}/tracks?offset=2&limit=2`);
});

test('getAlbumTracks gives an empty list when a page fails', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch(
    { status: 200, json: { items: [{ uri: 't1' }], next: `${API}/albums/${ALBUM}/tracks?offset=1` } },
    { status: 500 },
  );
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.getAlbumTracks(ALBUM), []);
});

test('getAlbumTracks refuses a bad album ID without a request', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch();
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.getAlbumTracks('../me'), []);
  assert.equal(fetchFn.calls.length, 0);
  assert.equal(warn.mock.callCount(), 1);
});

test('getPlaybackState gives the state, or null when nothing plays (204)', async () => {
  const { api } = makeClient({ fetchFn: fakeFetch({ status: 200, json: { shuffle_state: true } }, { status: 204 }) });
  assert.deepEqual(await api.getPlaybackState(), { shuffle_state: true });
  assert.equal(await api.getPlaybackState(), null);
});

test('applySettings sends shuffle then repeat to the device', async () => {
  const fetchFn = fakeFetch({ status: 200, text: 'abc' }, { status: 200, text: 'def' });
  const { api } = makeClient({ fetchFn });
  const ok = await api.applySettings(new PlaybackSettings({ shuffle: true, repeat: 'context' }), 'dev 1');
  assert.equal(ok, true);
  assert.equal(fetchFn.calls[0].url, `${API}/me/player/shuffle?state=true&device_id=dev%201`);
  assert.equal(fetchFn.calls[1].url, `${API}/me/player/repeat?state=context&device_id=dev%201`);
});

test('applySettings reports false when either request fails', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { api } = makeClient({ fetchFn: fakeFetch({ status: 200 }, { status: 404 }) });
  assert.equal(await api.applySettings(PlaybackSettings.ALBUM_ORDER, 'dev1'), false);
});

test('playAlbum starts the album context at its first track on the device', async () => {
  const fetchFn = fakeFetch({ status: 204 });
  const { api } = makeClient({ fetchFn });
  assert.equal(await api.playAlbum(ALBUM, 'dev1'), true);
  assert.equal(fetchFn.calls[0].url, `${API}/me/player/play?device_id=dev1`);
  assert.deepEqual(fetchFn.calls[0].body, {
    context_uri: `spotify:album:${ALBUM}`, offset: { position: 0 }, position_ms: 0,
  });
});

test('playAlbum refuses a bad album ID without a request', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch();
  const { api } = makeClient({ fetchFn });
  assert.equal(await api.playAlbum('not-an-album', 'dev1'), false);
  assert.equal(fetchFn.calls.length, 0);
});

test('commands refuse a missing device ID without a request', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch();
  const { api } = makeClient({ fetchFn });
  assert.equal(await api.playAlbum(ALBUM, ''), false);
  assert.equal(await api.transferPlayback(null), false);
  assert.equal(await api.applySettings(PlaybackSettings.ALBUM_ORDER, undefined), false);
  assert.equal(fetchFn.calls.length, 0);
});

test('a reply that is not JSON counts as success with no data', async () => {
  const { api } = makeClient({ fetchFn: fakeFetch({ status: 200, text: 'E_w_737pg_2H5SRucBwXtn3rP2w' }) });
  const reply = await api.request('PUT', '/me/player/shuffle?state=false');
  assert.deepEqual(reply, { ok: true, status: 200, data: null });
});

test('a failed request warns with status and endpoint, without the query', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { api } = makeClient({ fetchFn: fakeFetch({ status: 403 }) });
  const reply = await api.request('PUT', '/me/player/play?device_id=secret');
  assert.deepEqual(reply, { ok: false, status: 403, data: null });
  assert.equal(warn.mock.calls[0].arguments[0], 'Spotify PUT /me/player/play failed: 403');
});

test('a request that cannot be sent reports status 0, and warns with the browser\'s reason', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { api } = makeClient({ fetchFn: fakeFetch(new TypeError('Failed to fetch')) });
  assert.deepEqual(await api.request('GET', '/me/player?market=US'), { ok: false, status: 0, data: null });
  assert.equal(warn.mock.calls[0].arguments[0], 'Spotify GET /me/player could not be sent: Failed to fetch');
});

test('a request that cannot be sent for no stated reason says so', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { api } = makeClient({ fetchFn: fakeFetch(new Error('')) });
  await api.request('GET', '/me/player');
  assert.equal(warn.mock.calls[0].arguments[0], 'Spotify GET /me/player could not be sent: unknown reason');
});

test('without a token: no request, onSignedOut is called', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch();
  const { api, signedOut } = makeClient({ fetchFn, token: null });
  const reply = await api.request('GET', '/me/player');
  assert.equal(reply.ok, false);
  assert.equal(signedOut.count, 1);
  assert.equal(fetchFn.calls.length, 0);
});

test('strict raises on a failed request and on a bad album ID', async () => {
  const { api } = makeClient({ fetchFn: fakeFetch({ status: 500 }), strict: true });
  await assert.rejects(api.request('GET', '/me/player'), /failed: 500/);
  await assert.rejects(api.getAlbumTracks('bad'), TypeError);
});

test('a bad getAccessToken falls back to signed out, with a warning', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const api = new SpotifyApiClient({ getAccessToken: 'nope', fetchFn: fakeFetch() });
  assert.equal((await api.request('GET', '/me/player')).ok, false);
  assert.ok(warn.mock.callCount() >= 1);
});

test('searchAlbums asks for albums with the query and limit, and returns the items', async () => {
  const fetchFn = fakeFetch({ status: 200, json: { albums: { items: [{ id: 'a' }, { id: 'b' }] } } });
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.searchAlbums('  tom waits ', 7, 30), [{ id: 'a' }, { id: 'b' }]);
  const url = new URL(fetchFn.calls[0].url);
  assert.equal(url.pathname, '/v1/search');
  assert.equal(url.searchParams.get('q'), 'tom waits');
  assert.equal(url.searchParams.get('type'), 'album');
  assert.equal(url.searchParams.get('limit'), '7');
});

test('searchAlbums: a blank query sends nothing; a failure or odd reply gives no albums', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch({ status: 500 }, { status: 200, json: { tracks: {} } });
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.searchAlbums('   ', 5, 30), []);
  assert.deepEqual(await api.searchAlbums(42, 5, 30), []);
  assert.equal(fetchFn.calls.length, 0);
  assert.deepEqual(await api.searchAlbums('x', 5, 30), []);
  assert.deepEqual(await api.searchAlbums('x', 5, 30), []);
});

test('searchAlbums: a limit out of range falls back to 10, with a warning', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const full = { status: 200, json: { albums: { items: Array.from({ length: 10 }, (_, n) => ({ id: n })) } } };
  const fetchFn = fakeFetch(full, full);
  await makeClient({ fetchFn }).api.searchAlbums('x', 51, 30);
  assert.equal(fetchFn.calls.length, 1);   // 10, so one page
  assert.equal(new URL(fetchFn.calls[0].url).searchParams.get('limit'), '10');
  assert.equal(warn.mock.callCount(), 1);
});

test('searchAlbums asks for more than 10 in pages of 10, the last page only what is left', async () => {
  const ids = (from, count) => Array.from({ length: count }, (_, n) => ({ id: from + n }));
  const fetchFn = fakeFetch(
    { status: 200, json: { albums: { items: ids(0, 10) } } },
    { status: 200, json: { albums: { items: ids(10, 2) } } },
  );
  const { api } = makeClient({ fetchFn });
  assert.deepEqual((await api.searchAlbums('waits', 12, 30)).map((a) => a.id), ids(0, 12).map((a) => a.id));
  const asked = fetchFn.calls.map((call) => new URL(call.url).searchParams);
  assert.deepEqual(asked.map((p) => [p.get('limit'), p.get('offset')]), [['10', '0'], ['2', '10']]);
});

test('searchAlbums stops when Spotify has no more, and keeps what it read before a failure', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const short = fakeFetch({ status: 200, json: { albums: { items: [{ id: 'a' }] } } });
  assert.deepEqual(await makeClient({ fetchFn: short }).api.searchAlbums('x', 12, 30), [{ id: 'a' }]);
  assert.equal(short.calls.length, 1);
  const items = Array.from({ length: 10 }, (_, n) => ({ id: n }));
  const failing = fakeFetch({ status: 200, json: { albums: { items } } }, { status: 500 });
  assert.equal((await makeClient({ fetchFn: failing }).api.searchAlbums('x', 12, 30)).length, 10);
});

test('searchAlbums leaves out singles and reads on to make up for them, up to its maximum', async () => {
  const albums = (from, count, type = 'album') => Array.from({ length: count }, (_, n) => ({ id: from + n, album_type: type }));
  const fetchFn = fakeFetch(
    { status: 200, json: { albums: { items: [...albums(0, 6), ...albums(6, 4, 'single')] } } },
    { status: 200, json: { albums: { items: [...albums(10, 2, 'single'), ...albums(12, 2)] } } },
  );
  const { api } = makeClient({ fetchFn });
  assert.deepEqual((await api.searchAlbums('x', 12, 14)).map((a) => a.id), [0, 1, 2, 3, 4, 5, 12, 13]);
  const asked = fetchFn.calls.map((call) => new URL(call.url).searchParams);
  assert.deepEqual(asked.map((p) => [p.get('limit'), p.get('offset')]), [['10', '0'], ['4', '10']]);
});

test('searchAlbums: a maximum out of range falls back to 30, with a warning', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const singles = { status: 200, json: { albums: { items: Array.from({ length: 5 }, (_, n) => ({ id: n, album_type: 'single' })) } } };
  const fetchFn = fakeFetch(singles, singles, singles, singles, singles, singles, singles);
  assert.deepEqual(await makeClient({ fetchFn }).api.searchAlbums('x', 5, 0), []);
  assert.equal(fetchFn.calls.length, 6);   // five results a page (the limit), 30 in all
  assert.equal(warn.mock.callCount(), 1);
});

test('getAlbum asks for one album and gives Spotify\'s description', async () => {
  const fetchFn = fakeFetch({ status: 200, json: { id: ALBUM, artists: [{ id: 'x' }] } });
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.getAlbum(ALBUM), { id: ALBUM, artists: [{ id: 'x' }] });
  assert.equal(fetchFn.calls[0].url, `${API}/albums/${ALBUM}`);
});

test('getAlbum: a bad ID sends nothing; a failure gives null', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch({ status: 404 });
  const { api } = makeClient({ fetchFn });
  assert.equal(await api.getAlbum('bad'), null);
  assert.equal(fetchFn.calls.length, 0);
  assert.equal(await api.getAlbum(ALBUM), null);
});

const OTHER = 'x'.repeat(22);
/** A search result: an album with its first artist and type. */
const result = (id, artistId = ALBUM, type = 'album') => ({ id, album_type: type, artists: [{ id: artistId }] });

test('searchArtistAlbums searches by artist, 10 at a time, keeping only their own albums', async () => {
  const items = [result('a'), result('s', ALBUM, 'single'), result('o', OTHER), result('b')];
  const fetchFn = fakeFetch({ status: 200, json: { albums: { items } } });
  const { api } = makeClient({ fetchFn });
  assert.deepEqual((await api.searchArtistAlbums(ALBUM, 'Tom "The" Waits', 30)).map((a) => a.id), ['a', 'b']);
  const url = new URL(fetchFn.calls[0].url);
  assert.equal(url.pathname, '/v1/search');
  assert.equal(url.searchParams.get('q'), 'artist:"Tom The Waits"');
  assert.equal(url.searchParams.get('type'), 'album');
  assert.equal(url.searchParams.get('limit'), '10');
});

test('searchArtistAlbums follows pages until it has looked at the most asked for', async () => {
  const page = (from, next) => ({ status: 200, json: { albums: { items: [result(from), result(from + 1, OTHER)], next } } });
  const fetchFn = fakeFetch(page(1, `${API}/search?offset=2`), page(3, `${API}/search?offset=4`), page(5, null));
  const { api } = makeClient({ fetchFn });
  assert.deepEqual((await api.searchArtistAlbums(ALBUM, 'Waits', 3)).map((a) => a.id), [1, 3]);
  assert.equal(fetchFn.calls.length, 2);
  assert.equal(fetchFn.calls[1].url, `${API}/search?offset=2`);
});

test('searchArtistAlbums keeps the albums read before a failed page; a bad count falls back', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch({ status: 200, json: { albums: { items: [result('a')], next: `${API}/next` } } }, { status: 500 });
  const { api } = makeClient({ fetchFn });
  assert.deepEqual((await api.searchArtistAlbums(ALBUM, 'Waits', 0)).map((a) => a.id), ['a']);
  assert.equal(warn.mock.callCount(), 2);   // the bad count, the failed page
});

test('searchArtistAlbums: a bad ID or name sends nothing; a failure or odd reply gives none', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch({ status: 500 }, { status: 200, json: { albums: [] } });
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.searchArtistAlbums('bad', 'Waits', 30), []);
  assert.deepEqual(await api.searchArtistAlbums(ALBUM, '  ', 30), []);
  assert.deepEqual(await api.searchArtistAlbums(ALBUM, null, 30), []);
  assert.equal(fetchFn.calls.length, 0);
  assert.deepEqual(await api.searchArtistAlbums(ALBUM, 'Waits', 30), []);
  assert.deepEqual(await api.searchArtistAlbums(ALBUM, 'Waits', 30), []);
});

test('a failed request\'s warning carries Spotify\'s own reason, when it gives one, in JSON or plain text', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch(
    { status: 403, json: { error: { status: 403, message: 'Player command failed: Restriction violated', reason: 'UNKNOWN' } } },
    { status: 403, text: 'Check settings on developer.spotify.com/dashboard, the user may not be registered.\nmore' },
    { status: 404, json: { error: { status: 404, message: 'Device not found' } } },
    { status: 429, json: { error: { status: 429, message: ' ', reason: 'RATE' } } },
  );
  const { api } = makeClient({ fetchFn });
  await api.getPlaybackState();
  await api.getPlaybackState();
  await api.getPlaybackState();
  await api.getPlaybackState();
  const said = warn.mock.calls.map((call) => call.arguments[0]);
  assert.match(said[0], /failed: 403 \(Player command failed: Restriction violated, UNKNOWN\)$/);
  assert.equal(said[1], 'Spotify GET /me/player failed: 403 (Check settings on developer.spotify.com/dashboard, the user may not be registered.)');
  assert.match(said[2], /failed: 404 \(Device not found\)$/);
  assert.match(said[3], /failed: 429 \(RATE\)$/);
});

test('getAlbumTracks leaves out tracks Spotify marks as not playable', async () => {
  const items = [
    { uri: 't1', is_playable: false, restrictions: { reason: 'market' } },
    { uri: 't2', is_playable: true },
    { uri: 't3' },
    { is_playable: true },
    null,
  ];
  const { api } = makeClient({ fetchFn: fakeFetch({ status: 200, json: { items } }) });
  assert.deepEqual((await api.getAlbumTracks(ALBUM)).map((track) => track.uri), ['t2', 't3']);
  assert.equal((await makeClient({ fetchFn: fakeFetch({ status: 200, json: { items: [{ uri: 't9', name: 7 }] } }) }).api
    .getAlbumTracks(ALBUM))[0].name, '');
});

test('playAlbum starts at the track it is given, by its URI', async () => {
  const fetchFn = fakeFetch({ status: 204 }, { status: 204 });
  const { api } = makeClient({ fetchFn });
  assert.equal(await api.playAlbum(ALBUM, 'dev1', 'spotify:track:abc'), true);
  assert.deepEqual(fetchFn.calls[0].body.offset, { uri: 'spotify:track:abc' });
  await api.playAlbum(ALBUM, 'dev1', 'not a track');
  assert.deepEqual(fetchFn.calls[1].body.offset, { position: 0 });
});

test('artistNames joins the artists\' names with commas, skipping any without a name', () => {
  assert.equal(SpotifyApiClient.artistNames([{ name: 'Aimee Mann' }, null, { name: 7 }, { name: 'Michael Penn' }]),
    'Aimee Mann, Michael Penn');
  assert.equal(SpotifyApiClient.artistNames([{ name: 'Tom Waits' }]), 'Tom Waits');
  assert.equal(SpotifyApiClient.artistNames(undefined), '');
  assert.equal(SpotifyApiClient.artistNames([]), '');
});

test('playAlbum starts as far into the track as it is told, in whole milliseconds; a bad place is its start', async () => {
  for (const [given, sent] of [[32000.6, 32001], [-5, 0], [NaN, 0], ['7', 0]]) {
    const fetchFn = fakeFetch({ status: 204 });
    const { api } = makeClient({ fetchFn });
    await api.playAlbum(ALBUM, 'dev1', 'spotify:track:abc', given);
    assert.equal(fetchFn.calls[0].body.position_ms, sent);
  }
});
