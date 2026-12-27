/**
 * AlbumMatcher: finds the album someone named among Spotify's search results, or decides it is
 * not there. This is also the check that a recommended album is real.
 *
 * Names are compared forgivingly: capitals, accents, punctuation, "the" and edition endings
 * ("(2011 Remaster)") do not count, a letter or two may differ ("Bluesbreakers", "Blues
 * Breakers"), and one side of a colon is enough ("Music for Airports" is "Ambient 1: Music for
 * Airports"). The artists must share a name, as credits vary ("The Upsetters", "Lee Perry & The
 * Upsetters").
 *
 * Stateless. Usable in the browser as a plain script (defines the global AlbumMatcher) and in
 * Node for tests (module.exports). Needs the global OtherAlbumsDealer.
 */
class AlbumMatcher {
  /** Words too common in artists' names to tell one from another. */
  static COMMON_WORDS = new Set(['and', 'of', 'his', 'her', 'their', 'with', 'featuring', 'feat', 'band', 'orchestra',
    'quartet', 'quintet', 'trio', 'group', 'ensemble', 'brothers', 'sisters']);

  /**
   * @param {object[]} items Spotify's album items, in its order.
   * @param {{album: string, artist: string}} pick The album named.
   * @param {number} titleMatchPercent How alike two titles must be, 100 being the same.
   * @returns {object|null} The best match: the closest title, then a proper album before a
   *   collection, then the plain edition before a special one, then Spotify's order.
   */
  static find(items, pick, titleMatchPercent) {
    const matches = items
      .filter((item) => item && typeof item.name === 'string' && Array.isArray(item.artists))
      .map((item, order) => ({
        item,
        order,
        alike: AlbumMatcher.titlesAlikePercent(item.name, pick.album),
        proper: item.album_type === 'album' ? 0 : 1,
        special: AlbumMatcher.plain(item.name) === AlbumMatcher.plain(OtherAlbumsDealer.titleKey(item.name)) ? 0 : 1,
      }))
      .filter(({ item, alike }) => alike >= titleMatchPercent
        && item.artists.some((artist) => artist && AlbumMatcher.shareName(artist.name, pick.artist)))
      .sort((a, b) => b.alike - a.alike || a.proper - b.proper || a.special - b.special || a.order - b.order);
    return matches.length > 0 ? matches[0].item : null;
  }

  /**
   * How alike two titles are, comparing them whole and by the parts around a colon.
   *
   * @param {string} a
   * @param {string} b
   * @returns {number} From 0 to 100.
   */
  static titlesAlikePercent(a, b) {
    const forms = (title) => {
      const key = OtherAlbumsDealer.titleKey(title);
      return [key, ...(key.includes(':') ? key.split(':') : [])]
        .map((part) => AlbumMatcher.plain(part).replace(/ /g, '')).filter(Boolean);
    };
    return Math.max(0, ...forms(a).flatMap((x) => forms(b).map((y) => {
      const longest = Math.max(x.length, y.length);
      return 100 * (1 - AlbumMatcher.lettersApart(x, y) / longest);
    })));
  }

  /**
   * Whether two artist credits share a name.
   *
   * @param {string} a
   * @param {string} b
   * @returns {boolean}
   */
  static shareName(a, b) {
    const [plainA, plainB] = [AlbumMatcher.plain(a), AlbumMatcher.plain(b)];
    if (plainA === '' || plainB === '') {
      return false;
    }
    const words = (text) => text.split(' ').filter((word) => !AlbumMatcher.COMMON_WORDS.has(word));
    return plainA === plainB || words(plainA).some((word) => words(plainB).includes(word));
  }

  /**
   * @param {string} text
   * @returns {string} Lower case, without accents, punctuation or "the".
   */
  static plain(text) {
    return String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ')
      .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\bthe\b/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  /**
   * How many letters must be added, dropped or changed to turn one text into the other
   * (Levenshtein distance).
   *
   * @param {string} a
   * @param {string} b
   * @returns {number}
   */
  static lettersApart(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i += 1) {
      const next = [i];
      for (let j = 1; j <= b.length; j += 1) {
        next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      }
      row = next;
    }
    return row[b.length];
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AlbumMatcher;
}
