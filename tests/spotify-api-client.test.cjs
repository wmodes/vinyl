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

test('getAlbumTrackUris follows pages and keeps album order', async () => {
  const fetchFn = fakeFetch(
    { status: 200, json: { items: [{ uri: 't1' }, { uri: 't2' }], next: `${API}/albums/${ALBUM}/tracks?offset=2&limit=2` } },
    { status: 200, json: { items: [{ uri: 't3' }], next: null } },
  );
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.getAlbumTrackUris(ALBUM), ['t1', 't2', 't3']);
  assert.equal(fetchFn.calls[0].url, `${API}/albums/${ALBUM}/tracks?limit=50`);
  assert.equal(fetchFn.calls[1].url, `${API}/albums/${ALBUM}/tracks?offset=2&limit=2`);
});

test('getAlbumTrackUris gives an empty list when a page fails', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch(
    { status: 200, json: { items: [{ uri: 't1' }], next: `${API}/albums/${ALBUM}/tracks?offset=1` } },
    { status: 500 },
  );
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.getAlbumTrackUris(ALBUM), []);
});

test('getAlbumTrackUris refuses a bad album ID without a request', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch();
  const { api } = makeClient({ fetchFn });
  assert.deepEqual(await api.getAlbumTrackUris('../me'), []);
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

test('a request that cannot be sent reports status 0', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { api } = makeClient({ fetchFn: fakeFetch(new Error('offline')) });
  assert.deepEqual(await api.request('GET', '/me/player'), { ok: false, status: 0, data: null });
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
  await assert.rejects(api.getAlbumTrackUris('bad'), TypeError);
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
  assert.deepEqual(await api.searchAlbums('  tom waits ', 7), [{ id: 'a' }, { id: 'b' }]);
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
  assert.deepEqual(await api.searchAlbums('   ', 5), []);
  assert.deepEqual(await api.searchAlbums(42, 5), []);
  assert.equal(fetchFn.calls.length, 0);
  assert.deepEqual(await api.searchAlbums('x', 5), []);
  assert.deepEqual(await api.searchAlbums('x', 5), []);
});

test('searchAlbums: a limit above Spotify\'s maximum falls back, with a warning', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch({ status: 200, json: { albums: { items: [] } } });
  const { api } = makeClient({ fetchFn });
  await api.searchAlbums('x', 50);
  assert.equal(new URL(fetchFn.calls[0].url).searchParams.get('limit'), '10');
  assert.equal(warn.mock.callCount(), 1);
});
