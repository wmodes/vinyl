import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

/**
 * AnswerKeeper: keeps the picks for each album for a while, in a file, so they outlast a restart.
 * It knows albums only; who asked is never kept.
 */
export class AnswerKeeper {
  /**
   * @param {object} options
   * @param {string} options.file Where the answers are kept.
   * @param {number} options.keptDays How long each is good for.
   * @param {number} options.keptCount How many are kept at most.
   * @param {Function} [options.now] Milliseconds now, injectable for tests.
   */
  constructor({ file, keptDays, keptCount, now = Date.now }) {
    this.file = file;
    this.keptMs = keptDays * 24 * 60 * 60 * 1000;
    this.keptCount = keptCount;
    this.now = now;
    this.answers = this.load();
  }

  /**
   * @param {string} album
   * @param {string} artist
   * @returns {object[]|null} The picks, or null when there are none or they are too old.
   */
  get(album, artist) {
    const kept = this.answers.get(AnswerKeeper.keyOf(album, artist));
    return kept && this.isFresh(kept) ? structuredClone(kept.picks) : null;
  }

  /**
   * @param {string} album
   * @param {string} artist
   * @param {object[]} picks
   */
  add(album, artist, picks) {
    const key = AnswerKeeper.keyOf(album, artist);
    this.answers.delete(key);   // so it goes in again as the newest
    this.answers.set(key, { at: this.now(), picks: structuredClone(picks) });
    this.answers = new Map([...this.answers].filter(([, kept]) => this.isFresh(kept)).slice(-this.keptCount));
    this.save();
  }

  /** @returns {boolean} Whether an answer is still good. */
  isFresh(kept) {
    return this.now() - kept.at < this.keptMs;
  }

  /** @returns {Map<string, {at: number, picks: object[]}>} An unreadable file starts it empty. */
  load() {
    if (!existsSync(this.file)) {
      return new Map();
    }
    try {
      const good = ([, kept]) => kept && Number.isFinite(kept.at) && Array.isArray(kept.picks);
      return new Map(Object.entries(JSON.parse(readFileSync(this.file, 'utf8'))).filter(good));
    } catch (err) {
      console.warn('AnswerKeeper: the kept answers were unreadable; starting them over.');
      return new Map();
    }
  }

  /** Write the file whole, then put it in place, so a crash never leaves half of one. */
  save() {
    try {
      writeFileSync(`${this.file}.new`, JSON.stringify(Object.fromEntries(this.answers)));
      renameSync(`${this.file}.new`, this.file);
    } catch (err) {
      console.warn(`AnswerKeeper: the answers could not be saved (${err.code}).`);
    }
  }

  /** @returns {string} One key per album, whatever its capitals. */
  static keyOf(album, artist) {
    return JSON.stringify([album.trim().toLowerCase(), artist.trim().toLowerCase()]);
  }
}
