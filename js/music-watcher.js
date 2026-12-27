/**
 * MusicWatcher: notices the music being stopped or started from outside this page.
 *
 * The listener can pause and resume the music from any of their Spotify devices, or move it to
 * another one. The player reports the first two as an ordinary pause and play, and the last as no
 * state at all. The turntable says what it has asked of the player itself (asked), so what is
 * left was done from outside. Spotify may report a short pause while it loads a track, so a
 * change is told only once it has held for a while.
 *
 * It also keeps the last place the music was heard in, so music that has gone to another device
 * can be picked up again from there.
 *
 * Usable in the browser as a plain script (defines the global MusicWatcher) and in Node for tests
 * (module.exports). Needs the globals AlbumEndGuard and ValueCheck.
 */
class MusicWatcher {
  /**
   * @param {object} options
   * @param {number} options.pauseSettleMs How long a stop must hold before it is told.
   * @param {number} options.resumeSettleMs How long a start must hold before it is told.
   * @param {Function} options.onChange Called with whether the music now plays in this page, when
   *   that was changed from outside it.
   * @param {Function} [options.now] The clock, in milliseconds, injectable for tests.
   * @param {Function} [options.schedule] setTimeout, injectable for tests.
   * @param {Function} [options.cancel] clearTimeout, injectable for tests.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({
    pauseSettleMs,
    resumeSettleMs,
    onChange,
    now = () => performance.now(),
    schedule = (fn, ms) => setTimeout(fn, ms),
    cancel = (id) => clearTimeout(id),
    strict = false,
  }) {
    this.pauseSettleMs = ValueCheck.wholeNumber(pauseSettleMs, {
      name: 'MusicWatcher pauseSettleMs', min: 0, max: 10000, fallback: 1000, strict,
    });
    this.resumeSettleMs = ValueCheck.wholeNumber(resumeSettleMs, {
      name: 'MusicWatcher resumeSettleMs', min: 0, max: 10000, fallback: 0, strict,
    });
    this.onChange = ValueCheck.func(onChange, { name: 'MusicWatcher onChange', fallback: () => {}, strict });
    this.now = now;
    this.schedule = schedule;
    this.cancel = cancel;
    this.playing = false;    // whether the music plays here, as last asked for or told
    this.expecting = false;  // whether the turntable has asked for music that hasn't been heard yet
    this.timer = null;       // a change waiting to be told
    this.away = false;       // whether the music has gone to another device
    this.heard = null;       // the last report: {trackUris, positionMs, at, running}
  }

  /**
   * The turntable has asked the player to play or to stop: that change is not from outside.
   *
   * @param {boolean} playing
   */
  asked(playing) {
    this.cancelTimer();
    this.playing = false;      // it plays once it is heard to
    this.expecting = playing;
  }

  /**
   * Look at the player's latest state.
   *
   * @param {object|null} state The SDK's playback state; null when the music is not in this page.
   */
  update(state) {
    this.away = !state;
    this.keepPlace(state);
    const playing = Boolean(state) && !state.paused;
    if (playing && this.expecting) {
      this.expecting = false;
      this.playing = true;
    }
    if (playing === this.playing) {
      this.cancelTimer();
    } else if (this.timer === null) {
      this.timer = this.schedule(() => {
        this.timer = null;
        this.playing = playing;
        this.onChange(playing);
      }, playing ? this.resumeSettleMs : this.pauseSettleMs);
    }
  }

  /** @returns {boolean} Whether the music has gone to another device. */
  isAway() {
    return this.away;
  }

  /**
   * Where the music was last heard in this page.
   *
   * @returns {{trackUris: string[], positionMs: number}|null} null before any was.
   */
  place() {
    if (this.heard === null) {
      return null;
    }
    const { trackUris, positionMs, at, running } = this.heard;
    return { trackUris: [...trackUris], positionMs: positionMs + (running ? this.now() - at : 0) };
  }

  /**
   * Note where the music is; when it leaves, where it had got to.
   *
   * @param {object|null} state
   */
  keepPlace(state) {
    if (state) {
      this.heard = {
        trackUris: AlbumEndGuard.currentUris(state), positionMs: state.position, at: this.now(), running: !state.paused,
      };
    } else if (this.heard !== null) {
      this.heard = { ...this.place(), at: this.now(), running: false };
    }
  }

  /** Forget a change waiting to be told. */
  cancelTimer() {
    if (this.timer !== null) {
      this.cancel(this.timer);
      this.timer = null;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = MusicWatcher;
}
