/**
 * Turntable: plays one album as a record.
 *
 * Playing an album: the turntable takes over the listener's Spotify playback, sets the album
 * order (no shuffle, no repeat; the listener's own settings are saved), and meanwhile puts the
 * album's record on the platter: another album's record is taken off first (the arm sent home,
 * the unloading sound, then the loading sound; an empty platter gets only the loading), and the
 * same album's record stays on. The record moves on the sounds' cue times. Then the arm cues
 * over the first groove, and once both are done the needle drops. The needle is lowered, and the
 * drop sound is started so its thump comes as the needle lands (its needleLandsSeconds cue, the
 * arm's lowering time from ArmTiming). The music starts when the lead-in groove is over, and the
 * crackle when the drop is past its loud part (cue times of the drop sound). Pause lifts the
 * needle and stops the music and the crackle at once; resume lowers it and starts them as it
 * lands. Next track plays a scratch (if turned on) and skips. The deck's Start/Stop button
 * (startStop) lifts the needle as pause does, then, once the arm is up, stops the platter;
 * pressed again it starts the platter and, once it is up to speed, lowers the needle. The needle
 * never goes down on a still platter: resume starts it first.
 *
 * An album is played side by side (AlbumSides, divided by a SideDivider). At the end of a side
 * that isn't the last, the needle rides the run-out groove and lifts, the arm goes home, and the
 * record is turned over, or, when both its sides have played, taken off and the album's next
 * record put on; then the arm cues and the needle drops on the new side by itself. Next track on
 * a side's last track does the same without the run-out. While the side is changed the status is
 * STARTING, as when an album is put on.
 *
 * The end of each side is watched by an AlbumEndGuard, which calls albumEnded() when it has paused
 * the player. When the album's last track has played out, the needle rides the run-out groove: the
 * needle-lift sound plays after the music, and the needle comes up and the crackle stops at
 * the lift sound's needleUpSeconds cue. The listener's settings are put back then.
 *
 * The music can also be stopped and started from outside the page (a MusicWatcher notices and
 * calls musicChanged()): the needle lifts and lowers to match. Music that has gone to another
 * device is brought back by resume, from where the record was left.
 *
 * Listeners hear about status changes (onChange), the tone arm's moves (onNeedle), the platter
 * starting and stopping by the Start/Stop button (onPlatter; it also turns from the arm's cue
 * until it goes home), records going on and off the platter and being turned over (onRecord), and
 * problems (onProblem), and can ask how far into the side a player state is (sideTime), from the
 * side's tracks laid end to end.
 *
 * Usable in the browser as a plain script (defines the global Turntable) and in Node for tests
 * (module.exports). Needs the globals Album, AlbumEndGuard, AlbumSides, ArmTiming,
 * PlaybackSettings, PlaybackSettingsKeeper and ValueCheck.
 */
class Turntable {
  /** What the turntable is doing. */
  static STATUS = Object.freeze({
    IDLE: 'idle',         // no album
    STARTING: 'starting', // an album is being set up; the needle is on its way down
    PLAYING: 'playing',
    PAUSED: 'paused',
    ENDED: 'ended',       // the album played out (or playback left it)
  });

  /** Problems reported to onProblem listeners. */
  /** The first track before the album's track list has been read. */
  static NO_TRACK = Object.freeze({ name: '', artist: '' });

  /** The tone arm's moves, told to onNeedle listeners; their times are ArmTiming's. */
  static NEEDLE = Object.freeze({
    CUEING: 'cueing',          // the arm lifts and swings over the first groove, where it hangs
    LOWERING: 'lowering',      // the cue lever is setting the needle down; it lands after lowerSeconds
    LOWERING_QUICKLY: 'loweringQuickly',   // the same, to music already playing; lands after quickLowerSeconds
    LIFTING: 'lifting',        // the needle is leaving the record now (the arm stays over it)
    GOING_HOME: 'goingHome',   // the arm lifts, hangs, swings home and is set on its rest
  });

  /** The platter started and stopped by the Start/Stop button, told to onPlatter listeners. */
  static PLATTER = Object.freeze({
    STARTING: 'starting',      // the motor is on; the platter is up to speed after platterSpinUpSeconds
    STOPPING: 'stopping',      // the motor is off; the platter coasts to a stop
  });

  /** Records going on and off the platter, told to onRecord listeners with a detail. */
  static RECORD = Object.freeze({
    TAKEN_OFF: 'takenOff',     // the record comes off the platter now; out of sight after detail.seconds
    PUT_ON: 'putOn',           // detail.album's record comes into sight now, detail.side up; set on the platter after detail.seconds
    TURNED_OVER: 'turnedOver', // the record comes off the platter now and is turned to detail.side; set down after detail.seconds
  });

  static PROBLEM = Object.freeze({
    PLAYER_NOT_READY: 'playerNotReady',   // the Spotify player could not be connected
    ALBUM_UNAVAILABLE: 'albumUnavailable', // the album's tracks could not be read, or none can be played
    ALBUM_REFUSED: 'albumRefused',         // Spotify would not start the album
  });

  /**
   * @param {object} options
   * @param {SpotifyPlaybackDevice} options.device This page's Spotify player.
   * @param {SpotifyApiClient} options.api The Web API.
   * @param {AlbumEndGuard} options.guard Watches for the album's end; wired to call
   *   albumEnded().
   * @param {MusicWatcher} options.watcher Notices the music stopped or started from outside; wired
   *   to call musicChanged().
   * @param {PlaybackSettingsKeeper} options.settingsKeeper Sets the listener's shuffle and repeat
   *   aside and puts them back.
   * @param {SoundEffects} options.sounds The turntable's sounds.
   * @param {ArmTiming} options.armTiming How long the tone arm takes to cue and to lower the
   *   needle; the drop is timed by it (the same value the arm moves by).
   * @param {SideDivider} options.divider Says which tracks are on which side (the same one the
   *   labels are printed by).
   * @param {number} options.platterSpinUpSeconds From a stop to full speed (the same value the
   *   platter turns by); after Start/Stop starts it, the needle is lowered once it is up to speed.
   * @param {number} options.needleDropDelayMs Wait this long after setting up before the needle drops.
   * @param {number} options.settingsWaitMs How long to wait for the player to report the settings it
   *   took over, when nothing was playing elsewhere.
   * @param {boolean} options.scratchOnNext Whether skipping to the next track plays a scratch.
   * @param {boolean} options.scratchOnPrevious Whether going back a track plays a scratch.
   * @param {Function} [options.schedule] setTimeout, injectable for tests.
   * @param {Function} [options.cancel] clearTimeout, injectable for tests.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({
    device,
    api,
    guard,
    watcher,
    settingsKeeper,
    sounds,
    armTiming,
    divider,
    platterSpinUpSeconds,
    needleDropDelayMs,
    settingsWaitMs,
    scratchOnNext,
    scratchOnPrevious,
    schedule = (fn, ms) => setTimeout(fn, ms),
    cancel = (id) => clearTimeout(id),
    strict = false,
  }) {
    this.device = device;
    this.api = api;
    this.guard = guard;
    this.watcher = watcher;
    this.settingsKeeper = settingsKeeper;
    this.sounds = sounds;
    this.armTiming = armTiming instanceof ArmTiming
      ? armTiming
      : ValueCheck.reject('Turntable armTiming must be an ArmTiming', ArmTiming.FALLBACK, strict);
    this.divider = divider && typeof divider.divide === 'function'
      ? divider
      : ValueCheck.reject('Turntable divider must divide songs into sides', { divide: (songs) => [songs] }, strict);
    this.platterSpinUpSeconds = ValueCheck.number(platterSpinUpSeconds, {
      name: 'Turntable platterSpinUpSeconds', min: 0, max: 10, fallback: 0.5, strict,
    });
    this.needleDropDelayMs = ValueCheck.wholeNumber(needleDropDelayMs, {
      name: 'Turntable needleDropDelayMs', min: 0, max: 60000, fallback: 2000, strict,
    });
    this.settingsWaitMs = ValueCheck.wholeNumber(settingsWaitMs, {
      name: 'Turntable settingsWaitMs', min: 0, max: 60000, fallback: 3000, strict,
    });
    this.scratchOnNext = ValueCheck.boolean(scratchOnNext, {
      name: 'Turntable scratchOnNext', fallback: true, strict,
    });
    this.scratchOnPrevious = ValueCheck.boolean(scratchOnPrevious, {
      name: 'Turntable scratchOnPrevious', fallback: true, strict,
    });
    this.schedule = schedule;
    this.cancel = cancel;
    this.currentStatus = Turntable.STATUS.IDLE;
    this.currentAlbum = null;
    this.run = null;            // the album start under way; a newer one makes older ones stop
    this.timers = new Set();
    this.changeListeners = [];
    this.needleListeners = [];
    this.recordListeners = [];
    this.platterListeners = [];
    this.platterStopped = false; // whether Start/Stop has stopped the platter (the arm's cue starts it)
    this.recordAlbum = null;    // the album whose record is on the platter (or on its way on)
    this.recordSide = 1;        // which of its album's sides is up
    this.armAway = false;       // whether the arm has left its rest
    this.problemListeners = [];
    this.sides = null;          // the album's AlbumSides, once its tracks have been read
    this.side = 1;              // the side being played, or being got ready to play
    this.changingSide = false;  // whether the turntable is between two sides of the album
  }

  /** @returns {string} One of Turntable.STATUS. */
  status() {
    return this.currentStatus;
  }

  /** @returns {Album|null} The album on the turntable. */
  album() {
    return this.currentAlbum;
  }

  /**
   * @returns {{name: string, artist: string}} The side's first playable track, the one the
   *   needle drops on (a copy); both '' until the album's track list has been read.
   */
  firstTrack() {
    return this.sides ? this.sides.firstTrack(this.side) : { ...Turntable.NO_TRACK };
  }

  /**
   * Play an album from its first track. Call from a click: the player and the sounds are
   * switched on here, before anything waits, so the browser lets them play.
   *
   * @param {Album} album
   * @returns {Promise<boolean>} Whether the album started (false if a newer album replaced it).
   */
  playAlbum(album) {
    if (!(album instanceof Album)) {
      console.warn('Turntable playAlbum: not an album; ignored.');
      return Promise.resolve(false);
    }
    this.sounds.unlock();
    const connecting = this.device.connect();
    return this.startAlbum(album, connecting);
  }

  /**
   * Set an album up and schedule the needle drop.
   *
   * @param {Album} album
   * @param {Promise<string|null>} connecting The player's connection, under way.
   * @returns {Promise<boolean>}
   */
  async startAlbum(album, connecting) {
    const run = {};
    this.run = run;
    const wasPlaying = this.currentStatus === Turntable.STATUS.PLAYING;
    this.cancelTimers();
    this.guard.stopWatching();
    this.sounds.stopCrackle();
    this.sides = null;
    this.side = 1;
    this.changingSide = false;
    this.setStatus(Turntable.STATUS.STARTING, album);
    // The record goes on and the arm cues over it while the album is set up; the needle drops
    // after both.
    const onDeck = this.putRecordOn(album, 1, run);
    if (wasPlaying) {
      await this.device.pause();
    }
    const deviceId = await connecting;
    if (run !== this.run) {
      return false;
    }
    if (!deviceId) {
      return this.fail(Turntable.PROBLEM.PLAYER_NOT_READY);
    }
    const tracks = await this.api.getAlbumTracks(album.id);
    if (run !== this.run) {
      return false;
    }
    if (tracks.length === 0) {
      return this.fail(Turntable.PROBLEM.ALBUM_UNAVAILABLE);
    }
    this.sides = new AlbumSides(this.divider.divide(tracks.map((track) => ({
      ...track,
      seconds: Number.isFinite(track.seconds) && track.seconds > 0 ? track.seconds : 0,   // unknown: no room on the record
    }))));
    this.setStatus(Turntable.STATUS.STARTING, album);   // tell the listeners the first track
    await this.takeOver(deviceId);
    if (run !== this.run) {
      return false;
    }
    this.guard.watch(this.sides.trackUris(1));
    this.later(this.needleDropDelayMs, async () => {
      await onDeck;
      if (run === this.run) {
        this.dropNeedle(album, deviceId);
      }
    });
    return true;
  }

  /**
   * Get the record with a side of the album onto the platter, that side up, then cue the arm over
   * it. If the side is on the other face of the record that is on, the record is turned over.
   * Another record (another album's, or another of this album's) comes off first. Either way the
   * arm is sent home if it is out, and once it has cleared the record the flipping or the
   * unloading sound plays; the record lifts and is carried off on its cues, and when it is in its
   * sleeve the loading sound plays, the new record coming on on its cues. An empty platter gets
   * only the loading; a record with the right side up stays as it is. If the album is given up meanwhile the
   * record still goes on, but the arm is not cued.
   *
   * @param {Album} album
   * @param {number} side The side of the album to have up.
   * @param {object} run The album start or side change this belongs to; a newer one stops it.
   * @returns {Promise<void>} Resolves once the arm has cued over the record.
   */
  putRecordOn(album, side, run) {
    const ms = (seconds) => Math.round(seconds * 1000);
    return new Promise((cued) => {
      const cue = () => {
        if (run !== this.run || this.currentStatus !== Turntable.STATUS.STARTING) {
          return;
        }
        this.armAway = true;
        this.platterStopped = false;   // the cue starts the platter
        this.tellNeedle(Turntable.NEEDLE.CUEING);
        this.later(ms(this.armTiming.cueSeconds()), cued);
      };
      const load = () => {
        const sound = this.sounds.choose('recordLoad');
        this.sounds.play(sound);
        const appearsMs = sound ? ms(sound.recordAppearsSeconds) : 0;
        const landsMs = sound ? Math.max(appearsMs, ms(sound.recordLandsSeconds)) : 0;
        this.later(appearsMs, () => {
          this.recordAlbum = album;
          this.recordSide = side;
          this.tellRecord(Turntable.RECORD.PUT_ON, { album, side, seconds: (landsMs - appearsMs) / 1000 });
        });
        this.later(landsMs, cue);
      };
      const unload = () => {
        const sound = this.sounds.choose('recordUnload');
        this.sounds.play(sound);
        const liftsMs = sound ? ms(sound.recordLiftsSeconds) : 0;
        const goneMs = sound ? Math.max(liftsMs, ms(sound.recordGoneSeconds)) : 0;
        const sleevedMs = sound ? Math.max(goneMs, ms(sound.recordSleevedSeconds)) : 0;
        this.later(liftsMs, () => {
          this.recordAlbum = null;
          this.tellRecord(Turntable.RECORD.TAKEN_OFF, { seconds: (goneMs - liftsMs) / 1000 });
        });
        this.later(sleevedMs, load);
      };
      const turnOver = () => {
        const sound = this.sounds.choose('recordFlip');
        this.sounds.play(sound);
        const liftsMs = sound ? ms(sound.recordLiftsSeconds) : 0;
        const landsMs = sound ? Math.max(liftsMs, ms(sound.recordLandsSeconds)) : 0;
        this.later(liftsMs, () => {
          this.recordSide = side;
          this.tellRecord(Turntable.RECORD.TURNED_OVER, { side, seconds: (landsMs - liftsMs) / 1000 });
        });
        this.later(landsMs, cue);
      };
      const isOn = this.recordAlbum !== null && this.recordAlbum.id === album.id
        && AlbumSides.onSameRecord(this.recordSide, side);
      if (this.recordAlbum === null) {
        load();
      } else if (isOn && this.recordSide === side) {
        cue();
      } else {
        const change = isOn ? turnOver : unload;
        if (this.armAway) {
          this.sendArmHome();
          this.later(ms(this.armTiming.clearSeconds()), change);
        } else {
          change();
        }
      }
    });
  }

  /** Send the arm home: lifted, swung to its rest, set down. */
  sendArmHome() {
    this.armAway = false;
    this.tellNeedle(Turntable.NEEDLE.GOING_HOME);
  }

  /**
   * Make this player the one that plays, with album order; the listener's own settings are
   * saved first.
   *
   * @param {string} deviceId
   * @returns {Promise<void>}
   */
  async takeOver(deviceId) {
    this.settingsKeeper.remember(PlaybackSettings.fromApiState(await this.api.getPlaybackState()));
    await this.api.transferPlayback(deviceId);
    if (this.settingsKeeper.savedSettings() === null) {
      // Nothing was playing elsewhere: read the settings this player took over instead.
      const state = await this.device.waitForState((s) => s !== null, this.settingsWaitMs);
      this.settingsKeeper.remember(PlaybackSettings.fromDeviceState(state));
    }
    await this.settingsKeeper.setAlbumOrder(deviceId);
  }

  /**
   * Lower the needle and play the drop sound so its thump comes as the needle lands; start the
   * music and the crackle at the sound's cue times. The music is the side being played, from its
   * first track. If Spotify will not start the album,
   * everything stops and the problem is reported, so no crackle plays over silence.
   *
   * @param {Album} album
   * @param {string} deviceId
   */
  dropNeedle(album, deviceId) {
    const drop = this.sounds.choose('needleDrop');
    const lowerMs = Math.round(this.armTiming.lowerSeconds * 1000);
    const landsMs = drop ? Math.round(drop.needleLandsSeconds * 1000) : 0;
    this.later(Math.max(0, landsMs - lowerMs), () => this.tellNeedle(Turntable.NEEDLE.LOWERING));
    this.later(Math.max(0, lowerMs - landsMs), () => {
      this.sounds.play(drop);
      const musicMs = drop ? Math.round(drop.musicStartsSeconds * 1000) : 0;
      const crackleMs = drop ? Math.round(drop.crackleStartsSeconds * 1000) : 0;
      this.later(musicMs, () => {
        // Until now the guard has kept the side before from playing on; from here it watches this one.
        const trackUris = this.sides.trackUris(this.side);
        this.changingSide = false;
        this.guard.watch(trackUris);
        this.setStatus(Turntable.STATUS.PLAYING, album);
        this.startMusic(deviceId, trackUris[0], 0);
      });
      this.later(crackleMs, () => this.sounds.startCrackle());
    });
  }

  /**
   * Have Spotify play the album in this page. If it will not, everything stops and the problem is
   * reported.
   *
   * @param {string} deviceId
   * @param {string} trackUri The track to start at.
   * @param {number} positionMs How far into it.
   * @returns {Promise<void>}
   */
  async startMusic(deviceId, trackUri, positionMs) {
    const run = this.run;
    this.watcher.asked(true);
    const started = await this.api.playAlbum(this.currentAlbum.id, deviceId, trackUri, positionMs);
    if (!started && run === this.run) {
      this.cancelTimers();
      this.guard.stopWatching();
      this.sounds.stopCrackle();
      this.fail(Turntable.PROBLEM.ALBUM_REFUSED);
    }
  }

  /**
   * Lift the needle: the music and the crackle stop at once.
   *
   * @returns {Promise<boolean>} Whether a pause was sent (false when not playing).
   */
  async pause() {
    if (this.currentStatus !== Turntable.STATUS.PLAYING) {
      return false;
    }
    this.raiseNeedle();
    this.watcher.asked(false);
    return this.device.pause();
  }

  /** The needle comes up and the crackle stops; the record is paused. */
  raiseNeedle() {
    this.cancelTimers();   // a resume still waiting for the needle to land
    this.sounds.stopCrackle();
    this.setStatus(Turntable.STATUS.PAUSED, this.currentAlbum);
    this.tellNeedle(Turntable.NEEDLE.LIFTING);
  }

  /**
   * The music was stopped or started from outside this page: the needle follows it. Only while the
   * record plays or is paused; at other times the turntable is seeing to the music itself.
   *
   * @param {boolean} playing Whether the music plays in this page now.
   */
  musicChanged(playing) {
    if (!playing && this.currentStatus === Turntable.STATUS.PLAYING) {
      this.raiseNeedle();
    } else if (playing && this.currentStatus === Turntable.STATUS.PAUSED) {
      this.lowerNeedle(() => {}, { quickly: true });   // the music is on already
    }
  }

  /**
   * Lower the needle; the music and the crackle start again as it lands. Pausing before then
   * keeps them stopped. A platter Start/Stop has stopped is started first, and the needle is
   * lowered once it is up to speed.
   *
   * @returns {Promise<boolean>} Whether the needle is going down, or will once the platter is up
   *   to speed (false when not paused).
   */
  async resume() {
    if (this.currentStatus !== Turntable.STATUS.PAUSED) {
      return false;
    }
    this.lowerNeedle(() => this.resumeMusic());
    return true;
  }

  /**
   * Lower the needle, starting the platter first if it has stopped; the crackle starts as it lands.
   *
   * @param {Function} onLanded Called as it lands.
   * @param {object} [options]
   * @param {boolean} [options.quickly=false] Drop it, to catch up with music already playing.
   */
  lowerNeedle(onLanded, { quickly = false } = {}) {
    if (this.platterStopped) {
      this.startPlatter();
      this.later(Math.round(this.platterSpinUpSeconds * 1000), () => this.lowerNeedle(onLanded, { quickly }));
      return;
    }
    this.sounds.unlock();
    this.setStatus(Turntable.STATUS.PLAYING, this.currentAlbum);
    this.tellNeedle(quickly ? Turntable.NEEDLE.LOWERING_QUICKLY : Turntable.NEEDLE.LOWERING);
    const seconds = quickly ? this.armTiming.quickLowerSeconds : this.armTiming.lowerSeconds;
    this.later(Math.round(seconds * 1000), () => {
      this.sounds.startCrackle();
      onLanded();
    });
  }

  /**
   * Start the paused music again. If it has gone to another device since, it is brought back, from
   * where it was last heard on this side (or the side's start, if it had left the side).
   */
  resumeMusic() {
    if (!this.watcher.isAway()) {
      this.watcher.asked(true);
      this.device.resume();
      return;
    }
    const place = this.watcher.place();
    const sideUris = this.sides.trackUris(this.side);
    const trackUri = place && sideUris.find((uri) => place.trackUris.includes(uri));
    this.startMusic(this.device.deviceId, trackUri || sideUris[0], trackUri ? place.positionMs : 0);
  }

  /**
   * The deck's Start/Stop button. Playing: the needle lifts (as pause), and once the arm is up
   * the platter stops. Paused with the platter turning: it stops. Stopped: it starts, and the
   * needle is lowered once it is up to speed (as resume). Otherwise (no album, one starting or
   * ended) nothing happens.
   *
   * @returns {Promise<boolean>} Whether the button did anything.
   */
  async startStop() {
    if (this.currentStatus === Turntable.STATUS.PLAYING) {
      const paused = this.pause();
      this.later(Math.round(this.armTiming.liftSeconds * 1000), () => this.stopPlatter());
      await paused;
      return true;
    }
    if (this.currentStatus !== Turntable.STATUS.PAUSED) {
      return false;
    }
    if (this.platterStopped) {
      return this.resume();
    }
    this.cancelTimers();   // a resume waiting for the platter to come up to speed
    this.stopPlatter();
    return true;
  }

  /** Stop the platter: it coasts to a stop. */
  stopPlatter() {
    this.platterStopped = true;
    this.tellPlatter(Turntable.PLATTER.STOPPING);
  }

  /** Start the platter: it is up to speed after platterSpinUpSeconds. */
  startPlatter() {
    this.platterStopped = false;
    this.tellPlatter(Turntable.PLATTER.STARTING);
  }

  /**
   * Whether a player state is on the album playing now; the control bar shows only those.
   *
   * @param {object|null} state
   * @returns {boolean}
   */
  isAlbumTrack(state) {
    return this.guard.isOnAlbum(state);
  }

  /**
   * How far into the side that is up a player state is: the side's tracks laid end to end.
   *
   * @param {object|null} state The SDK's playback state.
   * @returns {{elapsedSeconds: number, totalSeconds: number}|null} null before the album's
   *   tracks have been read, and for a state not on this side.
   */
  sideTime(state) {
    if (!this.sides || !state) {
      return null;
    }
    const timeline = this.sides.timeline(this.side);
    const elapsed = timeline.elapsedSeconds(AlbumEndGuard.currentUris(state), state.position);
    return elapsed === null ? null : { elapsedSeconds: elapsed, totalSeconds: timeline.totalSeconds };
  }

  /**
   * Whether a player state can skip ahead: not on the album's last track, as a record has
   * nothing after its last groove (and Spotify would go on to other music).
   *
   * @param {object|null} state
   * @returns {boolean}
   */
  canSkipForward(state) {
    return this.hasNextSide() || !this.guard.isLastTrack(state);
  }

  /** @returns {boolean} Whether the album has a side after the one being played. */
  hasNextSide() {
    return this.sides !== null && this.side < this.sides.count;
  }

  /**
   * Skip to the next track, with a scratch if turned on; not from the album's last track. From
   * the last track of a side before that, the needle lifts at once and the side is changed.
   *
   * @returns {Promise<boolean>} Whether the skip was sent (false when not playing or on the
   *   last track).
   */
  async nextTrack() {
    if (this.currentStatus !== Turntable.STATUS.PLAYING) {
      return false;
    }
    const state = await this.device.currentState();
    if (this.currentStatus !== Turntable.STATUS.PLAYING || !this.canSkipForward(state)) {
      return false;
    }
    if (this.guard.isLastTrack(state)) {
      const paused = this.device.pause();
      this.changeSide(this.side + 1, { runsOut: false });
      return paused;
    }
    if (this.scratchOnNext) {
      this.sounds.play(this.sounds.choose('scratch'));
    }
    this.watcher.asked(true);
    return this.device.nextTrack();
  }

  /**
   * Go back to the previous track, with a scratch if turned on. A side's first track has none
   * before it: it starts again.
   *
   * @returns {Promise<boolean>} Whether the skip back was sent (false when not playing).
   */
  async previousTrack() {
    if (this.currentStatus !== Turntable.STATUS.PLAYING) {
      return false;
    }
    if (this.scratchOnPrevious) {
      this.sounds.play(this.sounds.choose('scratch'));
    }
    const state = await this.device.currentState();
    const [firstUri] = this.sides.trackUris(this.side);
    if (this.side > 1 && AlbumEndGuard.currentUris(state).includes(firstUri)) {
      this.startMusic(this.device.deviceId, firstUri, 0);
      return true;
    }
    this.watcher.asked(true);
    return this.device.previousTrack();
  }

  /**
   * Set the volume of the music and the sounds together.
   *
   * @param {number} volume From 0 to 1.
   * @returns {Promise<boolean>} Whether the music's volume was sent (false before the player is
   *   made; it is kept for then).
   */
  async setVolume(volume) {
    this.sounds.setVolume(volume);
    return this.device.setVolume(volume);
  }

  /**
   * The side is over and the guard has paused the player. If it played out and the album has
   * another side, that is played next; if the album went on to one of its other sides some other
   * way (skipped to from outside this page), that side is put up and played from its start.
   *
   * Otherwise the album is over. After the last track played out, the needle lifts from the run-out groove; when the album was left some other way, the
   * crackle stops at once. Then the listener's settings are put back.
   *
   * @param {string} reason An AlbumEndGuard.REASON.
   * @param {string[]} [trackUris] The URIs of the track that was playing.
   * @returns {Promise<void>}
   */
  async albumEnded(reason, trackUris = []) {
    if (this.changingSide) {
      return;   // the side before, still being kept from playing on
    }
    const playedOut = reason === AlbumEndGuard.REASON.LAST_TRACK_ENDED;
    const nextSide = this.hasNextSide() ? this.side + 1 : null;
    const side = playedOut ? nextSide : (this.sides && this.sides.sideOf(trackUris));
    if (side !== null) {
      await this.changeSide(side, { runsOut: playedOut && this.currentStatus === Turntable.STATUS.PLAYING });
      return;
    }
    const wasPlaying = this.currentStatus === Turntable.STATUS.PLAYING;
    this.setStatus(Turntable.STATUS.ENDED, this.currentAlbum);
    if (wasPlaying && playedOut) {
      this.rideRunOut().then(() => this.sendArmHome());
    } else {
      this.sounds.stopCrackle();
      this.sendArmHome();
    }
    const restored = await this.settingsKeeper.restore(this.device.deviceId);
    if (restored === PlaybackSettingsKeeper.RESTORE.NOT_APPLIED) {
      console.warn(`Turntable: the album ended (${reason}) but Spotify did not take the listener's settings back; will try again at the next album end.`);
    }
  }

  /**
   * Go on to another side of the album: get it up on the platter, then drop the needle on it. The
   * music has stopped already.
   *
   * @param {number} side
   * @param {{runsOut: boolean}} how Whether the needle rides the run-out groove first; otherwise
   *   it lifts at once.
   * @returns {Promise<void>} Resolves once the needle is on its way down; never, if another album
   *   is chosen first (that cancels the timers this waits on).
   */
  async changeSide(side, { runsOut }) {
    const run = {};
    const album = this.currentAlbum;
    this.run = run;
    this.cancelTimers();
    this.side = side;
    this.changingSide = true;
    this.setStatus(Turntable.STATUS.STARTING, album);
    if (runsOut) {
      await this.rideRunOut();
    } else {
      this.sounds.stopCrackle();
    }
    await this.putRecordOn(album, side, run);
    this.dropNeedle(album, this.device.deviceId);
  }

  /**
   * Play the needle lift: the needle rides the run-out groove, and comes up and the crackle stops
   * at its needleUpSeconds cue (counted from where the sound starts playing, its playFromSeconds).
   *
   * @returns {Promise<void>} Resolves when the needle comes up; the arm can go home then.
   */
  rideRunOut() {
    const lift = this.sounds.choose('needleLift');
    this.sounds.play(lift);
    const upMs = lift ? Math.max(0, Math.round((lift.needleUpSeconds - lift.playFromSeconds) * 1000)) : 0;
    return new Promise((up) => {
      this.later(upMs, () => {
        this.sounds.stopCrackle();
        up();
      });
    });
  }

  /**
   * Listen to status changes.
   *
   * @param {Function} listener Called with (status, album).
   * @returns {Function} Call it to stop listening.
   */
  onChange(listener) {
    this.changeListeners.push(listener);
    return () => {
      this.changeListeners = this.changeListeners.filter((l) => l !== listener);
    };
  }

  /**
   * Listen to the tone arm's moves: cueing, lowering, lifting, going home.
   *
   * @param {Function} listener Called with a Turntable.NEEDLE.
   * @returns {Function} Call it to stop listening.
   */
  onNeedle(listener) {
    this.needleListeners.push(listener);
    return () => {
      this.needleListeners = this.needleListeners.filter((l) => l !== listener);
    };
  }

  /**
   * Tell the listeners the needle is moving.
   *
   * @param {string} move A Turntable.NEEDLE.
   */
  tellNeedle(move) {
    this.needleListeners.forEach((listener) => listener(move));
  }

  /**
   * Listen to the platter being started and stopped by the Start/Stop button.
   *
   * @param {Function} listener Called with a Turntable.PLATTER.
   * @returns {Function} Call it to stop listening.
   */
  onPlatter(listener) {
    this.platterListeners.push(listener);
    return () => {
      this.platterListeners = this.platterListeners.filter((l) => l !== listener);
    };
  }

  /**
   * Tell the listeners the platter is starting or stopping.
   *
   * @param {string} move A Turntable.PLATTER.
   */
  tellPlatter(move) {
    this.platterListeners.forEach((listener) => listener(move));
  }

  /**
   * Listen to records going on and off the platter and being turned over.
   *
   * @param {Function} listener Called with (move, detail): a Turntable.RECORD, and for TAKEN_OFF
   *   {seconds} until it is out of sight, for PUT_ON {album, side, seconds}
   *   and for TURNED_OVER {side, seconds} until it is set down.
   * @returns {Function} Call it to stop listening.
   */
  onRecord(listener) {
    this.recordListeners.push(listener);
    return () => {
      this.recordListeners = this.recordListeners.filter((l) => l !== listener);
    };
  }

  /**
   * Tell the listeners a record is moving.
   *
   * @param {string} move A Turntable.RECORD.
   * @param {object} detail
   */
  tellRecord(move, detail) {
    this.recordListeners.forEach((listener) => listener(move, detail));
  }

  /**
   * Listen to problems.
   *
   * @param {Function} listener Called with a Turntable.PROBLEM.
   * @returns {Function} Call it to stop listening.
   */
  onProblem(listener) {
    this.problemListeners.push(listener);
    return () => {
      this.problemListeners = this.problemListeners.filter((l) => l !== listener);
    };
  }

  /**
   * Report a problem and go idle.
   *
   * @param {string} problem A Turntable.PROBLEM.
   * @returns {boolean} false, for the caller to return.
   */
  fail(problem) {
    this.sides = null;
    this.setStatus(Turntable.STATUS.IDLE, null);
    this.sendArmHome();
    this.problemListeners.forEach((listener) => listener(problem));
    return false;
  }

  /**
   * Change the status and tell the listeners.
   *
   * @param {string} status
   * @param {Album|null} album
   */
  setStatus(status, album) {
    this.currentStatus = status;
    this.currentAlbum = album;
    this.changeListeners.forEach((listener) => listener(status, album));
  }

  /**
   * Run something later; cancelled when another album starts.
   *
   * @param {number} ms
   * @param {Function} fn
   */
  later(ms, fn) {
    const timer = this.schedule(() => {
      this.timers.delete(timer);
      fn();
    }, ms);
    this.timers.add(timer);
  }

  /** Cancel everything scheduled. */
  cancelTimers() {
    this.timers.forEach((timer) => this.cancel(timer));
    this.timers.clear();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Turntable;
}
