/**
 * SpotifyApiClient: sends the Spotify Web API requests the turntable needs.
 *
 * Each request gets a fresh access token from the function it is handed. A request that fails
 * is logged as a warning (status and endpoint only, never the listener's data) and reported to
 * the caller as a failure; it never throws, unless `strict` is on.
 *
 * Spotify's player commands answer 200 with a short text that is not JSON (their docs say no
 * body at all), so replies are read as JSON only when they are JSON.
 *
 * Usable in the browser as a plain script (defines the global SpotifyApiClient) and in Node for
 * tests (module.exports). Needs the global ValueCheck.
 */
class SpotifyApiClient {
  /** Spotify's Web API root. */
  static API_URL = 'https://api.spotify.com/v1';

  /** Spotify's most results per page of a search (since February 2026). */
  static SEARCH_PAGE_SIZE = 10;

  /** A Spotify ID: 22 letters and digits. */
  static ID_PATTERN = /^[A-Za-z0-9]{22}$/;

  /**
   * @param {object} options
   * @param {Function} options.getAccessToken Returns a promise of a token, or of null when the
   *   listener must sign in again.
   * @param {Function} [options.onSignedOut] Called when there is no token.
   * @param {Function} [options.fetchFn] fetch(), injectable for tests.
   * @param {boolean} [options.strict=false] Raise on failures instead of warning.
   */
  constructor({
    getAccessToken,
    onSignedOut = () => {},
    fetchFn = (...args) => globalThis.fetch(...args),
    strict = false,
  }) {
    this.strict = strict;
    this.getAccessToken = ValueCheck.func(getAccessToken, {
      name: 'SpotifyApiClient getAccessToken', fallback: async () => null, strict,
    });
    this.onSignedOut = ValueCheck.func(onSignedOut, {
      name: 'SpotifyApiClient onSignedOut', fallback: () => {}, strict,
    });
    this.fetchFn = ValueCheck.func(fetchFn, {
      name: 'SpotifyApiClient fetchFn', fallback: (...args) => globalThis.fetch(...args), strict,
    });
  }

  /**
   * Search Spotify's albums, leaving out singles (Spotify files EPs as singles too). Spotify
   * gives at most 10 results per request, so a larger limit is asked for in pages of 10, and more
   * pages are read while singles leave the results short, up to a maximum.
   *
   * @param {string} query What to search for.
   * @param {number} limit How many albums to return at most, from 1 to 50.
   * @param {number} maxLookedAt At most this many search results are read, singles included,
   *   from 1 to 200.
   * @returns {Promise<object[]>} Spotify's album items; those read before a failure, or none.
   */
  async searchAlbums(query, limit, maxLookedAt) {
    if (typeof query !== 'string' || query.trim() === '') {
      return [];
    }
    const checkedLimit = ValueCheck.wholeNumber(limit, {
      name: 'SpotifyApiClient search limit', min: 1, max: 50, fallback: 10, strict: this.strict,
    });
    const checkedMax = ValueCheck.wholeNumber(maxLookedAt, {
      name: 'SpotifyApiClient search results looked at', min: 1, max: 200, fallback: 30, strict: this.strict,
    });
    const items = [];
    let looked = 0;
    while (items.length < checkedLimit && looked < checkedMax) {
      const pageSize = Math.min(SpotifyApiClient.SEARCH_PAGE_SIZE, checkedLimit - items.length,
        checkedMax - looked);
      const params = new URLSearchParams({
        q: query.trim(), type: 'album', limit: String(pageSize), offset: String(looked),
      });
      const reply = await this.request('GET', `/search?${params}`);
      const page = reply.ok && reply.data && reply.data.albums ? reply.data.albums.items : null;
      if (!Array.isArray(page)) {
        break;
      }
      looked += page.length;
      items.push(...page.filter((item) => item && item.album_type !== 'single'));
      if (page.length < pageSize) {
        break;   // Spotify has no more
      }
    }
    return items;
  }

  /**
   * One album, as Spotify describes it (used to find an album's artist).
   *
   * @param {string} albumId A Spotify album ID.
   * @returns {Promise<object|null>} Spotify's album, or null on failure.
   */
  async getAlbum(albumId) {
    if (!this.isId(albumId, 'album ID')) {
      return null;
    }
    const reply = await this.request('GET', `/albums/${albumId}`);
    return reply.ok && reply.data && typeof reply.data === 'object' ? reply.data : null;
  }

  /**
   * An artist's own albums (proper albums only: no singles or compilations) in Spotify's search
   * order, which puts an artist's best-known albums first. Searches by name, then keeps only the
   * albums whose first artist is this one. Follows the search's pages (at most 10 results each)
   * up to a maximum.
   *
   * @param {string} artistId A Spotify artist ID.
   * @param {string} artistName The artist's name, to search by.
   * @param {number} maxCount At most this many search results are looked at (rounded up to a
   *   whole page); fewer are kept.
   * @returns {Promise<object[]>} Spotify's album items; those read before a failure, or none.
   */
  async searchArtistAlbums(artistId, artistName, maxCount) {
    if (!this.isId(artistId, 'artist ID') || typeof artistName !== 'string' || artistName.trim() === '') {
      return [];
    }
    const max = ValueCheck.wholeNumber(maxCount, {
      name: 'SpotifyApiClient artist albums count', min: 1, max: 200, fallback: 30, strict: this.strict,
    });
    const params = new URLSearchParams({
      q: `artist:"${artistName.replace(/"/g, '').trim()}"`,
      type: 'album',
      limit: String(SpotifyApiClient.SEARCH_PAGE_SIZE),
    });
    const items = [];
    let looked = 0;
    let path = `/search?${params}`;
    while (path && looked < max) {
      const reply = await this.request('GET', path);
      const albums = reply.ok && reply.data ? reply.data.albums : null;
      if (!albums || !Array.isArray(albums.items)) {
        break;
      }
      looked += albums.items.length;
      items.push(...albums.items.filter((item) => item && item.album_type === 'album'
        && Array.isArray(item.artists) && item.artists[0] && item.artists[0].id === artistId));
      path = albums.next ? albums.next.replace(SpotifyApiClient.API_URL, '') : null;
    }
    return items;
  }

  /**
   * The album's playable tracks in album order, following Spotify's pages.
   *
   * @param {string} albumId A Spotify album ID.
   * @returns {Promise<{uri: string, name: string, artist: string, seconds: number}[]>} Empty on
   *   failure; `artist` is the track's artists' names (see artistNames); `seconds` its length
   *   (0 when Spotify gives none).
   */
  async getAlbumTracks(albumId) {
    if (!this.isId(albumId, 'album ID')) {
      return [];
    }
    const tracks = [];
    // With the listener's country (from_token), Spotify marks tracks that cannot be played there
    // (removed, or not licensed) with is_playable: false; those are left out.
    let path = `/albums/${albumId}/tracks?limit=50&market=from_token`;
    while (path) {
      const reply = await this.request('GET', path);
      if (!reply.ok || !reply.data || !Array.isArray(reply.data.items)) {
        return [];
      }
      tracks.push(...reply.data.items
        .filter((item) => item && item.is_playable !== false && typeof item.uri === 'string')
        .map((item) => ({
          uri: item.uri,
          name: typeof item.name === 'string' ? item.name : '',
          artist: SpotifyApiClient.artistNames(item.artists),
          seconds: Number.isFinite(item.duration_ms) && item.duration_ms > 0 ? item.duration_ms / 1000 : 0,
        })));
      path = reply.data.next ? reply.data.next.replace(SpotifyApiClient.API_URL, '') : null;
    }
    return tracks;
  }

  /**
   * The listener's current playback, on whatever device.
   *
   * @returns {Promise<object|null>} Spotify's playback state, or null when nothing is playing
   *   anywhere or the request failed.
   */
  async getPlaybackState() {
    const reply = await this.request('GET', '/me/player');
    return reply.ok ? reply.data : null;
  }

  /**
   * Make a device the one that plays, without starting playback.
   *
   * @param {string} deviceId
   * @returns {Promise<boolean>} Whether Spotify accepted.
   */
  async transferPlayback(deviceId) {
    if (!this.isDeviceId(deviceId)) {
      return false;
    }
    const reply = await this.request('PUT', '/me/player', { device_ids: [deviceId], play: false });
    return reply.ok;
  }

  /**
   * Set shuffle and repeat on a device.
   *
   * @param {PlaybackSettings} settings
   * @param {string} deviceId
   * @returns {Promise<boolean>} Whether Spotify accepted both. Spotify may accept and still not
   *   apply them; check the device's state to be sure.
   */
  async applySettings(settings, deviceId) {
    if (!this.isDeviceId(deviceId)) {
      return false;
    }
    const device = encodeURIComponent(deviceId);
    const shuffle = await this.request('PUT', `/me/player/shuffle?state=${settings.shuffle}&device_id=${device}`);
    const repeat = await this.request('PUT', `/me/player/repeat?state=${settings.repeat}&device_id=${device}`);
    return shuffle.ok && repeat.ok;
  }

  /**
   * Play an album on a device, from a given track or else its first.
   *
   * @param {string} albumId
   * @param {string} deviceId
   * @param {string} [firstTrackUri] The track to start at (the first playable one); without it,
   *   the album's first track, which Spotify refuses when that track cannot be played.
   * @param {number} [positionMs=0] How far into that track to start.
   * @returns {Promise<boolean>} Whether Spotify accepted.
   */
  async playAlbum(albumId, deviceId, firstTrackUri, positionMs = 0) {
    if (!this.isId(albumId, 'album ID') || !this.isDeviceId(deviceId)) {
      return false;
    }
    const startsAtUri = typeof firstTrackUri === 'string' && firstTrackUri.startsWith('spotify:track:');
    const reply = await this.request('PUT', `/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
      context_uri: `spotify:album:${albumId}`,
      offset: startsAtUri ? { uri: firstTrackUri } : { position: 0 },
      position_ms: Number.isFinite(positionMs) && positionMs > 0 ? Math.round(positionMs) : 0,
    });
    return reply.ok;
  }

  /**
   * Send one request.
   *
   * @param {string} method HTTP method.
   * @param {string} path Path under the API root, with any query.
   * @param {object} [body] JSON body.
   * @returns {Promise<{ok: boolean, status: number, data: (object|null)}>} status 0 when the
   *   request could not be sent or there was no token.
   */
  async request(method, path, body) {
    const endpoint = `${method} ${path.split('?')[0]}`;
    const token = await this.getAccessToken();
    if (token === null) {
      this.onSignedOut();
      return this.failure(`Spotify ${endpoint}: not signed in`, 0);
    }
    let response;
    try {
      response = await this.fetchFn(SpotifyApiClient.API_URL + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (err) {
      // The browser's reason (offline, or blocked by an extension), never the listener's data.
      return this.failure(`Spotify ${endpoint} could not be sent: ${SpotifyApiClient.reasonOf(err)}`, 0);
    }
    if (!response.ok) {
      const why = SpotifyApiClient.errorReason(await response.text());
      return this.failure(`Spotify ${endpoint} failed: ${response.status}${why ? ` (${why})` : ''}`, response.status);
    }
    return { ok: true, status: response.status, data: SpotifyApiClient.parseJson(await response.text()) };
  }

  /**
   * A track's artists as one line: their names in Spotify's order, separated by commas. Spotify
   * describes artists the same way in the Web API and in the Playback SDK's player state.
   *
   * @param {{name: string}[]} artists Spotify's artists.
   * @returns {string} '' when there are none.
   */
  static artistNames(artists) {
    if (!Array.isArray(artists)) {
      return '';
    }
    return artists
      .map((artist) => (artist && typeof artist.name === 'string' ? artist.name : ''))
      .filter((name) => name !== '')
      .join(', ');
  }

  /**
   * Spotify's own explanation of a failed request, from its reply: its message, and its reason
   * code when it gives one (for example "Player command failed: Restriction violated, UNKNOWN").
   * Some refusals come as plain text instead (a listener the app's Spotify settings do not let
   * in gets "Check settings on developer.spotify.com/dashboard, the user may not be
   * registered."); then its first line.
   *
   * @param {string} text The reply's body.
   * @returns {string} '' when the reply does not say.
   */
  static errorReason(text) {
    const data = SpotifyApiClient.parseJson(text);
    if (data === null) {
      return typeof text === 'string' ? text.trim().split('\n')[0].trim() : '';
    }
    const error = typeof data.error === 'object' && data.error !== null ? data.error : null;
    if (!error) {
      return '';
    }
    return [error.message, error.reason]
      .filter((part) => typeof part === 'string' && part.trim() !== '')
      .join(', ');
  }

  /**
   * Why a request could not be sent, as the browser says (for example "Failed to fetch").
   *
   * @param {*} err What fetch threw.
   * @returns {string} 'unknown reason' when it says nothing.
   */
  static reasonOf(err) {
    const text = err && typeof err.message === 'string' ? err.message : String(err || '');
    return text.trim() === '' ? 'unknown reason' : text;
  }

  /**
   * Report a failed request: warn (or raise when strict) and describe it.
   *
   * @param {string} message
   * @param {number} status
   * @returns {{ok: false, status: number, data: null}}
   */
  failure(message, status) {
    if (this.strict) {
      throw new Error(message);
    }
    console.warn(message);
    return { ok: false, status, data: null };
  }

  /**
   * Check a Spotify ID, warning (or raising when strict) when it is not one.
   *
   * @param {*} id
   * @param {string} name What the ID is, for the warning.
   * @returns {boolean}
   */
  isId(id, name) {
    if (typeof id === 'string' && SpotifyApiClient.ID_PATTERN.test(id)) {
      return true;
    }
    ValueCheck.reject(`SpotifyApiClient: ${name} must be a Spotify ID`, false, this.strict);
    return false;
  }

  /**
   * Check a device ID (Spotify does not document their form: any text that is not empty).
   *
   * @param {*} deviceId
   * @returns {boolean}
   */
  isDeviceId(deviceId) {
    return ValueCheck.text(deviceId, {
      name: 'SpotifyApiClient device ID', fallback: null, strict: this.strict,
    }) !== null;
  }

  /**
   * A reply body as JSON, or null when it is empty or not JSON.
   *
   * @param {string} text
   * @returns {object|null}
   */
  static parseJson(text) {
    if (!text) {
      return null;
    }
    try {
      return JSON.parse(text);
    } catch (err) {
      return null;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SpotifyApiClient;
}
