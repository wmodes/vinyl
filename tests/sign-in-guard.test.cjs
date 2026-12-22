/**
 * Tests for SignInGuard, through its public interface.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.SpotifyAuthenticator = require('../js/spotify-authenticator.js');
const SignInGuard = require('../js/sign-in-guard.js');

const { LOGIN } = SpotifyAuthenticator;

/** A guard on a fake page, with a fake authenticator. */
function makeGuard({ result = LOGIN.NONE, signedIn = true, href = 'http://127.0.0.1:8000/app.html' } = {}) {
  const page = { assigned: [], replaced: [], signedOut: 0 };
  const auth = {
    completeLogin: async (url) => { page.completedWith = url; return result; },
    isSignedIn: () => signedIn,
    signOut: () => { page.signedOut += 1; },
  };
  const guard = new SignInGuard({
    auth,
    loginPage: 'index.html',
    redirectPage: 'app.html',
    location: { href, assign: (url) => page.assigned.push(url) },
    history: { replaceState: (s, t, url) => page.replaced.push(url) },
  });
  return { guard, page };
}

test('a signed-in visit stays, and the address is left alone', async () => {
  const { guard, page } = makeGuard();
  assert.equal(await guard.start(), true);
  assert.deepEqual(page.assigned, []);
  assert.deepEqual(page.replaced, []);
  assert.equal(page.completedWith, 'http://127.0.0.1:8000/app.html');
});

test('a return from Spotify tidies the code out of the address', async () => {
  const { guard, page } = makeGuard({ result: LOGIN.SIGNED_IN, href: 'http://127.0.0.1:8000/app.html?code=abc&state=x' });
  assert.equal(await guard.start(), true);
  assert.deepEqual(page.replaced, ['http://127.0.0.1:8000/app.html']);
});

test('a refused or failed return also tidies the address, then goes to sign in', async () => {
  for (const result of [LOGIN.DENIED, LOGIN.FAILED]) {
    const { guard, page } = makeGuard({ result, signedIn: false, href: 'http://127.0.0.1:8000/app.html?error=x' });
    assert.equal(await guard.start(), false);
    assert.deepEqual(page.replaced, ['http://127.0.0.1:8000/app.html']);
    assert.deepEqual(page.assigned, ['http://127.0.0.1:8000/index.html']);
  }
});

test('a visitor who is not signed in goes to the sign-in page', async () => {
  const { guard, page } = makeGuard({ signedIn: false });
  assert.equal(await guard.start(), false);
  assert.deepEqual(page.assigned, ['http://127.0.0.1:8000/index.html']);
});

test('signOutAndGoToLogin forgets the sign-in, then goes to sign in', () => {
  const { guard, page } = makeGuard();
  guard.signOutAndGoToLogin();
  assert.equal(page.signedOut, 1);
  assert.deepEqual(page.assigned, ['http://127.0.0.1:8000/index.html']);
});
