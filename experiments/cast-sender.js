/**
 * Experiment: Vinyl on a TV, the computer's half. Opens our page on a Chromecast, tells it which
 * album to play, and answers when it asks for the Spotify sign-in. Shows the TV's log.
 *
 * Uses the app's own sign-in, stored by app.html on the same address. Only the short-lived access
 * token goes to the TV (never the refresh token), and it is never written to the log.
 */

/* global cast, chrome, CAST_SETTINGS, CAST_MESSAGE, NEEDLE_PLACE, SOUND_ROUTE, SpotifyAuthenticator, VINYL_CONFIG */

/** Holds the connection to our page on the TV. Draws nothing. */
class TvConnection {
  /**
   * @param {object} options
   * @param {string} options.appId Our page's ID in the Google Cast console.
   * @param {string} options.namespace The channel to talk over.
   * @param {number} options.retryCount Extra tries for a message the TV does not take.
   * @param {number} options.retryWaitMs The wait between them.
   * @param {Function} options.onChange Called with {available, connected}.
   * @param {Function} options.onStart Called when a TV is connected.
   * @param {Function} options.onMessage Called with each message from the TV.
   * @param {Function} options.onEvent Called with a line of text for the log.
   */
  constructor({ appId, namespace, retryCount, retryWaitMs, onChange, onStart, onMessage, onEvent }) {
    Object.assign(this, { appId, namespace, retryCount, retryWaitMs, onChange, onStart, onMessage, onEvent });
    this.context = null;
  }

  /** Start looking for TVs. Call once Google's script has loaded. */
  open() {
    const { CastContext, CastContextEventType, SessionState } = cast.framework;
    this.context = CastContext.getInstance();
    this.context.setOptions({
      receiverApplicationId: this.appId,
      autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED,
    });
    this.context.addEventListener(CastContextEventType.CAST_STATE_CHANGED, () => this.report());
    this.context.addEventListener(CastContextEventType.SESSION_STATE_CHANGED, ({ sessionState, errorCode }) => {
      this.onEvent(`Cast: ${sessionState}${errorCode ? ` (${errorCode})` : ''}`);
      if (sessionState === SessionState.SESSION_STARTED || sessionState === SessionState.SESSION_RESUMED) {
        this.session().addMessageListener(this.namespace, (_, text) => this.onMessage(JSON.parse(text)));
        this.onStart();
      }
    });
    this.report();
  }

  session() {
    return this.context === null ? null : this.context.getCurrentSession();
  }

  /** Open Chrome's TV picker, or its stop panel while connected. Call from a click. */
  async choose() {
    try {
      await this.context.requestSession();
    } catch (code) {
      this.onEvent(`Cast did not start: ${code}`);
    }
  }

  /**
   * @param {object} message One of CAST_MESSAGE as its type, plus what that type carries.
   * @returns {Promise<boolean>} Whether the TV took it.
   */
  async send(message) {
    for (let tries = 0; tries <= this.retryCount; tries += 1) {
      const session = this.session();
      if (session === null) {
        this.onEvent(`Not sent (${message.type}): no TV is connected.`);
        return false;
      }
      try {
        await session.sendMessage(this.namespace, message);
        return true;
      } catch (code) {
        await new Promise((resolve) => { setTimeout(resolve, this.retryWaitMs); });
      }
    }
    this.onEvent(`Not sent (${message.type}): the TV did not take it.`);
    return false;
  }

  report() {
    const state = this.context.getCastState();
    this.onChange({
      available: state !== cast.framework.CastState.NO_DEVICES_AVAILABLE,
      connected: state === cast.framework.CastState.CONNECTED,
    });
  }
}

/** The test page: its fields, its buttons and its log. */
class CastSenderPage {
  /** Where this page keeps what was typed. */
  static KEYS = Object.freeze({ appId: 'vinyl.castTest.appId', album: 'vinyl.castTest.album' });

  /**
   * @param {object} settings CAST_SETTINGS.
   * @param {SpotifyAuthenticator} auth
   */
  constructor(settings, auth) {
    const byId = (id) => document.getElementById(id);
    this.auth = auth;
    this.castButton = byId('cast');
    this.status = byId('status');
    this.log = byId('log');
    this.appIdField = byId('app-id');
    this.albumField = byId('album');
    this.appIdField.value = localStorage.getItem(CastSenderPage.KEYS.appId) || '';
    this.albumField.value = localStorage.getItem(CastSenderPage.KEYS.album) || '';
    this.tv = new TvConnection({
      appId: this.appIdField.value,
      namespace: settings.namespace,
      retryCount: settings.sendRetryCount,
      retryWaitMs: settings.sendRetryWaitMilliseconds,
      onChange: (state) => this.show(state),
      onStart: () => this.tv.send({ type: CAST_MESSAGE.HELLO }),
      onMessage: (message) => this.answer(message),
      onEvent: (text) => this.write(text),
    });
    this.castButton.addEventListener('click', () => this.tv.choose());
    byId('save-app-id').addEventListener('click', () => this.saveAppId());
    this.albumField.addEventListener('change', () => {
      localStorage.setItem(CastSenderPage.KEYS.album, this.albumField.value.trim());
    });
    byId('play').addEventListener('click', () => this.playAlbum());
    byId('pause').addEventListener('click', () => this.tv.send({ type: CAST_MESSAGE.PAUSE }));
    byId('resume').addEventListener('click', () => this.tv.send({ type: CAST_MESSAGE.RESUME }));
    const route = byId('route');
    Object.entries(SOUND_ROUTE).forEach(([key, name]) => route.add(new Option(name, key)));
    byId('toggle-crackle').addEventListener('click', () => {
      this.tv.send({ type: CAST_MESSAGE.TOGGLE_CRACKLE, route: route.value });
    });
    Object.values(NEEDLE_PLACE).forEach((place) => {
      byId(`needle-${place}`).addEventListener('click', () => {
        this.tv.send({ type: CAST_MESSAGE.NEEDLE, place, route: route.value });
      });
    });
    byId('copy-log').addEventListener('click', () => navigator.clipboard.writeText(this.log.textContent));
    this.showSignIn(byId('sign-in'));
    this.status.textContent = this.appIdField.value === '' ? 'Save an application ID first.' : 'Looking for a TV…';
  }

  /** Google's script has loaded, or says it cannot run here. */
  castScriptLoaded(isAvailable) {
    if (!isAvailable) {
      this.status.textContent = 'This browser cannot cast. Use Chrome.';
    } else if (this.appIdField.value !== '') {
      this.tv.open();
    }
  }

  showSignIn(place) {
    if (this.auth.isSignedIn()) {
      place.textContent = 'Signed in, through Vinyl on this address.';
      return;
    }
    const link = document.createElement('a');
    link.href = '../app.html';
    link.textContent = 'Sign in to Vinyl';
    place.replaceChildren(link, ', then come back and reload this page.');
  }

  /** Keep the ID and reload: Google's script takes the ID once per page. */
  saveAppId() {
    localStorage.setItem(CastSenderPage.KEYS.appId, this.appIdField.value.trim().toUpperCase());
    window.location.reload();
  }

  show({ available, connected }) {
    this.castButton.hidden = !available;
    this.castButton.classList.toggle('active', connected);
    if (connected) {
      this.status.textContent = 'Connected. Press again for Chrome\'s stop button.';
    } else {
      this.status.textContent = available ? 'Press to choose a TV.' : 'No TV found that may open this page.';
    }
  }

  playAlbum() {
    const match = /album[/:]([A-Za-z0-9]{22})/.exec(this.albumField.value);
    if (match === null) {
      this.write('Paste an album link in step 3, then press "Start the album".');
      return;
    }
    this.tv.send({ type: CAST_MESSAGE.START, albumId: match[1] });
  }

  async answer(message) {
    if (message.type === CAST_MESSAGE.LOG) {
      message.lines.forEach((line) => this.write(`TV  ${line}`));
    } else if (message.type === CAST_MESSAGE.NEED_TOKEN) {
      const token = await this.auth.getAccessToken();
      this.write(token === null ? 'The TV asked for the sign-in, but you are signed out.' : 'Sent the TV the sign-in.');
      this.tv.send({ type: CAST_MESSAGE.TOKEN, token });
    }
  }

  write(text) {
    this.log.textContent += `${new Date().toLocaleTimeString()}  ${text}\n`;
    this.log.scrollTop = this.log.scrollHeight;
  }
}

const page = new CastSenderPage(CAST_SETTINGS, new SpotifyAuthenticator({
  clientId: VINYL_CONFIG.spotifyClientId,
  redirectUri: SpotifyAuthenticator.pageUrl(`../${VINYL_CONFIG.redirectPage}`, window.location.href),
  scopes: VINYL_CONFIG.spotifyScopes,
  refreshMarginSeconds: VINYL_CONFIG.tokenRefreshMarginSeconds,
}));
window.__onGCastApiAvailable = (isAvailable) => page.castScriptLoaded(isAvailable);
