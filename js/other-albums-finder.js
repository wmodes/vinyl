/**
 * OtherAlbumsFinder: finds the "Other albums" row: other albums by the artists in a listener's
 * recents (the choosing is OtherAlbumsDealer's), and keeps it for the visit.
 *
 * The first time there are recents, it takes their distinct artists, newest first, as many as
 * the row has places (more could never be dealt in), and deals the row. After that the row stays
 * put: each later find() only swaps out, in place, the albums since played (see
 * OtherAlbumsDealer.refill). Artists played since join at the next visit.
 *
 * Each artist's albums are those Spotify's search ranks first (best-known first), asked once per
 * visit and shuffled once. Albums stored before artist IDs were kept get theirs looked up once
 * and saved back to the record keeper.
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
    this.albumsByArtist = new Map();   // artist ID -> Promise<Album[]>, for this visit
    this.artists = [];                 // the row's artists, as dealt
    this.row = [];                     // the row, as dealt and since refilled
    this.finding = Promise.resolve();  // finds run one at a time, so the row has one history
  }

  /**
   * The row: dealt the first time there are recents, refilled after that.
   *
   * @returns {Promise<Album[]>}
   */
  find() {
    const found = this.finding.then(() => this.findNow());
    this.finding = found.catch(() => {});
    return found;
  }

  /**
   * One find, run after the one before it.
   *
   * @returns {Promise<Album[]>}
   */
  async findNow() {
    const heard = [...this.records.recents(), ...this.records.throwbacks()];
    if (this.row.length === 0) {
      this.artists = await this.recentArtists();
      const artistAlbums = await Promise.all(this.artists.map((artist) => this.albumsOf(artist)));
      this.row = OtherAlbumsDealer.deal({ artistAlbums, heard, count: this.count });
    } else {
      const artistAlbums = await Promise.all(this.artists.map((artist) => this.albumsOf(artist)));
      this.row = OtherAlbumsDealer.refill({ row: this.row, artistAlbums, heard });
    }
    return this.row.slice();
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
   * An artist's best-known albums, asked of Spotify and shuffled once per visit.
   *
   * @param {{id: string, name: string}} artist
   * @returns {Promise<Album[]>}
   */
  albumsOf(artist) {
    if (!this.albumsByArtist.has(artist.id)) {
      const albums = this.api.searchArtistAlbums(artist.id, artist.name, this.albumsPerArtist)
        .then((items) => OtherAlbumsDealer.shuffle(
          items.map((item) => Album.fromSpotify(item)).filter(Boolean),
          this.random,
        ));
      this.albumsByArtist.set(artist.id, albums);
    }
    return this.albumsByArtist.get(artist.id);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = OtherAlbumsFinder;
}
