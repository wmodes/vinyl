/**
 * Album: one album, as one frozen value.
 *
 * Every part of the app that shows, stores, or plays an album uses this value, so they all agree
 * on its shape. Made from a Spotify search result or from a stored recents entry.
 *
 * Usable in the browser as a plain script (defines the global Album) and in Node for tests
 * (module.exports).
 */
class Album {
  /** A Spotify ID: 22 letters and digits. */
  static ID_PATTERN = /^[A-Za-z0-9]{22}$/;

  /**
   * @param {object} album
   * @param {string} album.id The Spotify album ID.
   * @param {string} album.name The album's title.
   * @param {string} [album.artist=''] The first artist's name.
   * @param {string} [album.imageUrl=''] The cover image's address.
   * @param {string} [album.year=''] The release year.
   * @throws {TypeError} For a bad ID or a missing name: a bad album is never made.
   */
  constructor({ id, name, artist = '', imageUrl = '', year = '' }) {
    if (typeof id !== 'string' || !Album.ID_PATTERN.test(id)) {
      throw new TypeError('Album: id must be a Spotify ID');
    }
    if (typeof name !== 'string' || name.trim() === '') {
      throw new TypeError('Album: name must be text');
    }
    this.id = id;
    this.name = name;
    this.artist = typeof artist === 'string' ? artist : '';
    this.imageUrl = typeof imageUrl === 'string' ? imageUrl : '';
    this.year = typeof year === 'string' ? year : '';
    Object.freeze(this);
  }

  /**
   * An album from a Spotify album item (a search result).
   *
   * @param {object} item
   * @returns {Album|null} Null when the item is not a usable album.
   */
  static fromSpotify(item) {
    if (!item || typeof item !== 'object') {
      return null;
    }
    return Album.tryMake({
      id: item.id,
      name: item.name,
      artist: Array.isArray(item.artists) && item.artists[0] ? item.artists[0].name : '',
      imageUrl: Array.isArray(item.images) && item.images[0] ? item.images[0].url : '',
      year: typeof item.release_date === 'string' ? item.release_date.slice(0, 4) : '',
    });
  }

  /**
   * An album from its stored form (see toStored()).
   *
   * @param {object} stored
   * @returns {Album|null} Null when the entry is not a usable album.
   */
  static fromStored(stored) {
    if (!stored || typeof stored !== 'object') {
      return null;
    }
    return Album.tryMake({
      id: stored.id, name: stored.name, artist: stored.artist, imageUrl: stored.image, year: stored.year,
    });
  }

  /**
   * The album's stored form. The field names are the ones the app has always stored, so
   * listeners' existing recents still load.
   *
   * @returns {{id: string, name: string, artist: string, image: string, year: string}}
   */
  toStored() {
    return { id: this.id, name: this.name, artist: this.artist, image: this.imageUrl, year: this.year };
  }

  /**
   * Make an album, or null if the fields are bad.
   *
   * @param {object} fields Constructor fields.
   * @returns {Album|null}
   */
  static tryMake(fields) {
    try {
      return new Album(fields);
    } catch (err) {
      return null;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Album;
}
