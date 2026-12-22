/**
 * SearchKeeper: a listener's last few album searches and what each found, kept between visits,
 * to fill the Browse panel before the visit's first search.
 *
 * Newest first. Searching the same words again (in any capitals) moves that search to the top
 * with its new results, so no search is kept twice. A search that found nothing is not kept.
 * Everything is saved in the storage it is handed.
 *
 * Usable in the browser as a plain script (defines the global SearchKeeper) and in Node for
 * tests (module.exports). Needs the globals Album and ValueCheck.
 */
class SearchKeeper {
  /** The storage key. */
  static KEY = 'savedSearches';

  /**
   * @param {object} options
   * @param {Storage} options.storage Where the searches are saved (localStorage in the browser).
   * @param {number} options.count How many searches are kept.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ storage, count, strict = false }) {
    this.storage = storage;
    this.count = ValueCheck.wholeNumber(count, {
      name: 'SearchKeeper count', min: 1, max: 20, fallback: 4, strict,
    });
    this.list = this.load().slice(0, this.count);
  }

  /** @returns {{query: string, albums: Album[]}[]} The searches, newest first (copies). */
  searches() {
    return this.list.map((search) => ({ query: search.query, albums: search.albums.slice() }));
  }

  /**
   * Keep a search and what it found, at the top.
   *
   * @param {string} query The words searched for.
   * @param {Album[]} albums What the search found.
   */
  add(query, albums) {
    if (typeof query !== 'string' || query.trim() === '' || !Array.isArray(albums)) {
      console.warn('SearchKeeper add: not a search; ignored.');
      return;
    }
    const found = albums.filter((album) => album instanceof Album);
    if (found.length === 0) {
      return;
    }
    const words = query.trim();
    const same = (search) => search.query.toLowerCase() === words.toLowerCase();
    this.list = [{ query: words, albums: found }, ...this.list.filter((search) => !same(search))]
      .slice(0, this.count);
    this.save();
  }

  /**
   * Read the saved searches; an unreadable store starts empty, and unreadable entries and albums
   * are skipped.
   *
   * @returns {{query: string, albums: Album[]}[]}
   */
  load() {
    try {
      const raw = JSON.parse(this.storage.getItem(SearchKeeper.KEY));
      if (!Array.isArray(raw)) {
        return [];
      }
      return raw
        .filter((entry) => entry && typeof entry.query === 'string' && entry.query.trim() !== ''
          && Array.isArray(entry.albums))
        .map((entry) => ({
          query: entry.query.trim(),
          albums: entry.albums.map((stored) => Album.fromStored(stored)).filter(Boolean),
        }))
        .filter((search) => search.albums.length > 0);
    } catch (err) {
      console.warn('SearchKeeper: the saved searches were unreadable; starting them over.');
      return [];
    }
  }

  /** Save the searches. */
  save() {
    const stored = this.list.map((search) => ({
      query: search.query,
      albums: search.albums.map((album) => album.toStored()),
    }));
    try {
      this.storage.setItem(SearchKeeper.KEY, JSON.stringify(stored));
    } catch (err) {
      console.warn('SearchKeeper: the searches could not be saved.');
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SearchKeeper;
}
