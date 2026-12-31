/**
 * Experiment: Vinyl on a TV, the TV's half. Answers three questions:
 *   1. Does Spotify's player connect and play on a Chromecast?
 *   2. Does our crackle play along with it?
 *   3. How smoothly does the TV turn a record?
 *
 * Uses the app's own SpotifyPlaybackDevice, SpotifyApiClient and SoundEffects. The crackle goes
 * through SoundEffects (Web Audio): as a second <audio> player it silenced the music. The sign-in
 * comes from the computer each time it is needed, and is never logged or stored.
 */

/* global cast, Spotify, CAST_SETTINGS, CAST_MESSAGE, SoundEffects, SpotifyApiClient, SpotifyPlaybackDevice */

/** Talks to the computer's page: messages, the log, and asking for the sign-in. */
class ComputerLink {
  /**
   * @param {object} options
   * @param {string} options.namespace The channel to talk over.
   * @param {number} options.tokenWaitMs How long to wait for the sign-in.
   * @param {Function} options.onMessage Called with each message that is not a sign-in.
   */
  constructor({ namespace, tokenWaitMs, onMessage }) {
    this.namespace = namespace;
    this.tokenWaitMs = tokenWaitMs;
    this.onMessage = onMessage;
    this.context = cast.framework.CastReceiverContext.getInstance();
    this.tokenWaiters = [];
    this.unsentLines = [];
    this.isHeard = false;   // whether the computer has spoken, so it can hear us
  }

  open() {
    this.context.addCustomMessageListener(this.namespace, ({ data }) => {
      this.isHeard = true;
      this.sendLines();
      if (data.type === CAST_MESSAGE.TOKEN) {
        this.tokenWaiters.splice(0).forEach((resolve) => resolve(data.token));
      } else {
        this.onMessage(data);
      }
    });
    const options = new cast.framework.CastReceiverOptions();
    options.customNamespaces = { [this.namespace]: cast.framework.system.MessageType.JSON };
    options.disableIdleTimeout = true;   // we never use Cast's own player, so it always looks idle
    options.skipPlayersLoad = true;
    this.context.start(options);
  }

  /** @param {object} message Sent to every connected computer. */
  send(message) {
    this.context.sendCustomMessage(this.namespace, undefined, message);
  }

  /** @param {string} line Kept until the computer has spoken, then sent. */
  log(line) {
    this.unsentLines.push(line);
    this.sendLines();
  }

  sendLines() {
    if (this.isHeard && this.unsentLines.length > 0) {
      this.send({ type: CAST_MESSAGE.LOG, lines: this.unsentLines.splice(0) });
    }
  }

  /** @returns {Promise<string|null>} Spotify's access token, or null when none came. */
  askForToken() {
    return new Promise((resolve) => {
      this.tokenWaiters.push(resolve);
      setTimeout(() => resolve(null), this.tokenWaitMs);
      this.send({ type: CAST_MESSAGE.NEED_TOKEN });
    });
  }
}

/** Knows when Spotify's script has loaded. Make it before that script's tag is reached. */
class SpotifyScript {
  /** @param {number} waitMs How long to wait for the script. */
  constructor(waitMs) {
    this.waitMs = waitMs;
    this.loaded = new Promise((resolve) => {
      window.onSpotifyWebPlaybackSDKReady = () => resolve(true);
    });
  }

  /** @returns {Promise<boolean>} True once it has loaded, or false when it does not in time. */
  whenLoaded() {
    return Promise.race([
      this.loaded,
      new Promise((resolve) => { setTimeout(() => resolve(false), this.waitMs); }),
    ]);
  }
}

/** The tests of what this TV can do. Each reports through `report`. */
class TvProber {
  /**
   * @param {object} options
   * @param {object} options.settings CAST_SETTINGS.
   * @param {SpotifyScript} options.spotifyScript
   * @param {Function} options.getAccessToken
   * @param {Function} options.report Called with a line of text.
   * @param {Function} options.conclude Called with the answer, for the top of the screen.
   */
  constructor({ settings, spotifyScript, getAccessToken, report, conclude }) {
    this.settings = settings;
    this.spotifyScript = spotifyScript;
    this.report = report;
    this.conclude = conclude;
    this.getAccessToken = getAccessToken;
    this.api = new SpotifyApiClient({ getAccessToken, strict: true });
    this.device = null;
    this.sounds = new SoundEffects({
      sounds: { crackle: [{ file: '../audio/crackle.wav', volumePercent: settings.crackleVolumePercent }] },
      AudioContextClass: window.AudioContext,
      volume: settings.musicVolumePercent / 100,
    });
  }

  /** What the TV's browser is, and whether it can play protected music at all. */
  async checkBrowser() {
    this.report(navigator.userAgent);
    this.report(`Screen ${window.innerWidth} x ${window.innerHeight}; secure page: ${window.isSecureContext}`);
    for (const contentType of ['audio/mp4; codecs="mp4a.40.2"', 'audio/webm; codecs="opus"']) {
      try {
        await navigator.requestMediaKeySystemAccess('com.widevine.alpha', [
          { initDataTypes: ['cenc', 'webm'], audioCapabilities: [{ contentType }] },
        ]);
        this.report(`Protected ${contentType}: yes`);
      } catch (error) {
        this.report(`Protected ${contentType}: no (${error.name})`);
      }
    }
  }

  /** Count drawn frames while the record turns. */
  countFrames() {
    const lengthMs = this.settings.frameCountSeconds * 1000;
    let startedAt = null;
    let frames = 0;
    const tick = (time) => {
      startedAt = startedAt === null ? time : startedAt;
      if (time - startedAt < lengthMs) {
        frames += 1;
        requestAnimationFrame(tick);
      } else {
        this.report(`Record: ${Math.round((frames * 1000) / (time - startedAt))} frames a second`);
      }
    };
    requestAnimationFrame(tick);
  }

  async startCrackle() {
    this.sounds.onSound((action) => this.report(`Crackle: ${action} (sound is ${this.sounds.audioContext().state})`));
    await this.sounds.load();
    this.sounds.unlock();
    this.sounds.startCrackle();
  }

  /** Turn the crackle on or off, leaving the music alone. */
  toggleCrackle() {
    this.sounds.setCrackleEnabled(!this.sounds.isCrackleEnabled());
    this.report(`Crackle: switched ${this.sounds.isCrackleEnabled() ? 'on' : 'off'}`);
  }

  /** Connect Spotify's player and play the album, reporting how far it gets. */
  async playAlbum(albumId) {
    this.conclude('Starting Spotify…');
    try {
      const deviceId = await this.connect();
      if (deviceId === null) {
        this.conclude('NO: Spotify\'s player did not start on this TV.');
        return;
      }
      this.report('Spotify: the player is ready');
      await this.api.playAlbum(albumId, deviceId);
      this.report('Spotify: accepted the album');
      const state = await this.device.waitForState(
        (s) => s !== null && !s.paused && !s.loading, this.settings.spotifyWaitSeconds * 1000,
      );
      if (state === null) {
        this.conclude('NO: Spotify took the album, but no music started.');
        return;
      }
      this.report(`Spotify: playing "${state.track_window.current_track.name}"`);
      await this.checkPosition();
    } catch (error) {
      this.report(`Spotify: ${error.message}`);
      this.conclude('NO: Spotify refused. See the log.');
    }
  }

  async connect() {
    if (!await this.spotifyScript.whenLoaded()) {
      this.report('Spotify: its script did not load');
      return null;
    }
    if (this.device === null) {
      this.device = new SpotifyPlaybackDevice({
        PlayerClass: Spotify.Player,
        name: this.settings.playerName,
        volume: this.settings.musicVolumePercent / 100,
        getAccessToken: this.getAccessToken,
        readyTimeoutMs: this.settings.spotifyWaitSeconds * 1000,
      });
      this.device.onError((kind, message) => this.report(`Spotify error: ${kind}: ${message}`));
    }
    return this.device.connect();
  }

  /** Whether the song's position moves: "playing" alone does not prove it. */
  async checkPosition() {
    const seconds = this.settings.positionCheckSeconds;
    const before = await this.device.currentState();
    await new Promise((resolve) => { setTimeout(resolve, seconds * 1000); });
    const after = await this.device.currentState();
    const movedMs = before && after ? after.position - before.position : 0;
    this.report(`Spotify: the song moved ${(movedMs / 1000).toFixed(1)} s in ${seconds} s`);
    this.conclude(movedMs > 0 ? 'Spotify says it is playing. Can you hear it?' : 'NO: the song is not moving.');
  }

  /** Pause or resume the music and the crackle together. */
  async setPaused(isPaused) {
    if (this.device === null) {
      return;
    }
    const isSent = await (isPaused ? this.device.pause() : this.device.resume());
    this.report(`${isPaused ? 'Pause' : 'Resume'}: ${isSent ? 'sent' : 'failed'}`);
    if (isPaused) {
      this.sounds.stopCrackle();
    } else {
      this.sounds.startCrackle();
    }
  }
}

/** The TV's page: puts the parts together and shows the log and the answer. */
class CastReceiverPage {
  constructor(settings) {
    this.logBox = document.getElementById('log');
    this.verdict = document.getElementById('verdict');
    this.link = new ComputerLink({
      namespace: settings.namespace,
      tokenWaitMs: settings.tokenWaitSeconds * 1000,
      onMessage: (message) => this.obey(message),
    });
    this.prober = new TvProber({
      settings,
      spotifyScript: new SpotifyScript(settings.spotifyWaitSeconds * 1000),
      getAccessToken: () => this.link.askForToken(),
      report: (line) => this.write(line),
      conclude: (text) => {
        this.verdict.textContent = text;
        this.write(`RESULT  ${text}`);
      },
    });
  }

  start() {
    window.addEventListener('error', (event) => this.write(`Page error: ${event.message}`));
    window.addEventListener('unhandledrejection', (event) => this.write(`Page error: ${event.reason}`));
    this.link.open();
    this.prober.checkBrowser();
    this.prober.countFrames();
    this.prober.startCrackle();
  }

  obey(message) {
    if (message.type === CAST_MESSAGE.START) {
      this.prober.playAlbum(message.albumId);
    } else if (message.type === CAST_MESSAGE.PAUSE || message.type === CAST_MESSAGE.RESUME) {
      this.prober.setPaused(message.type === CAST_MESSAGE.PAUSE);
    } else if (message.type === CAST_MESSAGE.TOGGLE_CRACKLE) {
      this.prober.toggleCrackle();
    }
  }

  write(line) {
    const row = document.createElement('div');
    row.textContent = line;
    this.logBox.append(row);
    this.link.log(line);
  }
}

const page = new CastReceiverPage(CAST_SETTINGS);
page.start();
