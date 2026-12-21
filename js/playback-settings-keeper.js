/**
 * PlaybackSettingsKeeper: sets the listener's shuffle and repeat aside for an album, and puts
 * them back afterwards.
 *
 * Spotify keeps one shuffle and one repeat per listener, so playing an album in order changes
 * the listener's own settings. The keeper holds the first settings it is given until they are
 * put back, and only counts them as put back when the device reports them: Spotify answers OK
 * even when it does not apply a change (it ignores shuffle while Autoplay is playing).
 *
 * Usable in the browser as a plain script (defines the global PlaybackSettingsKeeper) and in
 * Node for tests (module.exports). Needs the global ValueCheck.
 */
class PlaybackSettingsKeeper {
  /** What restore() reports. */
  static RESTORE = Object.freeze({
    NOTHING: 'nothing',         // no settings were saved
    RESTORED: 'restored',       // put back, and the device reports them
    NOT_APPLIED: 'not-applied', // asked for, but the device does not report them; still saved
  });

  /**
   * @param {object} options
   * @param {SpotifyApiClient} options.api Sends the settings.
   * @param {SpotifyPlaybackDevice} options.device Reports whether they took.
   * @param {PlaybackSettings} options.albumOrder The settings an album plays with.
   * @param {number} options.confirmTimeoutMs How long to wait for the device to report them.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ api, device, albumOrder, confirmTimeoutMs, strict = false }) {
    this.api = api;
    this.device = device;
    this.albumOrder = albumOrder;
    this.confirmTimeoutMs = ValueCheck.wholeNumber(confirmTimeoutMs, {
      name: 'PlaybackSettingsKeeper confirmTimeoutMs', min: 0, max: 60000, fallback: 3000, strict,
    });
    this.saved = null;
  }

  /**
   * Save the listener's settings, unless some are already saved and not yet put back (those are
   * the listener's own; later ones may be the album order this keeper set).
   *
   * @param {PlaybackSettings|null} settings Null is ignored.
   */
  remember(settings) {
    if (this.saved === null && settings !== null) {
      this.saved = settings;
    }
  }

  /** @returns {PlaybackSettings|null} The saved settings, if any. */
  savedSettings() {
    return this.saved;
  }

  /**
   * Set album order (no shuffle, no repeat) on a device.
   *
   * @param {string} deviceId
   * @returns {Promise<boolean>} Whether Spotify accepted.
   */
  async setAlbumOrder(deviceId) {
    return this.api.applySettings(this.albumOrder, deviceId);
  }

  /**
   * Put the saved settings back on a device, and keep them saved unless the device reports them.
   *
   * @param {string} deviceId
   * @returns {Promise<string>} One of PlaybackSettingsKeeper.RESTORE.
   */
  async restore(deviceId) {
    const RESTORE = PlaybackSettingsKeeper.RESTORE;
    if (this.saved === null) {
      return RESTORE.NOTHING;
    }
    const wanted = this.saved;
    await this.api.applySettings(wanted, deviceId);
    const state = await this.device.waitForState((s) => wanted.matches(s), this.confirmTimeoutMs);
    if (state === null) {
      return RESTORE.NOT_APPLIED;
    }
    this.saved = null;
    return RESTORE.RESTORED;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PlaybackSettingsKeeper;
}
