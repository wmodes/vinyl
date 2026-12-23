/**
 * LabelCopy: what is printed on a record's label, as one frozen value.
 *
 * The album's title, artist, record company and year, and its songs with their lengths. It
 * also holds the label's derived lines (side A's songs, a catalog number, the copyright line),
 * so every part that prints or reads the label agrees on them. Made from Spotify's full album
 * (GET /albums/{id}); the Album the listener chose fills in what Spotify leaves out.
 *
 * Usable in the browser as a plain script (defines the global LabelCopy) and in Node for tests
 * (module.exports).
 */
class LabelCopy {
  /**
   * @param {object} copy
   * @param {string} copy.id The Spotify album ID.
   * @param {string} copy.title
   * @param {string} [copy.artist='']
   * @param {string} [copy.company=''] The record company (Spotify's album `label`).
   * @param {string} [copy.year='']
   * @param {{name: string, seconds: number}[]} [copy.songs=[]] In album order.
   * @throws {TypeError} For a missing ID or title, or a bad song: a bad copy is never made.
   */
  constructor({ id, title, artist = '', company = '', year = '', songs = [] }) {
    if (typeof id !== 'string' || id === '') {
      throw new TypeError('LabelCopy: id must be text');
    }
    if (typeof title !== 'string' || title.trim() === '') {
      throw new TypeError('LabelCopy: title must be text');
    }
    if (!Array.isArray(songs) || !songs.every((s) => s && typeof s.name === 'string'
      && Number.isFinite(s.seconds) && s.seconds >= 0)) {
      throw new TypeError('LabelCopy: songs must each have a name and a length in seconds');
    }
    this.id = id;
    this.title = title.trim();
    this.artist = typeof artist === 'string' ? artist.trim() : '';
    this.company = typeof company === 'string' ? company.trim() : '';
    this.year = typeof year === 'string' ? year.trim() : '';
    this.songs = Object.freeze(songs.map((s) => Object.freeze({ name: s.name, seconds: s.seconds })));
    Object.freeze(this);
  }

  /**
   * A label from Spotify's full album, with the chosen Album filling in what it lacks. With no
   * reply from Spotify, the label has the Album's title, artist and year only.
   *
   * @param {object|null} data Spotify's album (GET /albums/{id}), or null.
   * @param {Album} album The album as chosen.
   * @returns {LabelCopy}
   */
  static fromSpotify(data, album) {
    const reply = data && typeof data === 'object' ? data : {};
    const items = reply.tracks && Array.isArray(reply.tracks.items) ? reply.tracks.items : [];
    const songs = items
      .filter((item) => item && typeof item.name === 'string' && Number.isFinite(item.duration_ms))
      .map((item) => ({ name: item.name, seconds: Math.max(0, item.duration_ms / 1000) }));
    const text = (value, fallback) => (typeof value === 'string' && value.trim() !== '' ? value : fallback);
    return new LabelCopy({
      id: album.id,
      title: text(reply.name, album.name),
      artist: text(Array.isArray(reply.artists) && reply.artists[0] ? reply.artists[0].name : '', album.artist),
      company: text(reply.label, ''),
      year: text(typeof reply.release_date === 'string' ? reply.release_date.slice(0, 4) : '', album.year),
      songs,
    });
  }

  /**
   * Side A: the songs whose middle falls in the first half of the album's running time, as a
   * record is cut into two sides of about equal length.
   *
   * @returns {{name: string, seconds: number}[]}
   */
  sideA() {
    const total = this.songs.reduce((sum, s) => sum + s.seconds, 0);
    let start = 0;
    return this.songs.filter((s) => {
      const middle = start + s.seconds / 2;
      start += s.seconds;
      return middle < total / 2;
    });
  }

  /**
   * A number that stands for the album, from its artist and title (capitals ignored), so every
   * edition of an album, whatever its Spotify ID, gets the same one. It picks the catalog number
   * and the label the record is pressed with.
   *
   * @returns {number} A whole number from 0 to 2^32 - 1 (FNV-1a).
   */
  albumHash() {
    let hash = 2166136261;
    for (const ch of `${this.artist.toLowerCase()}\n${this.title.toLowerCase()}`) {
      hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
    }
    return hash;
  }

  /**
   * A made-up catalog number: the record company's initials (LP when there is none) and four
   * digits from the album's hash, so an album always gets the same one.
   *
   * @returns {string}
   */
  catalogNumber() {
    const initials = this.company.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('').slice(0, 3) || 'LP';
    return `${initials} ${1000 + (this.albumHash() % 9000)}`;
  }

  /** @returns {string} The copyright line: ℗, the year and the record company, as known. */
  copyright() {
    return ['℗', this.year, this.company].filter(Boolean).join(' ');
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LabelCopy;
}
