/**
 * AlbumEndGuard: ends playback when the album is over.
 *
 * The turntable shows it the tracks of the side that is up, so here "the album" is one side: the
 * guard stops the music at the side's end, and the turntable says whether another side follows.
 *
 * The album is over when its last track finishes: the guard pauses a set lead time before that
 * moment, re-timed on every state it is shown (pauses and seeks move the moment).
 *
 * One rule keeps it over: whenever a track that is not on the album is playing, pause. Spotify's
 * Autoplay plays similar music after an album and has no switch in the Web API; it also keeps
 * reporting the album as its context, so "on the album" means "in the album's track list".
 * Spotify may ignore a pause sent while it loads a track, so the pause is sent again with each
 * state until it holds. Playing an album track again makes the album live again.
 *
 * It holds the album's track list, so it also answers whether a state is on the album and
 * whether it is on the last track (isOnAlbum, isLastTrack).
 *
 * Usable in the browser as a plain script (defines the global AlbumEndGuard) and in Node for
 * tests (module.exports). Needs the global ValueCheck.
 */
class AlbumEndGuard {
  /** Why an album ended, passed to onEnd. */
  static REASON = Object.freeze({
    LAST_TRACK_ENDED: 'last-track-ended',
    LEFT_THE_ALBUM: 'left-the-album',     // a track not on the album was playing
  });

  /**
   * @param {object} options
   * @param {number} options.leadMs Pause this many milliseconds before the last track ends.
   * @param {Function} options.pause Pauses the player.
   * @param {Function} options.onEnd Called each time the album ends, with an AlbumEndGuard.REASON
   *   and the URIs of the track playing then.
   * @param {Function} [options.schedule] setTimeout, injectable for tests.
   * @param {Function} [options.cancel] clearTimeout, injectable for tests.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({
    leadMs,
    pause,
    onEnd,
    schedule = (fn, ms) => setTimeout(fn, ms),
    cancel = (id) => clearTimeout(id),
    strict = false,
  }) {
    this.leadMs = ValueCheck.wholeNumber(leadMs, {
      name: 'AlbumEndGuard leadMs', min: 0, max: 5000, fallback: 500, strict,
    });
    this.pause = ValueCheck.func(pause, { name: 'AlbumEndGuard pause', fallback: () => {}, strict });
    this.onEnd = ValueCheck.func(onEnd, { name: 'AlbumEndGuard onEnd', fallback: () => {}, strict });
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
  watch(trackUris) {
    this.cancelTimer();
    const uris = Array.isArray(trackUris) ? trackUris : [];
    this.albumUris = new Set(uris);
    this.lastUri = uris.length > 0 ? uris[uris.length - 1] : null;
    this.ended = false;
  }

  /**
   * Whether a state is playing (or paused on) a track of the watched album.
   *
   * @param {object|null} state The SDK's playback state.
   * @returns {boolean} False when there is no track or no album.
   */
  isOnAlbum(state) {
    const uris = AlbumEndGuard.currentUris(state);
    return uris.some((uri) => this.albumUris.has(uri));
  }

  /**
   * Whether a state is on the watched album's last track.
   *
   * @param {object|null} state The SDK's playback state.
   * @returns {boolean} False when there is no track or no album.
   */
  isLastTrack(state) {
    return this.lastUri !== null && AlbumEndGuard.currentUris(state).includes(this.lastUri);
  }

  /**
   * The URIs of a state's current track.
   *
   * @param {object|null} state
   * @returns {string[]} Empty when there is no current track.
   */
  static currentUris(state) {
    if (!state || !state.track_window || !state.track_window.current_track) {
      return [];
    }
    return AlbumEndGuard.urisOf(state.track_window.current_track);
  }

  /** Stop watching: no album, no pending pause. */
  stopWatching() {
    this.watch([]);
  }

  /**
   * Look at the latest playback state: pause a stray track, or arm, re-time, or disarm the
   * end-of-album pause.
   *
   * @param {object|null} state The SDK's playback state.
   */
  update(state) {
    if (!state) {
      this.cancelTimer();   // the music has gone to another device: its end is not ours to time
    }
    if (this.albumUris.size === 0 || !state || !state.track_window || !state.track_window.current_track) {
      return;
    }
    this.cancelTimer();
    const uris = AlbumEndGuard.urisOf(state.track_window.current_track);
    if (!uris.some((uri) => this.albumUris.has(uri))) {
      if (!state.paused) {
        this.end(AlbumEndGuard.REASON.LEFT_THE_ALBUM, uris);
      }
      return;
    }
    if (state.paused) {
      return;
    }
    this.ended = false;
    if (uris.includes(this.lastUri)) {
      this.armLastTrackPause(state);
    }
  }

  /**
   * The URIs a track may be known by. Spotify may swap in another copy of a track for the
   * listener's country ("relinking"); linked_from then holds the album's own URI.
   *
   * @param {object} track The SDK's current track.
   * @returns {string[]}
   */
  static urisOf(track) {
    return [track.uri, track.linked_from && track.linked_from.uri].filter(Boolean);
  }

  /**
   * Schedule the pause for the lead time before the last track ends.
   *
   * @param {object} state A playing state on the last track.
   */
  armLastTrackPause(state) {
    const waitMs = Math.max(0, state.duration - state.position - this.leadMs);
    this.timer = this.schedule(() => {
      this.timer = null;
      this.end(AlbumEndGuard.REASON.LAST_TRACK_ENDED, AlbumEndGuard.currentUris(state));
    }, waitMs);
  }

  /**
   * Pause, and report the end the first time.
   *
   * @param {string} reason An AlbumEndGuard.REASON.
   * @param {string[]} trackUris The playing track's URIs.
   */
  end(reason, trackUris) {
    this.pause();
    if (!this.ended) {
      this.ended = true;
      this.onEnd(reason, trackUris);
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

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AlbumEndGuard;
}
