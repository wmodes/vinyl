/**
 * SideDivider: divides an album's songs into the sides of its records.
 *
 * Spotify doesn't say where the sides were, so this works it out from the songs' lengths, as a
 * record is cut: the fewest sides, two to a record, that keep the average side short enough to
 * press; then the breaks between songs that make the sides as even as they can be (the least
 * sum of squared differences from the average side).
 *
 * Usable in the browser as a plain script (defines the global SideDivider) and in Node for tests
 * (module.exports).
 */
class SideDivider {
  static SIDES_PER_RECORD = 2;

  /**
   * @param {object} options
   * @param {number} options.longestAverageMinutes The longest the average side may be.
   * @throws {TypeError} For a length that isn't above 0: a bad divider is never made.
   */
  constructor({ longestAverageMinutes }) {
    if (!Number.isFinite(longestAverageMinutes) || longestAverageMinutes <= 0) {
      throw new TypeError('SideDivider: longestAverageMinutes must be a number above 0');
    }
    this.longestAverageSeconds = longestAverageMinutes * 60;
    Object.freeze(this);
  }

  /**
   * An album's sides. There is never a side without a song, so a single song is one side.
   *
   * @param {{name: string, seconds: number}[]} songs In album order.
   * @returns {object[][]} The songs of each side, in order; none for no songs.
   */
  divide(songs) {
    const count = this.sideCount(songs);
    if (count < 2) {
      return songs.length > 0 ? [songs.slice()] : [];
    }
    const startsAt = [0];   // when each song starts, and last, when the album ends
    songs.forEach((song) => startsAt.push(startsAt.at(-1) + song.seconds));
    const average = startsAt.at(-1) / count;
    const unevenness = (from, to) => (startsAt[to] - startsAt[from] - average) ** 2;

    // best[end]: the most even way to put the songs before `end` on the sides so far. Each round
    // adds one side to it.
    let best = new Map([[0, { cost: 0, breaks: [] }]]);
    for (let side = 1; side <= count; side += 1) {
      const next = new Map();
      for (let end = side; end <= songs.length; end += 1) {
        for (const [from, { cost, breaks }] of best) {
          const total = cost + (from < end ? unevenness(from, end) : Infinity);
          if (total < (next.has(end) ? next.get(end).cost : Infinity)) {
            next.set(end, { cost: total, breaks: [...breaks, end] });
          }
        }
      }
      best = next;
    }
    const { breaks } = best.get(songs.length);
    return breaks.map((end, i) => songs.slice(i === 0 ? 0 : breaks[i - 1], end));
  }

  /**
   * How many sides the songs need: whole records, but no more than there are songs.
   *
   * @param {{seconds: number}[]} songs
   * @returns {number}
   */
  sideCount(songs) {
    const perRecord = SideDivider.SIDES_PER_RECORD;
    const seconds = songs.reduce((sum, song) => sum + song.seconds, 0);
    const records = Math.max(1, Math.ceil(seconds / this.longestAverageSeconds / perRecord));
    return Math.min(records, Math.floor(songs.length / perRecord)) * perRecord;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SideDivider;
}
