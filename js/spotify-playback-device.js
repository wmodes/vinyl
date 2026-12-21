/**
 * SpotifyPlaybackDevice: this page as a Spotify player, through the Web Playback SDK.
 *
 * Wraps one SDK player: connects it (and notices when it never becomes ready), hands out its
 * state reports with the SDK's duplicates dropped, reports its errors, and runs its commands.
 * A command that fails is logged as a warning and reported as false; it never throws.
 *
 * The SDK needs Spotify Premium and a token with the "streaming" scope, and must be connected
 * from a click, so the browser lets it play sound.
 *
 * Usable in the browser as a plain script (defines the global SpotifyPlaybackDevice) and in
 * Node for tests (module.exports). Needs the global ValueCheck.
 */
class SpotifyPlaybackDevice {
  /** SDK events that report an error, passed to onError() listeners by name. */
  static ERROR_EVENTS = Object.freeze([
    'initialization_error', // the browser cannot play (for example, no DRM support)
    'authentication_error', // the token was refused (for example, missing "streaming" scope)
    'account_error',        // the account is not Premium
    'playback_error',       // a track could not be played
    'autoplay_failed',      // the browser blocked sound until the next click
  ]);

  /**
   * @param {object} options
   * @param {Function} options.PlayerClass The SDK's Spotify.Player, injectable for tests.
   * @param {string} options.name The name shown in Spotify's device list.
   * @param {number} options.volume Starting volume, from 0 to 1.
   * @param {Function} options.getAccessToken Returns a promise of a token, or of null.
   * @param {number} options.readyTimeoutMs How long connect() waits for the player to be ready.
   * @param {Function} [options.schedule] setTimeout, injectable for tests.
   * @param {Function} [options.cancel] clearTimeout, injectable for tests.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({
    PlayerClass,
    name,
    volume,
    getAccessToken,
    readyTimeoutMs,
    schedule = (fn, ms) => setTimeout(fn, ms),
    cancel = (id) => clearTimeout(id),
    strict = false,
  }) {
    this.PlayerClass = PlayerClass;
    this.name = ValueCheck.text(name, { name: 'SpotifyPlaybackDevice name', fallback: 'Spotify Vinyl', strict });
    this.volume = ValueCheck.number(volume, { name: 'SpotifyPlaybackDevice volume', min: 0, max: 1, fallback: 0.5, strict });
    this.getAccessToken = ValueCheck.func(getAccessToken, {
      name: 'SpotifyPlaybackDevice getAccessToken', fallback: async () => null, strict,
    });
    this.readyTimeoutMs = ValueCheck.wholeNumber(readyTimeoutMs, {
      name: 'SpotifyPlaybackDevice readyTimeoutMs', min: 1, max: 120000, fallback: 15000, strict,
    });
    this.schedule = schedule;
    this.cancel = cancel;
    this.player = null;
    this.deviceId = null;
    this.stateListeners = [];
    this.errorListeners = [];
    this.lastStateKey = undefined;
  }

  /**
   * Create the SDK player and connect it. Call from a click.
   *
   * @returns {Promise<string|null>} The device ID, or null when the player did not become ready
   *   in time or the SDK refused to connect.
   */
  async connect() {
    if (this.player !== null) {
      return this.deviceId;
    }
    this.player = new this.PlayerClass({
      name: this.name,
      volume: this.volume,
      getOAuthToken: (callback) => {
        this.getAccessToken().then((token) => {
          if (token !== null) {
            callback(token);
          }
        });
      },
    });
    // Browsers only allow sound after a click; this tells the SDK the click happened.
    this.player.activateElement();
    this.listenToPlayer();
    const ready = new Promise((resolve) => {
      this.player.addListener('ready', ({ device_id: deviceId }) => resolve(deviceId));
    });
    let timer = null;
    const timeout = new Promise((resolve) => {
      timer = this.schedule(() => resolve(null), this.readyTimeoutMs);
    });
    const accepted = await this.player.connect().catch(() => false);
    if (!accepted) {
      this.cancel(timer);
      console.warn('SpotifyPlaybackDevice: the SDK refused to connect.');
      return null;
    }
    const deviceId = await Promise.race([ready, timeout]);
    this.cancel(timer);
    if (deviceId === null) {
      console.warn('SpotifyPlaybackDevice: the player did not become ready in time.');
    }
    this.deviceId = deviceId;
    return deviceId;
  }

  /** Attach the SDK listeners this class turns into its own reports. */
  listenToPlayer() {
    this.player.addListener('not_ready', () => {
      this.deviceId = null;
    });
    for (const kind of SpotifyPlaybackDevice.ERROR_EVENTS) {
      this.player.addListener(kind, (detail) => {
        const message = detail && detail.message ? detail.message : '';
        this.errorListeners.forEach((listener) => listener(kind, message));
      });
    }
    this.player.addListener('player_state_changed', (state) => this.reportState(state));
  }

  /**
   * Pass a state report on to the listeners, unless it repeats the last one. The SDK sends most
   * reports twice; a repeat has the same track, the same paused flag and the same position.
   *
   * @param {object|null} state The SDK's state, or null when playback moved to another device.
   */
  reportState(state) {
    const key = SpotifyPlaybackDevice.stateKey(state);
    if (key === this.lastStateKey) {
      return;
    }
    this.lastStateKey = key;
    this.stateListeners.slice().forEach((listener) => listener(state));
  }

  /**
   * What makes a state report new.
   *
   * @param {object|null} state
   * @returns {string}
   */
  static stateKey(state) {
    if (state === null || !state.track_window || !state.track_window.current_track) {
      return 'none';
    }
    return `${state.track_window.current_track.uri}|${state.paused}|${state.position}`;
  }

  /**
   * Listen to state reports.
   *
   * @param {Function} listener Called with each new state (or null).
   * @returns {Function} Call it to stop listening.
   */
  onStateChange(listener) {
    this.stateListeners.push(listener);
    return () => {
      this.stateListeners = this.stateListeners.filter((l) => l !== listener);
    };
  }

  /**
   * Listen to the SDK's errors.
   *
   * @param {Function} listener Called with (kind, message); kind is one of ERROR_EVENTS.
   * @returns {Function} Call it to stop listening.
   */
  onError(listener) {
    this.errorListeners.push(listener);
    return () => {
      this.errorListeners = this.errorListeners.filter((l) => l !== listener);
    };
  }

  /**
   * The player's state now.
   *
   * @returns {Promise<object|null>} Null when not connected or not playing here.
   */
  async currentState() {
    if (this.player === null) {
      return null;
    }
    return this.player.getCurrentState();
  }

  /**
   * The first state that passes a test: the current one if it does, otherwise the next report
   * that does.
   *
   * @param {Function} test Takes a state (or null), returns whether it is the one wanted.
   * @param {number} timeoutMs Give up after this long.
   * @returns {Promise<object|null>} The state, or null on timeout.
   */
  async waitForState(test, timeoutMs) {
    const current = await this.currentState();
    if (test(current)) {
      return current;
    }
    return new Promise((resolve) => {
      let stopListening = () => {};
      const timer = this.schedule(() => finish(null), timeoutMs);
      const finish = (result) => {
        this.cancel(timer);
        stopListening();
        resolve(result);
      };
      stopListening = this.onStateChange((state) => {
        if (test(state)) {
          finish(state);
        }
      });
    });
  }

  /** @returns {Promise<boolean>} Whether the pause was sent. */
  async pause() {
    return this.command('pause', () => this.player.pause());
  }

  /** @returns {Promise<boolean>} Whether the resume was sent. */
  async resume() {
    return this.command('resume', () => this.player.resume());
  }

  /** @returns {Promise<boolean>} Whether the skip was sent. */
  async nextTrack() {
    return this.command('next track', () => this.player.nextTrack());
  }

  /**
   * @param {number} volume From 0 to 1.
   * @returns {Promise<boolean>} Whether the change was sent.
   */
  async setVolume(volume) {
    const checked = ValueCheck.number(volume, {
      name: 'SpotifyPlaybackDevice setVolume', min: 0, max: 1, fallback: this.volume,
    });
    return this.command('set volume', () => this.player.setVolume(checked));
  }

  /**
   * Run one SDK command, if connected; log a failure instead of throwing.
   *
   * @param {string} label What the command is, for the warning.
   * @param {Function} send Returns a promise.
   * @returns {Promise<boolean>}
   */
  async command(label, send) {
    if (this.player === null) {
      console.warn(`SpotifyPlaybackDevice ${label}: not connected.`);
      return false;
    }
    try {
      await send();
      return true;
    } catch (err) {
      console.warn(`SpotifyPlaybackDevice ${label} failed.`);
      return false;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SpotifyPlaybackDevice;
}
