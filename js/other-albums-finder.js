/**
 * OtherAlbumsFinder: finds the "Other albums" row: other albums by the artists in a listener's
 * recents (the choosing is OtherAlbumsDealer's).
 *
 * deal() shuffles and deals a fresh row (the app deals when the listening has changed since the
 * last deal): the distinct artists of the recents, newest first, as many as the row has places (more
 * could never be dealt in), each artist's albums shuffled anew. refill() keeps that row and only
 * swaps out, in place, the albums since played, from the same deal's piles (see
 * OtherAlbumsDealer.refill).
 *
 * Each artist's albums are those Spotify's search ranks first (best-known first), asked once per
 * page visit and kept. Albums stored before artist IDs were kept get theirs looked up once and
 * saved back to the record keeper.
 *
 * Usable in the browser as a plain script (defines the global OtherAlbumsFinder) and in Node for
 * tests (module.exports). Needs the globals Album, OtherAlbumsDealer and ValueCheck.
 */
class OtherAlbumsFinder {
  /**
   * @param {object} options
   * @param {SpotifyApiClient} options.api For the artist lookups and their albums.
   * @param {RecordKeeper} options.records The listener's recents and throwbacks.
   * @param {number} options.count How many albums the row holds.
   * @param {number} options.albumsPerArtist How many of each artist's search results to look at.
   * @param {Function} [options.random] Math.random, injectable for tests.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ api, records, count, albumsPerArtist, random = Math.random, strict = false }) {
    this.api = api;
    this.records = records;
    this.count = ValueCheck.wholeNumber(count, {
      name: 'OtherAlbumsFinder count', min: 1, max: 50, fallback: 8, strict,
    });
    this.albumsPerArtist = ValueCheck.wholeNumber(albumsPerArtist, {
      name: 'OtherAlbumsFinder albumsPerArtist', min: 1, max: 200, fallback: 30, strict,
    });
    this.random = random;
    this.albumsByArtist = new Map();   // artist ID -> Promise<Album[]>, for this page visit
    this.piles = [];                   // the last deal's piles, shuffled, artists newest first
    this.row = [];                     // the row, as dealt and since refilled
    this.working = Promise.resolve();  // deals and refills run one at a time, in order
  }

  /**
   * Shuffle and deal a fresh row, from the artists in the recents now.
   *
   * @returns {Promise<Album[]>}
   */
  deal() {
    return this.inTurn(async () => {
      const artists = await this.recentArtists();
      const albums = await Promise.all(artists.map((artist) => this.albumsOf(artist)));
      this.piles = albums.map((artistAlbums) => OtherAlbumsDealer.shuffle(artistAlbums, this.random));
      this.row = OtherAlbumsDealer.deal({ artistAlbums: this.piles, heard: this.heard(), count: this.count });
      return this.row.slice();
    });
  }

  /**
   * Keep the row, swapping out, in place, the albums since played, from the last deal's piles.
   * With no row dealt yet, deal one.
   *
   * @returns {Promise<Album[]>}
   */
  refill() {
    if (this.row.length === 0) {
      return this.deal();
    }
    return this.inTurn(async () => {
      this.row = OtherAlbumsDealer.refill({ row: this.row, artistAlbums: this.piles, heard: this.heard() });
      return this.row.slice();
    });
  }

  /**
   * Run a deal or a refill after the ones before it, so the row has one history.
   *
   * @param {Function} work Returns a promise of the row.
   * @returns {Promise<Album[]>}
   */
  inTurn(work) {
    const done = this.working.then(work);
    this.working = done.catch(() => {});
    return done;
  }

  /** @returns {Album[]} Every album the listener has played (recents and throwbacks). */
  heard() {
    return [...this.records.recents(), ...this.records.throwbacks()];
  }

  /**
   * The distinct artists of the recents, newest first, up to the row's size. Albums without an
   * artist ID get it looked up (and saved); those whose lookup fails are passed over.
   *
   * @returns {Promise<{id: string, name: string}[]>}
   */
  async recentArtists() {
    const artists = [];
    for (const album of this.records.recents()) {
      if (artists.length >= this.count) {
        break;
      }
      const id = album.artistId || await this.lookUpArtistId(album);
      if (id && !artists.some((artist) => artist.id === id)) {
        artists.push({ id, name: album.artist });
      }
    }
    return artists;
  }

  /**
   * Find an album's artist ID, and save it with the album.
   *
   * @param {Album} album
   * @returns {Promise<string>} '' when Spotify did not say.
   */
  async lookUpArtistId(album) {
    const item = await this.api.getAlbum(album.id);
    const filled = album.withArtistId(item && Array.isArray(item.artists) && item.artists[0] ? item.artists[0].id : '');
    if (filled.artistId) {
      this.records.update(filled);
    }
    return filled.artistId;
  }

  /**
   * An artist's best-known albums, in Spotify's order, asked once per page visit.
   *
   * @param {{id: string, name: string}} artist
   * @returns {Promise<Album[]>}
   */
  albumsOf(artist) {
    if (!this.albumsByArtist.has(artist.id)) {
      const albums = this.api.searchArtistAlbums(artist.id, artist.name, this.albumsPerArtist)
        .then((items) => items.map((item) => Album.fromSpotify(item)).filter(Boolean));
      this.albumsByArtist.set(artist.id, albums);
    }
    return this.albumsByArtist.get(artist.id);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = OtherAlbumsFinder;
}
