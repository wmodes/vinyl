/**
 * RecordKeeper: the albums a listener has played lately, kept between visits.
 *
 * Two lists, newest first: the recents, and the throwbacks (albums pushed off the end of the
 * recents). Playing an album moves it to the top of the recents. Both lists are saved in the
 * storage it is handed, under the keys the app has always used.
 *
 * Usable in the browser as a plain script (defines the global RecordKeeper) and in Node for
 * tests (module.exports). Needs the globals Album and ValueCheck.
 */
class RecordKeeper {
  /** Storage keys, unchanged from earlier versions so existing lists still load. */
  static KEYS = Object.freeze({ recents: 'recents', throwbacks: 'throwbacks' });

  /**
   * @param {object} options
   * @param {Storage} options.storage Where the lists are saved (localStorage in the browser).
   * @param {number} options.recentCount How many albums the recents hold.
   * @param {number} options.throwbackCount How many albums the throwbacks hold.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ storage, recentCount, throwbackCount, strict = false }) {
    this.storage = storage;
    this.recentCount = ValueCheck.wholeNumber(recentCount, {
      name: 'RecordKeeper recentCount', min: 1, max: 100, fallback: 12, strict,
    });
    this.throwbackCount = ValueCheck.wholeNumber(throwbackCount, {
      name: 'RecordKeeper throwbackCount', min: 0, max: 100, fallback: 20, strict,
    });
    this.recentList = this.load(RecordKeeper.KEYS.recents);
    this.throwbackList = this.load(RecordKeeper.KEYS.throwbacks);
  }

  /** @returns {Album[]} The recents, newest first (a copy). */
  recents() {
    return this.recentList.slice();
  }

  /** @returns {Album[]} The throwbacks, newest first (a copy). */
  throwbacks() {
    return this.throwbackList.slice();
  }

  /**
   * Put an album at the top of the recents; albums pushed off the end become the newest
   * throwbacks. An album is never in either list twice.
   *
   * @param {Album} album
   */
  add(album) {
    if (!(album instanceof Album)) {
      console.warn('RecordKeeper add: not an album; ignored.');
      return;
    }
    const others = (list) => list.filter((a) => a.id !== album.id);
    const recents = [album, ...others(this.recentList)];
    const pushedOff = recents.slice(this.recentCount);
    this.recentList = recents.slice(0, this.recentCount);
    const pushedIds = new Set(pushedOff.map((a) => a.id));
    this.throwbackList = [...pushedOff, ...others(this.throwbackList).filter((a) => !pushedIds.has(a.id))]
      .slice(0, this.throwbackCount);
    this.save(RecordKeeper.KEYS.recents, this.recentList);
    this.save(RecordKeeper.KEYS.throwbacks, this.throwbackList);
  }

  /**
   * Read one list; unreadable lists and entries are skipped.
   *
   * @param {string} key
   * @returns {Album[]}
   */
  load(key) {
    try {
      const raw = JSON.parse(this.storage.getItem(key));
      return Array.isArray(raw) ? raw.map((entry) => Album.fromStored(entry)).filter(Boolean) : [];
    } catch (err) {
      console.warn(`RecordKeeper: the saved ${key} list was unreadable; starting it empty.`);
      return [];
    }
  }

  /**
   * Save one list.
   *
   * @param {string} key
   * @param {Album[]} albums
   */
  save(key, albums) {
    try {
      this.storage.setItem(key, JSON.stringify(albums.map((a) => a.toStored())));
    } catch (err) {
      console.warn(`RecordKeeper: the ${key} list could not be saved.`);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RecordKeeper;
}
