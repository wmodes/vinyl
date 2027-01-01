/**
 * Experiment: Vinyl on a TV, the TV's half. Answers three questions:
 *   1. Does Spotify's player connect and play on a Chromecast?
 *   2. Can two sounds play at once: two of ours, and one of ours with Spotify's music?
 *   3. How smoothly does the TV turn a record?
 *
 * Uses the app's own SpotifyPlaybackDevice, SpotifyApiClient and SoundEffects. The sign-in comes from
 * the computer each time it is needed, and is never logged or stored.
 */

/* global cast, Spotify, CAST_SETTINGS, CAST_MESSAGE, NEEDLE_PLACE, SOUND_ROUTE, SoundEffects, SpotifyApiClient, SpotifyPlaybackDevice */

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

/**
 * One open route to the TV's speakers, which can loop the crackle and play needle drops. Mixers are
 * the app's SoundEffects with its audio context opened in different ways.
 */
class SoundOutput {
  static FILES = Object.freeze({ crackle: '../audio/crackle.wav', needle: '../audio/needle-drop.wav' });

  /**
   * @param {object} options
   * @param {string} options.route One of SOUND_ROUTE's keys.
   * @param {number} options.soundVolumePercent Our sounds' volume, in percent of the music's.
   * @param {number} options.musicVolumePercent
   */
  constructor({ route, soundVolumePercent, musicVolumePercent }) {
    this.route = route;
    this.volume = (soundVolumePercent / 100) * (musicVolumePercent / 100);
    this.players = [];      // <audio> players to stop on closing
    this.sounds = route === 'player' ? null : this.makeMixer();
  }

  makeMixer() {
    const variant = (file) => [{ file, volumePercent: 100 }];
    return new SoundEffects({
      sounds: { crackle: variant(SoundOutput.FILES.crackle), needleDrop: variant(SoundOutput.FILES.needle) },
      AudioContextClass: this.contextClass(),
      volume: this.volume,
    });
  }

  /** @returns {Function} Makes this route's audio context when called with new. */
  contextClass() {
    const makers = {
      mixer: () => new AudioContext(),
      relaxed: () => new AudioContext({ latencyHint: 'playback' }),
      alert: () => new AudioContext({ sinkId: 'communications' }),
      mixerPlayer: () => {
        const context = new AudioContext();
        const out = context.createMediaStreamDestination();
        Object.defineProperty(context, 'destination', { value: out });
        const player = new Audio();
        player.srcObject = out.stream;
        player.play();
        this.players.push(player);
        return context;
      },
    };
    const make = makers[this.route];
    return function RouteContext() { return make(); };
  }

  /** Load the sounds. @returns {Promise<string>} What state the output is in. */
  async open() {
    if (this.sounds === null) {
      return 'ready';
    }
    const context = this.sounds.audioContext();
    context.onerror = () => console.warn('The mixer could not open this route.');
    await this.sounds.load();
    this.sounds.unlock();
    return `${context.state}, ${context.sampleRate} Hz`;
  }

  async loopCrackle() {
    if (this.sounds === null) {
      await this.playFile(SoundOutput.FILES.crackle, true);
    } else {
      this.sounds.startCrackle();
    }
  }

  async dropNeedle() {
    if (this.sounds === null) {
      await this.playFile(SoundOutput.FILES.needle, false);
    } else {
      this.sounds.play(this.sounds.choose('needleDrop'));
    }
  }

  async playFile(file, isLooped) {
    const player = new Audio(file);
    player.loop = isLooped;
    player.volume = this.volume;
    this.players.push(player);
    await player.play();
  }

  /** Stop everything and give the speakers back. */
  async close() {
    this.players.splice(0).forEach((player) => {
      player.pause();
      player.srcObject = null;
      player.removeAttribute('src');
      player.load();
    });
    if (this.sounds !== null) {
      await this.sounds.audioContext().close();
    }
  }
}

/** The crackle and the needle drop, each through the route the listener picks. */
class TvSounds {
  /**
   * @param {object} options
   * @param {Function} options.makeOutput Takes a route, returns a SoundOutput.
   * @param {number} options.needleOpenMs How long a needle drop's own output stays open.
   * @param {Function} options.report Called with a line of text.
   */
  constructor({ makeOutput, needleOpenMs, report }) {
    this.makeOutput = makeOutput;
    this.needleOpenMs = needleOpenMs;
    this.report = report;
    this.crackle = null;    // the crackle's output while it is on
  }

  async toggleCrackle(route) {
    if (this.crackle !== null) {
      const output = this.crackle;
      this.crackle = null;
      await output.close();
      this.report('Crackle: off, and its output is closed');
      return;
    }
    const output = this.makeOutput(route);
    this.crackle = output;
    const state = await output.open();
    await output.loopCrackle();
    this.report(`Crackle: on. ${SOUND_ROUTE[route]} (${state})`);
  }

  /** @param {string} place One of NEEDLE_PLACE. @param {string} route The crackle's route. */
  async dropNeedle(place, route) {
    if (place === NEEDLE_PLACE.SHARED && this.crackle !== null) {
      await this.crackle.dropNeedle();
      this.report('Needle drop: through the crackle\'s output');
      return;
    }
    const ownRoute = place === NEEDLE_PLACE.SHARED ? route : place;
    const output = this.makeOutput(ownRoute);
    const state = await output.open();
    await output.dropNeedle();
    this.report(`Needle drop: an output of its own. ${SOUND_ROUTE[ownRoute]} (${state})`);
    await wait(this.needleOpenMs);
    await output.close();
    this.report('Needle drop: its output is closed');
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

  /** Connect Spotify's player and start the album. */
  async playAlbum(albumId) {
    this.conclude('Starting Spotify…');
    try {
      const deviceId = await this.connect();
      if (deviceId === null) {
        this.conclude('NO: Spotify\'s player did not start on this TV.');
        return;
      }
      await this.api.playAlbum(albumId, deviceId);
      this.conclude('Spotify has the album');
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
      this.device.onStateChange((state) => this.report(`  Spotify says: ${TvProber.describe(state)}`));
      this.device.onError((kind, message) => this.report(`Spotify error: ${kind}: ${message}`));
    }
    return this.device.connect();
  }

  /** Pause or resume the music, leaving our sounds alone. */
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
    this.sounds = new TvSounds({
      makeOutput: (route) => new SoundOutput({
        route,
        soundVolumePercent: settings.crackleVolumePercent,
        musicVolumePercent: settings.musicVolumePercent,
      }),
      needleOpenMs: settings.needleOpenSeconds * 1000,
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
      this.sounds.toggleCrackle(message.route);
    } else if (message.type === CAST_MESSAGE.NEEDLE) {
      this.sounds.dropNeedle(message.place, message.route);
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
