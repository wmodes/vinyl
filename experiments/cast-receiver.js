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

/** @returns {Promise<void>} Settles after this long. */
function wait(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

/** The crackle, through the app's SoundEffects. Off closes the sound mixer, not just the sound. */
class TvCrackle {
  /**
   * @param {object} options
   * @param {number} options.volumePercent The crackle's volume, in percent of the music's.
   * @param {number} options.musicVolumePercent
   * @param {Function} options.report Called with a line of text.
   */
  constructor({ volumePercent, musicVolumePercent, report }) {
    this.volumePercent = volumePercent;
    this.musicVolumePercent = musicVolumePercent;
    this.report = report;
    this.sounds = null;   // null while the mixer is closed
  }

  async toggle() {
    if (this.sounds === null) {
      await this.open();
    } else {
      await this.close();
    }
  }

  async open() {
    const sounds = new SoundEffects({
      sounds: { crackle: [{ file: '../audio/crackle.wav', volumePercent: this.volumePercent }] },
      AudioContextClass: window.AudioContext,
      volume: this.musicVolumePercent / 100,
    });
    this.sounds = sounds;
    await sounds.load();
    sounds.unlock();
    sounds.startCrackle();
    this.report(`Crackle: on (the mixer is ${sounds.audioContext().state})`);
  }

  async close() {
    const sounds = this.sounds;
    this.sounds = null;
    sounds.stopCrackle();
    await sounds.audioContext().close();
    this.report('Crackle: off, and the mixer is closed');
  }
}

/** Tries ways of starting the music, one after another, until the listener hears it. */
class MusicWaker {
  /**
   * @param {object} options
   * @param {number} options.stepMs How long each way gets.
   * @param {Function} options.describe Returns a promise of a line on what the player says now.
   * @param {Function} options.report Called with a line of text.
   * @param {Function} options.conclude Called with what to show at the top of the screen.
   */
  constructor({ stepMs, describe, report, conclude }) {
    this.stepMs = stepMs;
    this.describe = describe;
    this.report = report;
    this.conclude = conclude;
    this.runCount = 0;       // a newer run, or hearing the music, stops an older run
    this.current = null;     // the step being tried
  }

  /** @param {{name: string, act: Function}[]} steps */
  async run(steps) {
    this.runCount += 1;
    const run = this.runCount;
    for (const [index, { name, act }] of steps.entries()) {
      this.current = `${String.fromCharCode(65 + index)}: ${name}`;
      this.conclude(this.current);
      try {
        await act();
      } catch (error) {
        this.report(`  did not work: ${error.message}`);
      }
      await wait(this.stepMs);
      if (run !== this.runCount) {
        return;
      }
      this.report(`  after it: ${await this.describe()}`);
    }
    this.current = null;
    this.conclude('NO: none of these was heard.');
  }

  /** The listener hears the music: stay here. */
  heard() {
    if (this.current !== null) {
      this.runCount += 1;
      this.conclude(`HEARD at ${this.current}`);
      this.current = null;
    }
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
    this.waker = new MusicWaker({
      stepMs: settings.wakeStepSeconds * 1000,
      describe: async () => TvProber.describe(await this.device.currentState()),
      report,
      conclude,
    });
  }

  /** @returns {string} What a player state says: playing, paused or loading, and where in the song. */
  static describe(state) {
    if (state === null) {
      return 'nothing here';
    }
    const song = state.track_window.current_track;
    const doing = `${state.paused ? 'paused' : 'playing'}${state.loading ? ', loading' : ''}`;
    return `${doing}, ${(state.position / 1000).toFixed(1)} s into "${song ? song.name : '?'}"`;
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

  /** Connect Spotify's player, then try each way of starting the music until one is heard. */
  async playAlbum(albumId) {
    this.conclude('Starting Spotify…');
    try {
      const deviceId = await this.connect();
      if (deviceId === null) {
        this.conclude('NO: Spotify\'s player did not start on this TV.');
        return;
      }
      this.report('Spotify: the player is ready');
      await this.waker.run(this.wakeSteps(albumId, deviceId));
    } catch (error) {
      this.report(`Spotify: ${error.message}`);
      this.conclude('NO: Spotify refused. See the log.');
    }
  }

  /**
   * The ways to start the music, the plainest first. Starting an album makes Spotify's player wait
   * for the browser to say the song is ready; playing after a pause does not wait.
   *
   * @returns {{name: string, act: Function}[]}
   */
  wakeSteps(albumId, deviceId) {
    const rest = () => wait(this.settings.wakePauseSeconds * 1000);
    const askSpotify = (action) => this.api.request('PUT', `/me/player/${action}?device_id=${encodeURIComponent(deviceId)}`);
    return [
      { name: 'start the album', act: () => this.api.playAlbum(albumId, deviceId) },
      { name: 'press play', act: () => this.device.resume() },
      {
        name: 'pause, then play',
        act: async () => {
          await this.device.pause();
          await rest();
          await this.device.resume();
        },
      },
      {
        name: 'pause, then play, from outside as a phone does',
        act: async () => {
          await askSpotify('pause');
          await rest();
          await askSpotify('play');
        },
      },
      {
        name: 'show Spotify\'s hidden frame, then start the album',
        act: async () => {
          this.showSpotifyFrame();
          await this.api.playAlbum(albumId, deviceId);
        },
      },
    ];
  }

  /** Give Spotify's zero-sized frame a size and a place on the screen. */
  showSpotifyFrame() {
    const frame = document.querySelector('iframe[src*="sdk.scdn.co"]');
    if (frame === null) {
      this.report('Spotify\'s frame was not found');
      return;
    }
    const style = { width: '120px', height: '68px', left: '0', top: '0' };
    Object.entries(style).forEach(([name, value]) => frame.style.setProperty(name, value, 'important'));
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
      this.device.onStateChange((state) => this.report(`  Spotify says: ${TvProber.describe(state)}`));
      this.device.onError((kind, message) => this.report(`Spotify error: ${kind}: ${message}`));
    }
    return this.device.connect();
  }

  /** Pause or resume the music, leaving the crackle alone. */
  async setPaused(isPaused) {
    if (this.device === null) {
      return;
    }
    const isSent = await (isPaused ? this.device.pause() : this.device.resume());
    this.report(`${isPaused ? 'Pause' : 'Resume'}: ${isSent ? 'sent' : 'failed'}`);
  }
}

/** The TV's page: puts the parts together and shows the log and the answer. */
class CastReceiverPage {
  constructor(settings) {
    this.logBox = document.getElementById('log');
    this.verdict = document.getElementById('verdict');
    this.version = settings.pageVersion;
    this.crackle = new TvCrackle({
      volumePercent: settings.crackleVolumePercent,
      musicVolumePercent: settings.musicVolumePercent,
      report: (line) => this.write(line),
    });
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
    this.write(`Test page version ${this.version}`);
    this.link.open();
    this.prober.checkBrowser();
    this.prober.countFrames();
  }

  obey(message) {
    if (message.type === CAST_MESSAGE.START) {
      this.prober.playAlbum(message.albumId);
    } else if (message.type === CAST_MESSAGE.PAUSE || message.type === CAST_MESSAGE.RESUME) {
      this.prober.setPaused(message.type === CAST_MESSAGE.PAUSE);
    } else if (message.type === CAST_MESSAGE.TOGGLE_CRACKLE) {
      this.crackle.toggle();
    } else if (message.type === CAST_MESSAGE.HEARD) {
      this.prober.waker.heard();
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
