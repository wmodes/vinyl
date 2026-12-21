/**
 * PlaybackSettings: a listener's shuffle and repeat, as one frozen value.
 *
 * Spotify keeps one shuffle and one repeat per listener's playback, shared by every device that
 * takes it over. To play an album in order the app turns both off, and puts the listener's own
 * back afterwards; this value is what gets saved and compared.
 *
 * Usable in the browser as a plain script (defines the global PlaybackSettings) and in Node for
 * tests (module.exports).
 */
class PlaybackSettings {
  /**
   * Repeat modes as the Web API names them. The Web Playback SDK reports repeat as a number:
   * the index in this list.
   */
  static REPEAT_MODES = Object.freeze(['off', 'context', 'track']);

  /** Album order: no shuffle, no repeat. */
  static ALBUM_ORDER = new PlaybackSettings({ shuffle: false, repeat: 'off' });

  /**
   * @param {object} settings
   * @param {boolean} settings.shuffle Whether shuffle is on.
   * @param {string} settings.repeat One of PlaybackSettings.REPEAT_MODES.
   * @throws {TypeError} For anything else: a bad value is never made.
   */
  constructor({ shuffle, repeat }) {
    if (typeof shuffle !== 'boolean') {
      throw new TypeError('PlaybackSettings: shuffle must be true or false');
    }
    if (!PlaybackSettings.REPEAT_MODES.includes(repeat)) {
      throw new TypeError(`PlaybackSettings: repeat must be one of ${PlaybackSettings.REPEAT_MODES.join(', ')}`);
    }
    this.shuffle = shuffle;
    this.repeat = repeat;
    Object.freeze(this);
  }

  /**
   * The settings in a Web API playback state (GET /me/player).
   *
   * @param {object|null} apiState
   * @returns {PlaybackSettings|null} Null when there is no state or it lacks the settings.
   */
  static fromApiState(apiState) {
    if (!apiState || typeof apiState.shuffle_state !== 'boolean'
        || !PlaybackSettings.REPEAT_MODES.includes(apiState.repeat_state)) {
      return null;
    }
    return new PlaybackSettings({ shuffle: apiState.shuffle_state, repeat: apiState.repeat_state });
  }

  /**
   * The settings in a Web Playback SDK state.
   *
   * @param {object|null} deviceState
   * @returns {PlaybackSettings|null} Null when there is no state or it lacks the settings.
   */
  static fromDeviceState(deviceState) {
    if (!deviceState || typeof deviceState.shuffle !== 'boolean') {
      return null;
    }
    const repeat = PlaybackSettings.REPEAT_MODES[deviceState.repeat_mode];
    if (repeat === undefined) {
      return null;
    }
    return new PlaybackSettings({ shuffle: deviceState.shuffle, repeat });
  }

  /**
   * Whether a Web Playback SDK state shows these settings.
   *
   * @param {object|null} deviceState
   * @returns {boolean}
   */
  matches(deviceState) {
    const reported = PlaybackSettings.fromDeviceState(deviceState);
    return reported !== null && reported.shuffle === this.shuffle && reported.repeat === this.repeat;
  }

  /** @returns {string} For logs, e.g. "shuffle on, repeat off". */
  describe() {
    return `shuffle ${this.shuffle ? 'on' : 'off'}, repeat ${this.repeat}`;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PlaybackSettings;
}
