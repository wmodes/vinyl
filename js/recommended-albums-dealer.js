/**
 * RecommendedAlbumsDealer: picks the "Recommended albums" row from what is recommended for each
 * album played.
 *
 * The rule: one album from each pile in turn, in the order given, until the row is full, so
 * no one record fills it. An album already heard, or already in the row, is passed over; editions
 * of an album count as the album, but another artist's album of the same name does not.
 *
 * Stateless. Usable in the browser as a plain script (defines the global RecommendedAlbumsDealer)
 * and in Node for tests (module.exports). Needs the global OtherAlbumsDealer.
 */
class RecommendedAlbumsDealer {
  /**
   * @param {object} options
   * @param {Album[][]} options.piles What is recommended for each album played, in the order to deal from.
   * @param {Album[]} options.heard Albums the listener has played.
   * @param {number} options.count How many albums the row holds.
   * @returns {Album[]}
   */
  static deal({ piles, heard, count }) {
    const keyOf = (album) => JSON.stringify([OtherAlbumsDealer.titleKey(album.name), album.artist.toLowerCase()]);
    const taken = new Set(heard.map(keyOf));
    const waiting = piles.map((pile) => pile.slice());
    const row = [];
    while (row.length < count && waiting.some((pile) => pile.length > 0)) {
      for (const pile of waiting) {
        while (pile.length > 0 && taken.has(keyOf(pile[0]))) {
          pile.shift();
        }
        if (pile.length > 0 && row.length < count) {
          const album = pile.shift();
          taken.add(keyOf(album));
          row.push(album);
        }
      }
    }
    return row;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RecommendedAlbumsDealer;
}
