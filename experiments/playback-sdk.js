/**
 * Experiment: the Spotify Web Playback SDK on the Personal tier.
 *
 * Questions this page answers:
 *   1. Does the SDK connect for this app at all? (A 2026 forum report says connect() can hang
 *      for Development Mode apps.) The log shows which events fire, and a timeout catches a hang.
 *   2. Can we start a whole album as one context (no track-by-track chaining)?
 *   3. How precise is the reported position? While playing, the page compares each position
 *      the player reports with the position expected from the clock, and keeps the worst
 *      difference ("drift"). Small drift means sound effects can be timed to the music.
 *      Each track's worst drift, and the album's, are written to the log.
 *   4. Can the album play in order and stop at its end? Spotify's Autoplay plays similar music
 *      after an album and has no switch in the Web API, so the page stops playback itself.
 *   5. Can we turn shuffle and repeat off for the album, then put the listener's own settings
 *      back afterwards?
 *
 * A standalone snapshot: it uses the app's real config.js and SpotifyAuthenticator, and
 * changes nothing in the app.
 */

/**
 * Settings for this experiment only. The app's settings (client ID, token refresh) come from
 * js/config.js.
 */
const PROBE_SETTINGS = {
  // Permissions asked for at sign-in. "streaming" is what the SDK needs; the playback-state
  // scopes let the page start an album and read the player. Fewer scopes ask less of the visitor.
  scopes: 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state',

  // The name this player shows in Spotify's device list ("Spotify Connect").
  playerName: 'Spotify Vinyl (SDK test)',

  // How long to wait for the player to become ready before calling it a hang. Higher waits
  // longer on slow networks; lower reports a hang sooner. From 1 to 120.
  connectTimeoutSeconds: 15,

  // How often the "Now playing" readout asks the player for its state. Lower measures drift
  // more finely and costs more CPU. From 50 to 5000.
  statePollMilliseconds: 250,

  // Player volume at connect, in percent. From 0 to 100.
  startVolumePercent: 50,

  // How far the seek buttons jump. From 1 to 600.
  seekStepSeconds: 30,

  // How much the volume buttons change the volume, in percent. From 1 to 100.
  volumeStepPercent: 10,

  // Stop this long before the album's last track ends, so Spotify's Autoplay never starts.
  // Higher cuts more of the last track's tail; lower risks a moment of the next, unrelated track.
  // From 0 to 5000.
  albumEndLeadMilliseconds: 500,

  // Drift readings are skipped for this long after a track starts, a seek, or a resume: the
  // player reports 0:00 for about a second at each start, which is not drift. Higher skips more;
  // lower measures sooner but counts that start-up as drift. From 0 to 10000.
  driftSettleMilliseconds: 2000,

  // A jump bigger than this between two readings counts as a seek, not drift. Higher counts more
  // jumps as drift; lower may mistake real drift for a seek. From 100 to 60000.
  seekThresholdMilliseconds: 2000,

  // After putting the listener's shuffle and repeat back, wait this long for the player to report
  // them before calling the restore failed. Higher waits longer on slow networks. From 1 to 30.
  settingsConfirmSeconds: 3,
};

/**
 * Check the experiment's settings: a bad value falls back to its default, with a warning.
 *
 * @param {object} settings The raw settings above.
 * @returns {Readonly<object>} The checked settings.
 */
function checkProbeSettings(settings) {
  const defaults = {
    scopes: 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state',
    playerName: 'Spotify Vinyl (SDK test)',
    connectTimeoutSeconds: 15,
    statePollMilliseconds: 250,
    startVolumePercent: 50,
    seekStepSeconds: 30,
    volumeStepPercent: 10,
    albumEndLeadMilliseconds: 500,
    driftSettleMilliseconds: 2000,
    seekThresholdMilliseconds: 2000,
    settingsConfirmSeconds: 3,
  };
  const isText = (v) => typeof v === 'string' && v.trim() !== '';
  const isWholeIn = (lo, hi) => (v) => Number.isInteger(v) && v >= lo && v <= hi;
  const rules = {
    scopes: isText,
    playerName: isText,
    connectTimeoutSeconds: isWholeIn(1, 120),
    statePollMilliseconds: isWholeIn(50, 5000),
    startVolumePercent: isWholeIn(0, 100),
    seekStepSeconds: isWholeIn(1, 600),
    volumeStepPercent: isWholeIn(1, 100),
    albumEndLeadMilliseconds: isWholeIn(0, 5000),
    driftSettleMilliseconds: isWholeIn(0, 10000),
    seekThresholdMilliseconds: isWholeIn(100, 60000),
    settingsConfirmSeconds: isWholeIn(1, 30),
  };
  const checked = {};
  for (const [key, isValid] of Object.entries(rules)) {
    if (isValid(settings[key])) {
      checked[key] = settings[key];
    } else {
      console.warn(`Experiment setting ${key} is missing or invalid; using the default.`);
      checked[key] = defaults[key];
    }
  }
  return Object.freeze(checked);
}

/**
 * ProbeLog: writes timestamped lines to the page's log box and the console.
 * Times are seconds since the page loaded, so the order and spacing of events are easy to read.
 */
class ProbeLog {
  /**
   * @param {HTMLElement} element The box the lines go in.
   * @param {Function} [now] Returns the time in milliseconds, injectable for tests.
   */
  constructor(element, now = () => performance.now()) {
    this.element = element;
    this.now = now;
    this.lines = [];
  }

  /**
   * Add one line.
   *
   * @param {string} message
   */
  write(message) {
    const line = `${(this.now() / 1000).toFixed(3).padStart(8)}s  ${message}`;
    this.lines.push(line);
    console.log(line);
    this.element.textContent = this.lines.join('\n');
    this.element.scrollTop = this.element.scrollHeight;
  }

  /** @returns {string} The whole log, one line per entry. */
  text() {
    return this.lines.join('\n');
  }
}

/**
 * AlbumEndGuard: ends playback when the album is over.
 *
 * The album is over when its last track finishes: the guard pauses a set lead time before that
 * moment, re-timed on every state it is shown (pauses and seeks move the moment).
 * One rule keeps it over: whenever a track that is not on the album is playing, pause. Spotify
 * may ignore a pause sent while it loads the next track, so the pause is sent again with each
 * state until it holds. Playing an album track again makes the album live again.
 */
class AlbumEndGuard {
  /**
   * @param {object} options
   * @param {number} options.leadMs Pause this many milliseconds before the last track ends.
   * @param {Function} options.pause Pauses the player.
   * @param {Function} options.onEnd Called with the reason, as text, each time the album ends.
   * @param {Function} [options.schedule] setTimeout, injectable for tests.
   * @param {Function} [options.cancel] clearTimeout, injectable for tests.
   */
  constructor({ leadMs, pause, onEnd, schedule = (fn, ms) => setTimeout(fn, ms), cancel = (id) => clearTimeout(id) }) {
    this.leadMs = leadMs;
    this.pause = pause;
    this.onEnd = onEnd;
    this.schedule = schedule;
    this.cancel = cancel;
    this.albumUris = new Set();
    this.lastUri = null;
    this.timer = null;
    this.ended = false;
  }

  /**
   * Watch a new album.
   *
   * @param {string[]} trackUris The album's track URIs, in album order.
   */
  start(trackUris) {
    this.cancelTimer();
    this.albumUris = new Set(trackUris);
    this.lastUri = trackUris.length > 0 ? trackUris[trackUris.length - 1] : null;
    this.ended = false;
  }

  /**
   * Look at the latest playback state: pause a stray track, or arm, re-time, or disarm the
   * end-of-album pause.
   *
   * @param {object|null} state The SDK's playback state.
   */
  update(state) {
    if (this.albumUris.size === 0 || state === null || !state.track_window.current_track) {
      return;
    }
    const track = state.track_window.current_track;
    // Spotify may swap in another copy of a track for the listener's country ("relinking");
    // linked_from then holds the album's own URI.
    const uris = [track.uri, track.linked_from && track.linked_from.uri].filter(Boolean);
    this.cancelTimer();
    if (!uris.some((uri) => this.albumUris.has(uri))) {
      if (!state.paused) {
        this.end(`a track not on the album was playing ("${track.name}", reported ${state.position} ms in)`);
      }
      return;
    }
    if (state.paused) {
      return;
    }
    this.ended = false;
    if (uris.includes(this.lastUri)) {
      const waitMs = Math.max(0, state.duration - state.position - this.leadMs);
      this.timer = this.schedule(() => {
        this.timer = null;
        this.end('the last track ended');
      }, waitMs);
    }
  }

  /**
   * Pause, and report the end the first time.
   *
   * @param {string} reason
   */
  end(reason) {
    this.pause();
    if (!this.ended) {
      this.ended = true;
      this.onEnd(reason);
    }
  }

  /** Disarm the pending pause, if any. */
  cancelTimer() {
    if (this.timer !== null) {
      this.cancel(this.timer);
      this.timer = null;
    }
  }
}

/**
 * PlaybackSdkProber: drives one Web Playback SDK player and records how it behaves.
 */
class PlaybackSdkProber {
  /** Spotify's Web API root. */
  static API_URL = 'https://api.spotify.com/v1';

  /**
   * @param {object} options
   * @param {SpotifyAuthenticator} options.auth Supplies access tokens.
   * @param {Readonly<object>} options.settings The checked experiment settings.
   * @param {ProbeLog} options.log Where events are written.
   * @param {Function} options.showReadout Shows a multi-line "now playing" text.
   * @param {Function} [options.now] Returns the time in milliseconds, injectable for tests.
   */
  constructor({ auth, settings, log, showReadout, now = () => performance.now() }) {
    this.auth = auth;
    this.settings = settings;
    this.log = log;
    this.showReadout = showReadout;
    this.now = now;
    this.player = null;
    this.deviceId = null;
    this.lastTrackUri = null;
    this.lastSample = null;   // {position, wallMs, paused, trackUri}: the last state the readout saw
    this.settleUntilMs = 0;   // drift readings before this time are skipped
    this.trackWorstDrift = PlaybackSdkProber.noDrift();
    this.albumWorstDrift = PlaybackSdkProber.noDrift();
    this.pollTimer = null;
    this.savedSettings = null; // {shuffle, repeat, source}: the listener's own, to put back
    this.lastToken = null;     // for the restore when the page closes, which cannot wait for a refresh
    this.albumGuard = new AlbumEndGuard({
      leadMs: settings.albumEndLeadMilliseconds,
      pause: () => { this.call('pause at album end', () => this.player.pause()); },
      onEnd: (reason) => { this.endAlbum(reason); },
    });
  }

  /** The SDK reports repeat as a number; the Web API names it. Index = the SDK's number. */
  static REPEAT_NAMES = Object.freeze(['off', 'context', 'track']);

  /** @returns {{ms: number, atPosition: number}} An empty worst-drift record. */
  static noDrift() {
    return { ms: 0, atPosition: 0 };
  }

  /**
   * Create the player and connect it. Must be called from a click, so the browser lets it play
   * sound. Logs which SDK events fire; logs a hang if "ready" does not arrive in time.
   *
   * @returns {Promise<void>}
   */
  async connect() {
    if (typeof Spotify === 'undefined' || !Spotify.Player) {
      this.log.write('The SDK script has not loaded (yet). Wait a moment, or check the network tab.');
      return;
    }
    if (this.player !== null) {
      this.log.write('Already connected; reload the page to start over.');
      return;
    }
    this.player = new Spotify.Player({
      name: this.settings.playerName,
      volume: this.settings.startVolumePercent / 100,
      getOAuthToken: (callback) => {
        this.log.write('SDK asked for a token (getOAuthToken).');
        this.auth.getAccessToken().then((token) => {
          if (token === null) {
            this.log.write('No token: sign in first.');
            return;
          }
          callback(token);
        });
      },
    });
    // Browsers only allow sound after a click; this tells the SDK the click happened.
    this.player.activateElement();
    this.listen();

    const ready = new Promise((resolve) => this.player.addListener('ready', resolve));
    const timeout = new Promise((resolve) => {
      setTimeout(() => resolve('timeout'), this.settings.connectTimeoutSeconds * 1000);
    });
    this.log.write('Calling connect()...');
    const connectStarted = this.now();
    this.player.connect().then((accepted) => {
      this.log.write(`connect() resolved: ${accepted} after ${Math.round(this.now() - connectStarted)} ms.`);
    });
    const outcome = await Promise.race([ready, timeout]);
    if (outcome === 'timeout') {
      this.log.write(`RESULT: no "ready" event within ${this.settings.connectTimeoutSeconds} s. The SDK hangs for this app.`);
    }
  }

  /** Attach the SDK's event listeners, each writing to the log. */
  listen() {
    this.player.addListener('ready', ({ device_id: deviceId }) => {
      this.deviceId = deviceId;
      this.log.write(`RESULT: ready. Device ID ${deviceId}.`);
      this.startPolling();
    });
    this.player.addListener('not_ready', ({ device_id: deviceId }) => {
      this.log.write(`not_ready: device ${deviceId} went offline.`);
    });
    for (const name of ['initialization_error', 'authentication_error', 'account_error', 'playback_error']) {
      this.player.addListener(name, ({ message }) => {
        this.log.write(`${name}: ${message}`);
      });
    }
    this.player.addListener('autoplay_failed', () => {
      this.log.write('autoplay_failed: the browser blocked sound. Click Resume.');
    });
    this.player.addListener('player_state_changed', (state) => this.onStateChanged(state));
  }

  /**
   * Log each state change the SDK pushes: pauses, seeks, and track changes.
   *
   * @param {object|null} state The SDK's playback state, or null when playback moved elsewhere.
   */
  onStateChanged(state) {
    if (state === null) {
      this.log.write('player_state_changed: null (playback is not on this device).');
      return;
    }
    const track = state.track_window.current_track;
    const where = `${PlaybackSdkProber.formatMs(state.position)} / ${PlaybackSdkProber.formatMs(state.duration)}`;
    if (track && track.uri !== this.lastTrackUri) {
      if (this.lastTrackUri !== null) {
        this.logDrift('previous track', this.trackWorstDrift);
      }
      this.lastTrackUri = track.uri;
      this.trackWorstDrift = PlaybackSdkProber.noDrift();
      const repeat = PlaybackSdkProber.REPEAT_NAMES[state.repeat_mode] || state.repeat_mode;
      this.log.write(`TRACK: "${track.name}" (${where}, ${state.paused ? 'paused' : 'playing'}; `
        + `shuffle ${state.shuffle ? 'on' : 'off'}, repeat ${repeat}; `
        + `context ${state.context && state.context.uri ? state.context.uri : 'none'})`);
    } else {
      this.log.write(`state: ${state.paused ? 'paused' : 'playing'} at ${where}`);
    }
    this.albumGuard.update(state);
  }

  /**
   * Write a worst-drift record to the log.
   *
   * @param {string} label What it covers.
   * @param {{ms: number, atPosition: number}} drift
   */
  logDrift(label, drift) {
    this.log.write(`DRIFT: worst on ${label} ${Math.round(drift.ms)} ms `
      + `(at ${PlaybackSdkProber.formatMs(drift.atPosition)}).`);
  }

  /** Ask the player for its state on a timer, update the readout, and measure drift. */
  startPolling() {
    clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => this.sample(), this.settings.statePollMilliseconds);
  }

  /**
   * One reading. While the same track keeps playing, the reported position should advance by
   * exactly the time passed; the difference is the drift.
   *
   * @returns {Promise<void>}
   */
  async sample() {
    const state = await this.player.getCurrentState();
    const wallMs = this.now();
    if (state === null) {
      this.showReadout('Not playing on this device.');
      this.lastSample = null;
      return;
    }
    const track = state.track_window.current_track;
    const trackUri = track ? track.uri : null;
    const previous = this.lastSample;
    let driftText = '';
    const settle = this.settings.driftSettleMilliseconds;
    if (previous && !previous.paused && !state.paused && previous.trackUri === trackUri) {
      const expected = previous.position + (wallMs - previous.wallMs);
      const drift = state.position - expected;
      if (Math.abs(drift) >= this.settings.seekThresholdMilliseconds) {
        this.settleUntilMs = wallMs + settle;   // a seek
        driftText = '(seek; settling)';
      } else if (wallMs < this.settleUntilMs) {
        driftText = `${Math.round(drift)} ms (settling, not counted)`;
      } else {
        for (const record of [this.trackWorstDrift, this.albumWorstDrift]) {
          if (Math.abs(drift) > record.ms) {
            record.ms = Math.abs(drift);
            record.atPosition = state.position;
          }
        }
        driftText = `${Math.round(drift)} ms`;
      }
    } else if (!state.paused) {
      this.settleUntilMs = wallMs + settle;     // a track start, a resume, or the first reading
      driftText = '(starting; settling)';
    }
    this.lastSample = { position: state.position, wallMs, paused: state.paused, trackUri };
    this.albumGuard.update(state);
    this.showReadout([
      `Track:     ${track ? track.name : '?'}`,
      `Album:     ${track ? track.album.name : '?'}`,
      `Position:  ${PlaybackSdkProber.formatMs(state.position)} / ${PlaybackSdkProber.formatMs(state.duration)}`,
      `State:     ${state.paused ? 'paused' : 'playing'}`,
      `Drift:     ${driftText || '(needs two readings while playing)'}`,
      `Worst:     ${Math.round(this.trackWorstDrift.ms)} ms this track, ${Math.round(this.albumWorstDrift.ms)} ms this album`,
      `Next up:   ${state.track_window.next_tracks.map((t) => t.name).join(', ') || '(none)'}`,
    ].join('\n'));
  }

  /**
   * Play a whole album, in order, on this player: read the listener's shuffle and repeat, make
   * this player the active one, turn shuffle and repeat off, then start at track 1.
   *
   * @param {string} albumRef An album link, URI, or ID.
   * @returns {Promise<void>}
   */
  async playAlbum(albumRef) {
    const albumId = PlaybackSdkProber.albumIdFrom(albumRef);
    if (albumId === null) {
      this.log.write(`That is not an album link, URI, or ID: "${String(albumRef).trim()}"`);
      return;
    }
    if (this.deviceId === null) {
      this.log.write('Connect the player first.');
      return;
    }
    const trackUris = await this.fetchAlbumTrackUris(albumId);
    if (trackUris.length === 0) {
      this.log.write('Could not read the album\'s tracks.');
      return;
    }
    this.log.write(`Album ${albumId}: ${trackUris.length} tracks.`);
    const device = encodeURIComponent(this.deviceId);

    // Keep the first saved settings until they are put back, even across several albums.
    if (this.savedSettings === null) {
      const current = await this.api('GET', '/me/player');
      if (current) {
        this.savedSettings = {
          shuffle: current.shuffle_state,
          repeat: current.repeat_state,
          source: `"${current.device ? current.device.name : 'the active player'}"`,
        };
      }
    }
    await this.api('PUT', '/me/player', { device_ids: [this.deviceId], play: false });
    if (this.savedSettings === null) {
      // Nothing was playing elsewhere: read what this player inherited instead. Right after the
      // takeover the player may not know yet, so wait for its first report.
      const state = (await this.player.getCurrentState())
        || await this.nextState(this.settings.connectTimeoutSeconds * 1000);
      if (state) {
        this.savedSettings = {
          shuffle: state.shuffle,
          repeat: PlaybackSdkProber.REPEAT_NAMES[state.repeat_mode] || 'off',
          source: 'this player after taking over',
        };
      }
    }
    this.log.write(this.savedSettings
      ? `SETTINGS: saved shuffle ${this.savedSettings.shuffle ? 'on' : 'off'}, repeat ${this.savedSettings.repeat} (from ${this.savedSettings.source}).`
      : 'SETTINGS: no shuffle or repeat to save (nothing was playing).');

    await this.api('PUT', `/me/player/shuffle?state=false&device_id=${device}`);
    await this.api('PUT', `/me/player/repeat?state=off&device_id=${device}`);

    this.trackWorstDrift = PlaybackSdkProber.noDrift();
    this.albumWorstDrift = PlaybackSdkProber.noDrift();
    this.lastTrackUri = null;
    this.albumGuard.start(trackUris);
    this.log.write(`Starting album ${albumId} at track 1...`);
    await this.api('PUT', `/me/player/play?device_id=${device}`, {
      context_uri: `spotify:album:${albumId}`,
      offset: { position: 0 },
      position_ms: 0,
    });
  }

  /**
   * The player's next non-empty state report.
   *
   * @param {number} timeoutMs Give up after this long.
   * @returns {Promise<object|null>} The state, or null on timeout.
   */
  nextState(timeoutMs) {
    return this.waitForState((state) => state !== null, timeoutMs);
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
    const current = await this.player.getCurrentState();
    if (test(current)) {
      return current;
    }
    return new Promise((resolve) => {
      const listener = (state) => {
        if (test(state)) {
          finish(state);
        }
      };
      const timer = setTimeout(() => finish(null), timeoutMs);
      const finish = (result) => {
        clearTimeout(timer);
        this.player.removeListener('player_state_changed', listener);
        resolve(result);
      };
      this.player.addListener('player_state_changed', listener);
    });
  }

  /**
   * The album's track URIs in album order, following Spotify's pages.
   *
   * @param {string} albumId
   * @returns {Promise<string[]>} Empty on failure.
   */
  async fetchAlbumTrackUris(albumId) {
    const uris = [];
    let path = `/albums/${albumId}/tracks?limit=50`;
    while (path) {
      const page = await this.api('GET', path);
      if (!page) {
        return [];
      }
      uris.push(...page.items.map((item) => item.uri));
      path = page.next ? page.next.replace(PlaybackSdkProber.API_URL, '') : null;
    }
    return uris;
  }

  /**
   * The album is over (the guard has paused): log where it stopped and the drift, and put the listener's
   * settings back.
   *
   * @param {string} reason Why it ended, from AlbumEndGuard.
   * @returns {Promise<void>}
   */
  async endAlbum(reason) {
    const state = await this.player.getCurrentState();
    if (state) {
      const track = state.track_window.current_track;
      this.log.write(`ALBUM END: ${reason}. Stopped at ${PlaybackSdkProber.formatMs(state.position)} `
        + `of "${track.name}", ${PlaybackSdkProber.formatMs(state.duration - state.position)} before its end.`);
    } else {
      this.log.write(`ALBUM END: ${reason}.`);
    }
    this.logDrift('last track', this.trackWorstDrift);
    this.logDrift('the album', this.albumWorstDrift);
    await this.restoreListenerSettings();
  }

  /**
   * Put back the shuffle and repeat that were saved before the album started.
   *
   * @returns {Promise<void>}
   */
  async restoreListenerSettings() {
    if (this.savedSettings === null) {
      return;
    }
    const { shuffle, repeat } = this.savedSettings;
    const wanted = `shuffle ${shuffle ? 'on' : 'off'}, repeat ${repeat}`;
    const device = encodeURIComponent(this.deviceId);
    await this.api('PUT', `/me/player/shuffle?state=${shuffle}&device_id=${device}`);
    await this.api('PUT', `/me/player/repeat?state=${repeat}&device_id=${device}`);
    // Spotify answers OK even when it does not apply the change, so check what the player reports.
    const applied = (state) => state !== null && state.shuffle === shuffle
      && PlaybackSdkProber.REPEAT_NAMES[state.repeat_mode] === repeat;
    const state = await this.waitForState(applied, this.settings.settingsConfirmSeconds * 1000);
    if (state !== null) {
      this.savedSettings = null;
      this.log.write(`SETTINGS: put back ${wanted} (confirmed by the player).`);
    } else {
      // Keep them saved: the next album end, or closing the page, tries again.
      const now = await this.player.getCurrentState();
      const reported = now
        ? `shuffle ${now.shuffle ? 'on' : 'off'}, repeat ${PlaybackSdkProber.REPEAT_NAMES[now.repeat_mode]}`
        : 'nothing';
      this.log.write(`SETTINGS: asked for ${wanted}, but the player reports ${reported}. `
        + 'Will try again at the next album end.');
    }
  }

  /**
   * The page is closing mid-album: put the listener's settings back without waiting.
   * keepalive lets the requests finish after the page is gone; there is no log to see them.
   * Best effort: one run suggests Spotify does not apply them (shuffle stayed off).
   */
  restoreListenerSettingsOnLeave() {
    if (this.savedSettings === null || this.lastToken === null) {
      return;
    }
    const { shuffle, repeat } = this.savedSettings;
    const device = encodeURIComponent(this.deviceId);
    const headers = { Authorization: `Bearer ${this.lastToken}` };
    for (const path of [`/me/player/shuffle?state=${shuffle}&device_id=${device}`,
      `/me/player/repeat?state=${repeat}&device_id=${device}`]) {
      fetch(PlaybackSdkProber.API_URL + path, { method: 'PUT', headers, keepalive: true });
    }
    this.savedSettings = null;
  }

  /** @returns {Promise<void>} */
  async pause() { await this.call('pause', () => this.player.pause()); }

  /** @returns {Promise<void>} */
  async resume() { await this.call('resume', () => this.player.resume()); }

  /** @returns {Promise<void>} */
  async previousTrack() { await this.call('previous track', () => this.player.previousTrack()); }

  /** @returns {Promise<void>} */
  async nextTrack() { await this.call('next track', () => this.player.nextTrack()); }

  /**
   * Jump forward (positive) or back (negative) by the seek step.
   *
   * @param {number} direction +1 or -1.
   * @returns {Promise<void>}
   */
  async seekBy(direction) {
    await this.call(`seek ${direction > 0 ? 'forward' : 'back'}`, async () => {
      const state = await this.player.getCurrentState();
      if (state === null) {
        return;
      }
      const target = Math.max(0, state.position + direction * this.settings.seekStepSeconds * 1000);
      await this.player.seek(target);
    });
  }

  /**
   * Change the volume by the volume step.
   *
   * @param {number} direction +1 or -1.
   * @returns {Promise<void>}
   */
  async changeVolume(direction) {
    await this.call('volume', async () => {
      const current = await this.player.getVolume();
      const next = Math.min(1, Math.max(0, current + direction * this.settings.volumeStepPercent / 100));
      await this.player.setVolume(next);
      this.log.write(`volume: ${Math.round(next * 100)}%`);
    });
  }

  /** Log the account's plan: the SDK needs Premium. @returns {Promise<void>} */
  async checkAccount() {
    const me = await this.api('GET', '/me');
    if (me) {
      this.log.write(`Account: ${me.display_name || me.id}, plan "${me.product}", country ${me.country}.`);
    }
  }

  /**
   * Run one player command, after checking there is a player, and log a failure.
   *
   * @param {string} label What the command is, for the log.
   * @param {Function} command Returns a promise.
   * @returns {Promise<void>}
   */
  async call(label, command) {
    if (this.player === null) {
      this.log.write('Connect the player first.');
      return;
    }
    try {
      await command();
    } catch (err) {
      this.log.write(`${label} failed: ${err.message}`);
    }
  }

  /**
   * Call the Web API and log the outcome.
   *
   * @param {string} method HTTP method.
   * @param {string} path Path under the API root, with any query.
   * @param {object} [body] JSON body.
   * @returns {Promise<object|null>} The parsed response, or null (empty body or failure).
   */
  async api(method, path, body) {
    const token = await this.auth.getAccessToken();
    if (token === null) {
      this.log.write('Not signed in: press "Sign in with playback permission".');
      return null;
    }
    this.lastToken = token;
    const response = await fetch(PlaybackSdkProber.API_URL + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    if (!response.ok) {
      this.log.write(`${method} ${path.split('?')[0]} failed: ${response.status} ${text}`);
      return null;
    }
    this.log.write(`${method} ${path.split('?')[0]}: ${response.status}`);
    if (!text) {
      return null;
    }
    // Some player commands answer with text that is not JSON (their docs say no body at all).
    try {
      return JSON.parse(text);
    } catch (err) {
      this.log.write(`  (reply was not JSON: "${text.slice(0, 80)}")`);
      return null;
    }
  }

  /**
   * The album ID in a Spotify album link, URI, or bare ID.
   *
   * @param {string} ref
   * @returns {string|null}
   */
  static albumIdFrom(ref) {
    const text = String(ref).trim();
    const match = text.match(/album[:/]([A-Za-z0-9]{22})/) || text.match(/^([A-Za-z0-9]{22})$/);
    return match ? match[1] : null;
  }

  /**
   * Milliseconds as m:ss.mmm.
   *
   * @param {number} ms
   * @returns {string}
   */
  static formatMs(ms) {
    const minutes = Math.floor(ms / 60000);
    const seconds = ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
    return `${minutes}:${seconds}`;
  }
}

//
// Wiring: build the parts from the settings and connect the buttons.
//

const probeSettings = checkProbeSettings(PROBE_SETTINGS);
const log = new ProbeLog(document.getElementById('log'));
const auth = new SpotifyAuthenticator({
  clientId: VINYL_CONFIG.spotifyClientId,
  scopes: probeSettings.scopes,
  // Spotify returns here after sign-in; this page's address must be a registered redirect URI.
  redirectUri: SpotifyAuthenticator.pageUrl('playback-sdk.html', window.location.href),
  refreshMarginSeconds: VINYL_CONFIG.tokenRefreshMarginSeconds,
});
const prober = new PlaybackSdkProber({
  auth,
  settings: probeSettings,
  log,
  showReadout: (text) => { document.getElementById('readout').textContent = text; },
});

// The SDK calls this when its script has loaded; it must exist before the script runs.
window.onSpotifyWebPlaybackSDKReady = () => log.write('SDK script loaded.');

// Finish a sign-in if Spotify just sent us back, then tidy the address bar.
(async () => {
  const result = await auth.completeLogin(window.location.href);
  if (result !== SpotifyAuthenticator.LOGIN.NONE) {
    window.history.replaceState(null, '', auth.redirectUri);
    log.write(`Sign-in: ${result}.`);
  }
  log.write(auth.isSignedIn() ? 'Signed in (tokens stored).' : 'Not signed in.');
})();

const on = (id, handler) => document.getElementById(id).addEventListener('click', handler);
on('sign-in', () => {
  // Sign in afresh, so the token carries this page's scopes.
  auth.signOut();
  auth.beginLogin();
});
on('check-account', () => prober.checkAccount());
on('connect', () => prober.connect());
on('play-album', () => {
  prober.playAlbum(document.getElementById('album').value)
    .catch((err) => log.write(`Starting the album failed: ${err.message}`));
});
on('pause', () => prober.pause());
on('resume', () => prober.resume());
on('seek-back', () => prober.seekBy(-1));
on('seek-forward', () => prober.seekBy(1));
on('previous', () => prober.previousTrack());
on('next', () => prober.nextTrack());
on('volume-down', () => prober.changeVolume(-1));
on('volume-up', () => prober.changeVolume(1));
// Closing the page mid-album: put the listener's shuffle and repeat back.
window.addEventListener('pagehide', () => prober.restoreListenerSettingsOnLeave());

on('copy-log', () => {
  navigator.clipboard.writeText(log.text())
    .then(() => log.write('(log copied)'))
    .catch(() => log.write('Could not copy; select the log text by hand.'));
});
