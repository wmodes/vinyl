/**
 * SignInGuard: keeps the player page for signed-in listeners.
 *
 * On the player page: finishes a sign-in when Spotify has just sent the listener back, tidies
 * the address bar (the one-time code must not stay in it), and sends listeners who are not
 * signed in to the sign-in page. Also sends them there when Spotify refuses their sign-in later.
 *
 * Usable in the browser as a plain script (defines the global SignInGuard) and in Node for tests
 * (module.exports). Needs the global SpotifyAuthenticator.
 */
class SignInGuard {
  /**
   * @param {object} options
   * @param {SpotifyAuthenticator} options.auth Signs in and keeps the tokens.
   * @param {string} options.loginPage The sign-in page, relative to this page (e.g. index.html).
   * @param {string} options.redirectPage This page, as registered with Spotify (e.g. app.html).
   * @param {Location} options.location The page's location, injectable for tests.
   * @param {History} options.history The page's history, injectable for tests.
   */
  constructor({ auth, loginPage, redirectPage, location, history }) {
    this.auth = auth;
    this.loginPage = loginPage;
    this.redirectPage = redirectPage;
    this.location = location;
    this.history = history;
  }

  /**
   * Finish a returning sign-in, then make sure the listener is signed in.
   *
   * @returns {Promise<boolean>} Whether the listener is signed in (false: sent to sign in).
   */
  async start() {
    const result = await this.auth.completeLogin(this.location.href);
    if (result !== SpotifyAuthenticator.LOGIN.NONE) {
      this.history.replaceState(null, '', SpotifyAuthenticator.pageUrl(this.redirectPage, this.location.href));
    }
    if (!this.auth.isSignedIn()) {
      this.goToLogin();
      return false;
    }
    return true;
  }

  /** Send the listener to the sign-in page. */
  goToLogin() {
    this.location.assign(SpotifyAuthenticator.pageUrl(this.loginPage, this.location.href));
  }

  /** Forget the sign-in (for example, it lacks a permission the player needs) and sign in again. */
  signOutAndGoToLogin() {
    this.auth.signOut();
    this.goToLogin();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SignInGuard;
}
