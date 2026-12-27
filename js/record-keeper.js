/**
 * RecordKeeper: the albums a listener has played lately, kept between visits.
 *
 * Two lists, newest first: the recents, and the throwbacks (albums pushed off the end of the
 * recents). Playing an album moves it to the top of the recents and counts the play. "Jump back
 * in" is the throwbacks, most played first. Everything is saved in the storage it is handed,
 * under the keys the app has always used (and one new key for the play counts).
 *
 * Usable in the browser as a plain script (defines the global RecordKeeper) and in Node for
 * tests (module.exports). Needs the globals Album and ValueCheck.
 */
class RecordKeeper {
  /** Storage keys, unchanged from earlier versions so existing lists still load. */
  static KEYS = Object.freeze({ recents: 'recents', throwbacks: 'throwbacks', playCounts: 'playCounts' });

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
    this.playCounts = this.loadPlayCounts();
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
   * "Jump back in": the throwbacks, most played first; equal counts keep newest first.
   *
   * @param {number} count How many to give.
   * @returns {Album[]}
   */
  jumpBackIn(count) {
    return this.throwbackList
      .map((album, order) => ({ album, order, plays: this.playsOf(album.id) }))
      .sort((a, b) => b.plays - a.plays || a.order - b.order)
      .slice(0, Math.max(0, count))
      .map((entry) => entry.album);
  }

  /**
   * Every album kept, most played first; equal counts keep the most recently played first.
   *
   * @returns {Album[]}
   */
  mostPlayed() {
    return [...this.recentList, ...this.throwbackList]
      .map((album, order) => ({ album, order, plays: this.playsOf(album.id) }))
      .sort((a, b) => b.plays - a.plays || a.order - b.order)
      .map((entry) => entry.album);
  }

  /**
   * How many times an album has been played (counted since play counting began).
   *
   * @param {string} albumId
   * @returns {number}
   */
  playsOf(albumId) {
    return this.playCounts[albumId] || 0;
  }

  /**
   * Replace a stored album with a newer copy of it (for example, with its artist ID filled in).
   * Its place in the lists does not change.
   *
   * @param {Album} album
   */
  update(album) {
    if (!(album instanceof Album)) {
      console.warn('RecordKeeper update: not an album; ignored.');
      return;
    }
    const swap = (list) => list.map((a) => (a.id === album.id ? album : a));
    this.recentList = swap(this.recentList);
    this.throwbackList = swap(this.throwbackList);
    this.save(RecordKeeper.KEYS.recents, this.recentList);
    this.save(RecordKeeper.KEYS.throwbacks, this.throwbackList);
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
    this.playCounts = { ...this.playCounts, [album.id]: this.playsOf(album.id) + 1 };
    this.savePlayCounts();
  }

  /**
   * Read the play counts; an unreadable store starts them at nothing.
   *
   * @returns {Object<string, number>} Album ID to count.
   */
  loadPlayCounts() {
    try {
      const raw = JSON.parse(this.storage.getItem(RecordKeeper.KEYS.playCounts));
      const counts = {};
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        for (const [id, plays] of Object.entries(raw)) {
          if (Album.ID_PATTERN.test(id) && Number.isInteger(plays) && plays > 0) {
            counts[id] = plays;
          }
        }
      }
      return counts;
    } catch (err) {
      console.warn('RecordKeeper: the saved play counts were unreadable; starting them over.');
      return {};
    }
  }

  /** Save the play counts. */
  savePlayCounts() {
    try {
      this.storage.setItem(RecordKeeper.KEYS.playCounts, JSON.stringify(this.playCounts));
    } catch (err) {
      console.warn('RecordKeeper: the play counts could not be saved.');
    }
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
