/**
 * SpotifyAuthenticator: signs the visitor in to Spotify and keeps a valid access token.
 *
 * Uses Spotify's "Authorization Code with PKCE" flow, which runs entirely in the browser: no
 * server and no client secret. (The implicit grant flow this app used before was switched off
 * by Spotify in 2025.)
 *
 * The round trip:
 *   1. beginLogin() makes a one-time secret (the code verifier), keeps it in session storage,
 *      and sends the browser to Spotify with a hash of it (the code challenge).
 *   2. Spotify sends the browser back to the redirect page with ?code=...&state=...
 *   3. completeLogin() checks the state and trades the code plus the verifier for tokens.
 *   4. getAccessToken() hands out the access token, refreshing it shortly before it expires.
 * Tokens are kept in local storage so a visitor stays signed in between visits. Spotify's
 * refresh tokens expire six months after sign-in; when a refresh is refused, the stored tokens
 * are dropped and getAccessToken() returns null, so the app sends the visitor to sign in again.
 *
 * Usable in the browser as a plain script (defines the global SpotifyAuthenticator) and in
 * Node for tests (module.exports).
 */
class SpotifyAuthenticator {
  /** Spotify's sign-in page. */
  static AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
  /** Spotify's token endpoint (code exchange and refresh). */
  static TOKEN_URL = 'https://accounts.spotify.com/api/token';
  /** Storage keys. */
  static KEYS = Object.freeze({
    verifier: 'vinyl.pkceVerifier',
    state: 'vinyl.pkceState',
    tokens: 'vinyl.spotifyTokens',
  });
  /** What completeLogin() reports. */
  static LOGIN = Object.freeze({
    NONE: 'none',             // the page was not a return from Spotify
    SIGNED_IN: 'signed-in',   // tokens received and stored
    DENIED: 'denied',         // the visitor declined, or Spotify returned an error
    FAILED: 'failed',         // state mismatch or the code exchange failed
  });

  /**
   * @param {object} options
   * @param {string} options.clientId The Spotify app's client ID.
   * @param {string} options.redirectUri The absolute redirect address, registered in the dashboard.
   * @param {string} [options.scopes=''] Space-separated Spotify scopes.
   * @param {number} [options.refreshMarginSeconds=60] Refresh this long before expiry.
   * @param {Storage} [options.sessionStore] Holds the verifier and state during the round trip.
   * @param {Storage} [options.tokenStore] Holds the tokens between visits.
   * @param {Function} [options.fetchFn] fetch(), injectable for tests.
   * @param {Function} [options.now] Returns the time in milliseconds, injectable for tests.
   * @param {Function} [options.navigate] Sends the browser to a URL, injectable for tests.
   */
  constructor({
    clientId,
    redirectUri,
    scopes = '',
    refreshMarginSeconds = 60,
    sessionStore = globalThis.sessionStorage,
    tokenStore = globalThis.localStorage,
    fetchFn = (...args) => globalThis.fetch(...args),
    now = () => Date.now(),
    navigate = (url) => { globalThis.location.assign(url); },
  } = {}) {
    if (typeof clientId !== 'string' || clientId === '') {
      throw new TypeError('SpotifyAuthenticator needs a clientId');
    }
    if (typeof redirectUri !== 'string' || !/^https?:\/\//.test(redirectUri)) {
      throw new TypeError('SpotifyAuthenticator needs an absolute http(s) redirectUri');
    }
    if (!Number.isFinite(refreshMarginSeconds) || refreshMarginSeconds < 0) {
      console.warn('SpotifyAuthenticator: refreshMarginSeconds is invalid; using 60.');
      refreshMarginSeconds = 60;
    }
    this.clientId = clientId;
    this.redirectUri = redirectUri;
    this.scopes = typeof scopes === 'string' ? scopes : '';
    this.refreshMarginMs = refreshMarginSeconds * 1000;
    this.sessionStore = sessionStore;
    this.tokenStore = tokenStore;
    this.fetchFn = fetchFn;
    this.now = now;
    this.navigate = navigate;
    this.pendingRefresh = null;
  }

  /**
   * The absolute address of a page in the same folder as the current one, without query or hash.
   * Used to build the redirect URI wherever the app is served (modes.io, github.io, 127.0.0.1).
   *
   * @param {string} page A page name such as 'app.html'.
   * @param {string} currentUrl The current page's address.
   * @returns {string}
   */
  static pageUrl(page, currentUrl) {
    const url = new URL(page, currentUrl);
    url.search = '';
    url.hash = '';
    return url.href;
  }

  /** @returns {boolean} Whether tokens are stored (they may still need a refresh). */
  isSignedIn() {
    return this.loadTokens() !== null;
  }

  /** Forget the stored tokens. */
  signOut() {
    this.tokenStore.removeItem(SpotifyAuthenticator.KEYS.tokens);
  }

  /**
   * Start the sign-in: store a fresh verifier and state, then send the browser to Spotify.
   *
   * @returns {Promise<string>} The Spotify sign-in URL (also passed to navigate).
   */
  async beginLogin() {
    const verifier = SpotifyAuthenticator.randomString(64);
    const state = SpotifyAuthenticator.randomString(16);
    this.sessionStore.setItem(SpotifyAuthenticator.KEYS.verifier, verifier);
    this.sessionStore.setItem(SpotifyAuthenticator.KEYS.state, state);
    const url = new URL(SpotifyAuthenticator.AUTHORIZE_URL);
    url.search = new URLSearchParams({
      client_id: this.clientId,
      response_type: 'code',
      redirect_uri: this.redirectUri,
      state,
      scope: this.scopes,
      code_challenge_method: 'S256',
      code_challenge: await SpotifyAuthenticator.codeChallenge(verifier),
    }).toString();
    this.navigate(url.href);
    return url.href;
  }

  /**
   * Finish the sign-in if this page is Spotify's redirect back (?code= or ?error=).
   * The caller should then remove the query from the address bar.
   *
   * @param {string} currentUrl The current page's address.
   * @returns {Promise<string>} One of SpotifyAuthenticator.LOGIN.
   */
  async completeLogin(currentUrl) {
    const LOGIN = SpotifyAuthenticator.LOGIN;
    const params = new URL(currentUrl).searchParams;
    const code = params.get('code');
    const error = params.get('error');
    if (code === null && error === null) {
      return LOGIN.NONE;
    }
    const expectedState = this.sessionStore.getItem(SpotifyAuthenticator.KEYS.state);
    const verifier = this.sessionStore.getItem(SpotifyAuthenticator.KEYS.verifier);
    this.sessionStore.removeItem(SpotifyAuthenticator.KEYS.state);
    this.sessionStore.removeItem(SpotifyAuthenticator.KEYS.verifier);
    if (expectedState === null || params.get('state') !== expectedState) {
      console.warn('Spotify sign-in: the state did not match; ignoring this sign-in.');
      return LOGIN.FAILED;
    }
    if (error !== null) {
      return LOGIN.DENIED;
    }
    if (verifier === null) {
      console.warn('Spotify sign-in: no code verifier was stored; ignoring this sign-in.');
      return LOGIN.FAILED;
    }
    const tokens = await this.requestTokens({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.redirectUri,
      client_id: this.clientId,
      code_verifier: verifier,
    });
    if (tokens === null) {
      return LOGIN.FAILED;
    }
    this.saveTokens(tokens, null);
    return LOGIN.SIGNED_IN;
  }

  /**
   * A valid access token, refreshed first if it is about to expire.
   *
   * @returns {Promise<string|null>} The token, or null when the visitor must sign in again.
   */
  async getAccessToken() {
    const stored = this.loadTokens();
    if (stored === null) {
      return null;
    }
    if (this.now() < stored.expiresAt - this.refreshMarginMs) {
      return stored.accessToken;
    }
    // Several calls may arrive while one refresh is under way: share it.
    if (this.pendingRefresh === null) {
      this.pendingRefresh = this.refresh(stored).finally(() => { this.pendingRefresh = null; });
    }
    return this.pendingRefresh;
  }

  /**
   * Trade the refresh token for a new access token. On refusal (for example an expired
   * refresh token, which Spotify reports as invalid_grant) the tokens are dropped.
   *
   * @param {{accessToken: string, refreshToken: string, expiresAt: number}} stored
   * @returns {Promise<string|null>}
   */
  async refresh(stored) {
    const tokens = await this.requestTokens({
      grant_type: 'refresh_token',
      refresh_token: stored.refreshToken,
      client_id: this.clientId,
    });
    if (tokens === null) {
      this.signOut();
      return null;
    }
    // Spotify does not always send a new refresh token; keep the old one when it doesn't.
    this.saveTokens(tokens, stored.refreshToken);
    return tokens.access_token;
  }

  /**
   * POST to Spotify's token endpoint.
   *
   * @param {object} fields Form fields.
   * @returns {Promise<object|null>} The token response, or null on any failure (logged).
   */
  async requestTokens(fields) {
    try {
      const response = await this.fetchFn(SpotifyAuthenticator.TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || typeof body.access_token !== 'string') {
        console.warn(`Spotify token request (${fields.grant_type}) failed: ${response.status} ${body.error || ''}`.trim());
        return null;
      }
      return body;
    } catch (err) {
      console.warn(`Spotify token request (${fields.grant_type}) could not be sent: ${err.message}`);
      return null;
    }
  }

  /**
   * Store a token response.
   *
   * @param {{access_token: string, refresh_token?: string, expires_in?: number}} tokens
   * @param {string|null} previousRefreshToken Kept when the response has no refresh token.
   */
  saveTokens(tokens, previousRefreshToken) {
    const lifetimeSeconds = Number.isFinite(tokens.expires_in) ? tokens.expires_in : 3600;
    const record = {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || previousRefreshToken,
      expiresAt: this.now() + lifetimeSeconds * 1000,
    };
    this.tokenStore.setItem(SpotifyAuthenticator.KEYS.tokens, JSON.stringify(record));
  }

  /**
   * @returns {{accessToken: string, refreshToken: string, expiresAt: number}|null}
   *   The stored tokens, or null if there are none or they are unreadable.
   */
  loadTokens() {
    const raw = this.tokenStore.getItem(SpotifyAuthenticator.KEYS.tokens);
    if (raw === null) {
      return null;
    }
    try {
      const record = JSON.parse(raw);
      if (typeof record.accessToken === 'string' && typeof record.refreshToken === 'string'
          && Number.isFinite(record.expiresAt)) {
        return record;
      }
    } catch (err) {
      // fall through: unreadable
    }
    console.warn('Spotify sign-in: stored tokens were unreadable; signing out.');
    this.signOut();
    return null;
  }

  /**
   * A random string of letters and digits, from the browser's secure random source.
   *
   * @param {number} length
   * @returns {string}
   */
  static randomString(length) {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const values = globalThis.crypto.getRandomValues(new Uint8Array(length));
    return Array.from(values, (v) => letters[v % letters.length]).join('');
  }

  /**
   * The PKCE code challenge: the SHA-256 hash of the verifier, base64url-encoded without padding.
   *
   * @param {string} verifier
   * @returns {Promise<string>}
   */
  static async codeChallenge(verifier) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SpotifyAuthenticator;
}
