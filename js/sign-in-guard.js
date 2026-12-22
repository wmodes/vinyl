/**
 * SignInGuard: keeps the player page for signed-in listeners.
 *
 * On the player page: finishes a sign-in when Spotify has just sent the listener back, tidies
 * the address bar (the one-time code must not stay in it), and asks listeners who are not
 * signed in to sign in (the player shows its sign-in box). Also asks them when Spotify refuses
 * their sign-in later.
 *
 * Usable in the browser as a plain script (defines the global SignInGuard) and in Node for tests
 * (module.exports). Needs the global SpotifyAuthenticator.
 */
class SignInGuard {
  /**
   * @param {object} options
   * @param {SpotifyAuthenticator} options.auth Signs in and keeps the tokens.
   * @param {Function} options.onSignInNeeded Called when the listener must sign in.
   * @param {string} options.redirectPage This page, as registered with Spotify (e.g. app.html).
   * @param {Location} options.location The page's location, injectable for tests.
   * @param {History} options.history The page's history, injectable for tests.
   */
  constructor({ auth, onSignInNeeded, redirectPage, location, history }) {
    this.auth = auth;
    this.onSignInNeeded = onSignInNeeded;
    this.redirectPage = redirectPage;
    this.location = location;
    this.history = history;
  }

  /**
   * Finish a returning sign-in, then make sure the listener is signed in.
   *
   * @returns {Promise<boolean>} Whether the listener is signed in (false: asked to sign in).
   */
  async start() {
    const result = await this.auth.completeLogin(this.location.href);
    if (result !== SpotifyAuthenticator.LOGIN.NONE) {
      this.history.replaceState(null, '', SpotifyAuthenticator.pageUrl(this.redirectPage, this.location.href));
    }
    if (!this.auth.isSignedIn()) {
      this.askToSignIn();
      return false;
    }
    return true;
  }

  /** Ask the listener to sign in. */
  askToSignIn() {
    this.onSignInNeeded();
  }

  /** Forget the sign-in (for example, it lacks a permission the player needs) and ask again. */
  signOutAndAskToSignIn() {
    this.auth.signOut();
    this.askToSignIn();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SignInGuard;
}
