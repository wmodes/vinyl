/**
 * RecommendedAlbumsKeeper: the albums recommended for each album played, kept between visits for
 * a while, so neither the recommender nor Spotify is asked again every time the page opens.
 *
 * Usable in the browser as a plain script (defines the global RecommendedAlbumsKeeper) and in
 * Node for tests (module.exports). Needs the globals Album and ValueCheck.
 */
class RecommendedAlbumsKeeper {
  /** The storage key. */
  static KEY = 'recommendedAlbums';

  /**
   * @param {object} options
   * @param {Storage} options.storage Where they are saved (localStorage in the browser).
   * @param {number} options.keptDays How long they are good for.
   * @param {number} options.keptCount For how many albums played they are kept; the oldest go.
   * @param {Function} [options.now] Milliseconds now, injectable for tests.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ storage, keptDays, keptCount, now = Date.now, strict = false }) {
    this.storage = storage;
    this.keptMs = 24 * 60 * 60 * 1000 * ValueCheck.wholeNumber(keptDays, {
      name: 'RecommendedAlbumsKeeper keptDays', min: 0, max: 365, fallback: 7, strict,
    });
    this.keptCount = ValueCheck.wholeNumber(keptCount, {
      name: 'RecommendedAlbumsKeeper keptCount', min: 1, max: 200, fallback: 29, strict,
    });
    this.now = now;
    this.entries = this.load();
  }

  /**
   * @param {string} playedId The Spotify ID of an album played.
   * @returns {Album[]|null} What was recommended for it, or null when nothing (still) is.
   */
  get(playedId) {
    const entry = this.entries.find((kept) => kept.playedId === playedId);
    return entry && this.isFresh(entry) ? entry.albums.slice() : null;
  }

  /**
   * @param {string} playedId The Spotify ID of an album played.
   * @param {Album[]} albums What is recommended for it.
   */
  add(playedId, albums) {
    this.entries = [
      { playedId, at: this.now(), albums: albums.slice() },
      ...this.entries.filter((entry) => entry.playedId !== playedId && this.isFresh(entry)),
    ].slice(0, this.keptCount);
    this.save();
  }

  /** @returns {boolean} Whether an entry is still good. */
  isFresh(entry) {
    return this.now() - entry.at < this.keptMs;
  }

  /** @returns {{playedId: string, at: number, albums: Album[]}[]} Unreadable ones are skipped. */
  load() {
    try {
      const raw = JSON.parse(this.storage.getItem(RecommendedAlbumsKeeper.KEY));
      if (!Array.isArray(raw)) {
        return [];
      }
      return raw
        .filter((entry) => entry && typeof entry.playedId === 'string' && Number.isFinite(entry.at)
          && Array.isArray(entry.albums))
        .map((entry) => ({ ...entry, albums: entry.albums.map((stored) => Album.fromStored(stored)).filter(Boolean) }));
    } catch (err) {
      console.warn('RecommendedAlbumsKeeper: the saved recommendations were unreadable; starting them over.');
      return [];
    }
  }

  /** Save them. */
  save() {
    const stored = this.entries.map((entry) => ({ ...entry, albums: entry.albums.map((album) => album.toStored()) }));
    try {
      this.storage.setItem(RecommendedAlbumsKeeper.KEY, JSON.stringify(stored));
    } catch (err) {
      console.warn('RecommendedAlbumsKeeper: the recommendations could not be saved.');
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RecommendedAlbumsKeeper;
}
