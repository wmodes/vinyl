/**
 * AlbumSides: an album's sides, as one frozen value: which tracks are on each side, which side a
 * track is on, and which sides share a record. Sides are counted from 1, as labels count them:
 * 1 and 2 are the first record, 3 and 4 the second.
 *
 * Usable in the browser as a plain script (defines the global AlbumSides) and in Node for tests
 * (module.exports). Needs the globals AlbumTimeline and SideDivider.
 */
class AlbumSides {
  /**
   * @param {{uri: string, name: string, artist: string, seconds: number}[][]} sides Each side's
   *   tracks, in album order (from a SideDivider).
   * @throws {TypeError} For no sides, or a side without tracks: bad sides are never made.
   */
  constructor(sides) {
    if (!Array.isArray(sides) || sides.length === 0 || !sides.every((side) => Array.isArray(side) && side.length > 0)) {
      throw new TypeError('AlbumSides: there must be a side, and each must have a track');
    }
    this.sides = Object.freeze(sides.map((tracks) => Object.freeze({
      first: Object.freeze({ name: tracks[0].name, artist: tracks[0].artist }),
      uris: Object.freeze(tracks.map((track) => track.uri)),
      timeline: new AlbumTimeline(tracks),
    })));
    this.count = this.sides.length;
    Object.freeze(this);
  }

  /** @param {number} side @returns {string[]} The side's track URIs, in order (a copy). */
  trackUris(side) {
    return [...this.at(side).uris];
  }

  /** @param {number} side @returns {{name: string, artist: string}} The side's first track. */
  firstTrack(side) {
    return { ...this.at(side).first };
  }

  /** @param {number} side @returns {AlbumTimeline} The side's tracks laid end to end. */
  timeline(side) {
    return this.at(side).timeline;
  }

  /**
   * The side a track is on.
   *
   * @param {string[]} trackUris The track's URIs (its own, and the album's when relinked).
   * @returns {number|null} null when it is not on the album.
   */
  sideOf(trackUris) {
    const index = this.sides.findIndex(({ uris }) => uris.some((uri) => trackUris.includes(uri)));
    return index < 0 ? null : index + 1;
  }

  /**
   * Whether two sides are the two faces of one record.
   *
   * @param {number} one
   * @param {number} other
   * @returns {boolean}
   */
  static onSameRecord(one, other) {
    const record = (side) => Math.ceil(side / SideDivider.SIDES_PER_RECORD);
    return record(one) === record(other);
  }

  /** @param {number} side @returns {object} That side. @throws {RangeError} When there is none. */
  at(side) {
    const found = this.sides[side - 1];
    if (!found) {
      throw new RangeError(`AlbumSides: there is no side ${side}`);
    }
    return found;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AlbumSides;
}
