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
  const page = { asked: 0, replaced: [], signedOut: 0 };
  const auth = {
    completeLogin: async (url) => { page.completedWith = url; return result; },
    isSignedIn: () => signedIn,
    signOut: () => { page.signedOut += 1; },
  };
  const guard = new SignInGuard({
    auth,
    onSignInNeeded: () => { page.asked += 1; },
    redirectPage: 'app.html',
    location: { href },
    history: { replaceState: (s, t, url) => page.replaced.push(url) },
  });
  return { guard, page };
}

test('a signed-in visit stays, and the address is left alone', async () => {
  const { guard, page } = makeGuard();
  assert.equal(await guard.start(), true);
  assert.equal(page.asked, 0);
  assert.deepEqual(page.replaced, []);
  assert.equal(page.completedWith, 'http://127.0.0.1:8000/app.html');
});

test('a return from Spotify tidies the code out of the address', async () => {
  const { guard, page } = makeGuard({ result: LOGIN.SIGNED_IN, href: 'http://127.0.0.1:8000/app.html?code=abc&state=x' });
  assert.equal(await guard.start(), true);
  assert.deepEqual(page.replaced, ['http://127.0.0.1:8000/app.html']);
});

test('a refused or failed return also tidies the address, then asks to sign in', async () => {
  for (const result of [LOGIN.DENIED, LOGIN.FAILED]) {
    const { guard, page } = makeGuard({ result, signedIn: false, href: 'http://127.0.0.1:8000/app.html?error=x' });
    assert.equal(await guard.start(), false);
    assert.deepEqual(page.replaced, ['http://127.0.0.1:8000/app.html']);
    assert.equal(page.asked, 1);
  }
});

test('a visitor who is not signed in is asked to sign in, and the address is left alone', async () => {
  const { guard, page } = makeGuard({ signedIn: false });
  assert.equal(await guard.start(), false);
  assert.equal(page.asked, 1);
  assert.deepEqual(page.replaced, []);
});

test('signOutAndAskToSignIn forgets the sign-in, then asks to sign in', () => {
  const { guard, page } = makeGuard();
  guard.signOutAndAskToSignIn();
  assert.equal(page.signedOut, 1);
  assert.equal(page.asked, 1);
});
