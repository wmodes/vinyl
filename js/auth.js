/**
 * LoginButton: the sign-in page's "Log in with Spotify" button (index.html).
 *
 * Signing in uses SpotifyAuthenticator (js/spotify-authenticator.js) with the settings in
 * js/config.js. Spotify sends the visitor back to the player page (app.html), which finishes
 * the sign-in. A visitor who is already signed in goes straight to the player.
 *
 * A browser script: defines the global LoginButton and starts it once the page has loaded.
 */
class LoginButton {
  /**
   * @param {object} options
   * @param {HTMLElement} options.button The button.
   * @param {SpotifyAuthenticator} options.auth Signs in.
   * @param {Location} options.location The page's location.
   */
  constructor({ button, auth, location }) {
    this.auth = auth;
    this.location = location;
    button.addEventListener('click', () => this.signIn());
  }

  /** Go to the player if signed in; otherwise start Spotify's sign-in. */
  signIn() {
    if (this.auth.isSignedIn()) {
      this.location.assign(this.auth.redirectUri);
    } else {
      this.auth.beginLogin();
    }
  }
}

const loginButton = new LoginButton({
  button: document.getElementById('login-button'),
  auth: new SpotifyAuthenticator({
    clientId: VINYL_CONFIG.spotifyClientId,
    scopes: VINYL_CONFIG.spotifyScopes,
    redirectUri: SpotifyAuthenticator.pageUrl(VINYL_CONFIG.redirectPage, window.location.href),
    refreshMarginSeconds: VINYL_CONFIG.tokenRefreshMarginSeconds,
  }),
  location: window.location,
});
// The stylesheet hides both boxes until this script runs, so the sign-in box needs a display of
// its own ('' would only fall back to the stylesheet's display: none).
document.getElementById('login').style.display = 'block';
document.getElementById('loggedin').style.display = 'none';
