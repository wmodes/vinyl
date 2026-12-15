/**
 * Tests for SpotifyAuthenticator, through its public interface.
 * Run: node --test tests/
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const SpotifyAuthenticator = require('../js/spotify-authenticator.js');

/** In-memory stand-in for sessionStorage and localStorage. */
class MemoryStore {
  constructor() { this.items = new Map(); }
  getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
  setItem(key, value) { this.items.set(key, String(value)); }
  removeItem(key) { this.items.delete(key); }
}

/** A fake fetch that records calls and answers with the queued responses in order. */
function fakeFetch(...responses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, fields: Object.fromEntries(new URLSearchParams(init.body.toString())), init });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return { ok: next.status === 200, status: next.status, json: async () => next.body };
  };
  fn.calls = calls;
  return fn;
}

const REDIRECT = 'https://modes.io/interactive/vinyl/app.html';

/** Build an authenticator with fakes; returns it and its fakes. */
function makeAuth({ fetchFn = fakeFetch(), now = 1_000_000, margin = 60 } = {}) {
  const sessionStore = new MemoryStore();
  const tokenStore = new MemoryStore();
  const clock = { t: now };
  const navigated = [];
  const auth = new SpotifyAuthenticator({
    clientId: 'client-123',
    redirectUri: REDIRECT,
    scopes: 'user-read-private',
    refreshMarginSeconds: margin,
    sessionStore,
    tokenStore,
    fetchFn,
    now: () => clock.t,
    navigate: (url) => navigated.push(url),
  });
  return { auth, sessionStore, tokenStore, clock, navigated, fetchFn };
}

/** Store tokens as if a sign-in had happened. */
function storeTokens(tokenStore, record) {
  tokenStore.setItem(SpotifyAuthenticator.KEYS.tokens, JSON.stringify(record));
}

test('constructor refuses a missing client ID or a relative redirect URI', () => {
  assert.throws(() => new SpotifyAuthenticator({ redirectUri: REDIRECT }), TypeError);
  assert.throws(() => new SpotifyAuthenticator({ clientId: 'x', redirectUri: 'app.html' }), TypeError);
});

test('constructor falls back to 60 seconds for a bad refresh margin, with a warning', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { auth } = makeAuth({ margin: -5 });
  assert.equal(auth.refreshMarginMs, 60_000);
  assert.equal(warn.mock.callCount(), 1);
});

test('pageUrl resolves a page beside the current one and drops query and hash', () => {
  assert.equal(
    SpotifyAuthenticator.pageUrl('app.html', 'https://modes.io/interactive/vinyl/index.html?x=1#y'),
    'https://modes.io/interactive/vinyl/app.html');
  assert.equal(
    SpotifyAuthenticator.pageUrl('app.html', 'http://127.0.0.1:8000/app.html?code=abc&state=s'),
    'http://127.0.0.1:8000/app.html');
});

test('pageUrl drops a query carried by the page name itself', () => {
  assert.equal(
    SpotifyAuthenticator.pageUrl('app.html?debug=1', 'https://wmodes.github.io/vinyl/'),
    'https://wmodes.github.io/vinyl/app.html');
});

test('codeChallenge matches the RFC 7636 example', async () => {
  assert.equal(
    await SpotifyAuthenticator.codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});

test('randomString has the requested length and only letters and digits', () => {
  const s = SpotifyAuthenticator.randomString(64);
  assert.equal(s.length, 64);
  assert.match(s, /^[A-Za-z0-9]+$/);
  assert.notEqual(s, SpotifyAuthenticator.randomString(64));
});

test('beginLogin sends the browser to Spotify with the PKCE parameters', async () => {
  const { auth, sessionStore, navigated } = makeAuth();
  const href = await auth.beginLogin();
  assert.deepEqual(navigated, [href]);
  const url = new URL(href);
  assert.equal(url.origin + url.pathname, SpotifyAuthenticator.AUTHORIZE_URL);
  const p = url.searchParams;
  assert.equal(p.get('client_id'), 'client-123');
  assert.equal(p.get('response_type'), 'code');
  assert.equal(p.get('redirect_uri'), REDIRECT);
  assert.equal(p.get('scope'), 'user-read-private');
  assert.equal(p.get('code_challenge_method'), 'S256');
  assert.equal(p.get('state'), sessionStore.getItem(SpotifyAuthenticator.KEYS.state));
  const verifier = sessionStore.getItem(SpotifyAuthenticator.KEYS.verifier);
  assert.equal(verifier.length, 64);
  assert.equal(p.get('code_challenge'), await SpotifyAuthenticator.codeChallenge(verifier));
  assert.equal(p.get('code_verifier'), null);
});

test('completeLogin does nothing on an ordinary page load', async () => {
  const { auth, fetchFn } = makeAuth();
  assert.equal(await auth.completeLogin(REDIRECT), SpotifyAuthenticator.LOGIN.NONE);
  assert.equal(fetchFn.calls.length, 0);
});

test('completeLogin trades the code for tokens and stores them', async () => {
  const fetchFn = fakeFetch({ status: 200, body: { access_token: 'A1', refresh_token: 'R1', expires_in: 3600 } });
  const { auth, sessionStore, tokenStore, clock } = makeAuth({ fetchFn });
  await auth.beginLogin();
  const state = sessionStore.getItem(SpotifyAuthenticator.KEYS.state);
  const verifier = sessionStore.getItem(SpotifyAuthenticator.KEYS.verifier);
  const result = await auth.completeLogin(`${REDIRECT}?code=CODE&state=${state}`);
  assert.equal(result, SpotifyAuthenticator.LOGIN.SIGNED_IN);
  assert.equal(fetchFn.calls.length, 1);
  assert.equal(fetchFn.calls[0].url, SpotifyAuthenticator.TOKEN_URL);
  assert.equal(fetchFn.calls[0].init.method, 'POST');
  assert.equal(fetchFn.calls[0].init.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.deepEqual(fetchFn.calls[0].fields, {
    grant_type: 'authorization_code', code: 'CODE', redirect_uri: REDIRECT,
    client_id: 'client-123', code_verifier: verifier,
  });
  assert.deepEqual(JSON.parse(tokenStore.getItem(SpotifyAuthenticator.KEYS.tokens)),
    { accessToken: 'A1', refreshToken: 'R1', expiresAt: clock.t + 3_600_000 });
  assert.equal(sessionStore.getItem(SpotifyAuthenticator.KEYS.verifier), null);
  assert.equal(sessionStore.getItem(SpotifyAuthenticator.KEYS.state), null);
  assert.equal(auth.isSignedIn(), true);
});

test('completeLogin refuses a mismatched state without calling Spotify', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { auth, fetchFn } = makeAuth();
  await auth.beginLogin();
  assert.equal(await auth.completeLogin(`${REDIRECT}?code=CODE&state=WRONG`), SpotifyAuthenticator.LOGIN.FAILED);
  assert.equal(fetchFn.calls.length, 0);
  assert.equal(auth.isSignedIn(), false);
});

test('completeLogin refuses a return when no sign-in was started', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { auth, fetchFn } = makeAuth();
  assert.equal(await auth.completeLogin(`${REDIRECT}?code=CODE&state=S`), SpotifyAuthenticator.LOGIN.FAILED);
  assert.equal(fetchFn.calls.length, 0);
});

test('completeLogin reports a declined sign-in', async () => {
  const { auth, sessionStore, fetchFn } = makeAuth();
  await auth.beginLogin();
  const state = sessionStore.getItem(SpotifyAuthenticator.KEYS.state);
  assert.equal(await auth.completeLogin(`${REDIRECT}?error=access_denied&state=${state}`), SpotifyAuthenticator.LOGIN.DENIED);
  assert.equal(fetchFn.calls.length, 0);
});

test('completeLogin reports a failed code exchange and stores nothing', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch({ status: 400, body: { error: 'invalid_grant' } });
  const { auth, sessionStore } = makeAuth({ fetchFn });
  await auth.beginLogin();
  const state = sessionStore.getItem(SpotifyAuthenticator.KEYS.state);
  assert.equal(await auth.completeLogin(`${REDIRECT}?code=OLD&state=${state}`), SpotifyAuthenticator.LOGIN.FAILED);
  assert.equal(auth.isSignedIn(), false);
});

test('an error status counts as failure even if the body carries a token', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch({ status: 500, body: { access_token: 'X', refresh_token: 'Y' } });
  const { auth, sessionStore } = makeAuth({ fetchFn });
  await auth.beginLogin();
  const state = sessionStore.getItem(SpotifyAuthenticator.KEYS.state);
  assert.equal(await auth.completeLogin(`${REDIRECT}?code=C&state=${state}`), SpotifyAuthenticator.LOGIN.FAILED);
  assert.equal(auth.isSignedIn(), false);
});

test('completeLogin survives a network error', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch(new Error('offline'));
  const { auth, sessionStore } = makeAuth({ fetchFn });
  await auth.beginLogin();
  const state = sessionStore.getItem(SpotifyAuthenticator.KEYS.state);
  assert.equal(await auth.completeLogin(`${REDIRECT}?code=C&state=${state}`), SpotifyAuthenticator.LOGIN.FAILED);
});

test('getAccessToken returns null when signed out', async () => {
  const { auth } = makeAuth();
  assert.equal(await auth.getAccessToken(), null);
});

test('getAccessToken returns the stored token while it is fresh', async () => {
  const { auth, tokenStore, clock, fetchFn } = makeAuth();
  storeTokens(tokenStore, { accessToken: 'A1', refreshToken: 'R1', expiresAt: clock.t + 61_000 });
  assert.equal(await auth.getAccessToken(), 'A1');
  assert.equal(fetchFn.calls.length, 0);
});

test('getAccessToken refreshes inside the margin and keeps the old refresh token if none is sent', async () => {
  const fetchFn = fakeFetch({ status: 200, body: { access_token: 'A2', expires_in: 3600 } });
  const { auth, tokenStore, clock } = makeAuth({ fetchFn });
  storeTokens(tokenStore, { accessToken: 'A1', refreshToken: 'R1', expiresAt: clock.t + 60_000 });
  assert.equal(await auth.getAccessToken(), 'A2');
  assert.deepEqual(fetchFn.calls[0].fields, { grant_type: 'refresh_token', refresh_token: 'R1', client_id: 'client-123' });
  assert.deepEqual(JSON.parse(tokenStore.getItem(SpotifyAuthenticator.KEYS.tokens)),
    { accessToken: 'A2', refreshToken: 'R1', expiresAt: clock.t + 3_600_000 });
});

test('a refresh stores a new refresh token when Spotify sends one', async () => {
  const fetchFn = fakeFetch({ status: 200, body: { access_token: 'A2', refresh_token: 'R2', expires_in: 3600 } });
  const { auth, tokenStore, clock } = makeAuth({ fetchFn });
  storeTokens(tokenStore, { accessToken: 'A1', refreshToken: 'R1', expiresAt: clock.t - 1 });
  await auth.getAccessToken();
  assert.equal(JSON.parse(tokenStore.getItem(SpotifyAuthenticator.KEYS.tokens)).refreshToken, 'R2');
});

test('a refused refresh (expired refresh token) signs out and returns null', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetchFn = fakeFetch({ status: 400, body: { error: 'invalid_grant' } });
  const { auth, tokenStore, clock } = makeAuth({ fetchFn });
  storeTokens(tokenStore, { accessToken: 'A1', refreshToken: 'R1', expiresAt: clock.t - 1 });
  assert.equal(await auth.getAccessToken(), null);
  assert.equal(auth.isSignedIn(), false);
});

test('calls during one refresh share it', async () => {
  const fetchFn = fakeFetch({ status: 200, body: { access_token: 'A2', expires_in: 3600 } });
  const { auth, tokenStore, clock } = makeAuth({ fetchFn });
  storeTokens(tokenStore, { accessToken: 'A1', refreshToken: 'R1', expiresAt: clock.t - 1 });
  const [a, b] = await Promise.all([auth.getAccessToken(), auth.getAccessToken()]);
  assert.equal(a, 'A2');
  assert.equal(b, 'A2');
  assert.equal(fetchFn.calls.length, 1);
});

test('unreadable stored tokens count as signed out and are cleared', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { auth, tokenStore } = makeAuth();
  tokenStore.setItem(SpotifyAuthenticator.KEYS.tokens, '{not json');
  assert.equal(auth.isSignedIn(), false);
  assert.equal(tokenStore.getItem(SpotifyAuthenticator.KEYS.tokens), null);
  assert.equal(warn.mock.callCount(), 1);
});

test('stored tokens without an expiry time count as signed out', (t) => {
  t.mock.method(console, 'warn', () => {});
  const { auth, tokenStore } = makeAuth();
  storeTokens(tokenStore, { accessToken: 'A1', refreshToken: 'R1' });
  assert.equal(auth.isSignedIn(), false);
});

test('signOut forgets the tokens', () => {
  const { auth, tokenStore, clock } = makeAuth();
  storeTokens(tokenStore, { accessToken: 'A1', refreshToken: 'R1', expiresAt: clock.t + 1e6 });
  auth.signOut();
  assert.equal(auth.isSignedIn(), false);
});
