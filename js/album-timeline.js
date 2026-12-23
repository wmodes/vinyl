/**
 * AlbumTimeline: an album's tracks laid end to end, as one frozen value: how long the album runs
 * and where in it each track starts. A record's needle crosses the side at the album's pace, so
 * this is what says how far across the needle is.
 *
 * Usable in the browser as a plain script (defines the global AlbumTimeline) and in Node for
 * tests (module.exports).
 */
class AlbumTimeline {
  /**
   * @param {{uri: string, seconds: number}[]} tracks The album's tracks, in album order.
   * @throws {TypeError} For a track without a URI or a length: a bad timeline is never made.
   */
  constructor(tracks) {
    if (!Array.isArray(tracks) || !tracks.every((t) => t && typeof t.uri === 'string' && t.uri !== ''
      && Number.isFinite(t.seconds) && t.seconds >= 0)) {
      throw new TypeError('AlbumTimeline: tracks must each have a URI and a length in seconds');
    }
    const starts = new Map();
    let total = 0;
    for (const track of tracks) {
      if (!starts.has(track.uri)) {
        starts.set(track.uri, total);
      }
      total += track.seconds;
    }
    this.starts = starts;
    this.totalSeconds = total;
    Object.freeze(this);
  }

  /**
   * How far into the album a moment of playback is.
   *
   * @param {string[]} trackUris The playing track's URIs (its own, and the album's when Spotify
   *   relinked it); the first on the album counts.
   * @param {number} positionMs How far into the track, in milliseconds.
   * @returns {number|null} Seconds from the album's start, up to its end; null when the track is
   *   not on the album.
   */
  elapsedSeconds(trackUris, positionMs) {
    const uri = (Array.isArray(trackUris) ? trackUris : []).find((u) => this.starts.has(u));
    if (uri === undefined) {
      return null;
    }
    const into = Number.isFinite(positionMs) ? Math.max(0, positionMs / 1000) : 0;
    return Math.min(this.totalSeconds, this.starts.get(uri) + into);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AlbumTimeline;
}
