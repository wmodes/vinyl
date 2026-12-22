/**
 * OtherAlbumsDealer: picks the "Other albums" row from the albums of the artists a listener has
 * played lately.
 *
 * The rule: deal the artists' unheard albums into the row in turn (newest artist first), one per
 * artist per pass, until the row is full; within an artist, from the top of their pile, in the
 * order given (OtherAlbumsFinder shuffles each pile once per visit). Then sort the row so each
 * artist's albums sit together (artists newest first), each artist's oldest release first.
 * Dealt once per visit; after that, refill() swaps out albums as they are played.
 *
 * "Unheard" leaves out albums the listener has played, and editions of them: titles that differ
 * only by a bracketed or dashed ending ("Rain Dogs (2023 Remaster)", "Rain Dogs - Deluxe") count
 * as the same album. Each title is dealt once.
 *
 * Stateless. Usable in the browser as a plain script (defines the global OtherAlbumsDealer) and
 * in Node for tests (module.exports).
 */
class OtherAlbumsDealer {
  /**
   * Deal and sort the row.
   *
   * @param {object} options
   * @param {Album[][]} options.artistAlbums Each artist's albums, artists newest first.
   * @param {Album[]} options.heard Albums the listener has played.
   * @param {number} options.count How many albums the row holds.
   * @returns {Album[]}
   */
  static deal({ artistAlbums, heard, count }) {
    const taken = new Set(heard.map((album) => OtherAlbumsDealer.titleKey(album.name)));
    const piles = artistAlbums.map((albums) => albums.slice());
    const hands = piles.map(() => []);
    let dealt = 0;
    let dealing = true;
    while (dealt < count && dealing) {
      dealing = false;
      for (let artist = 0; artist < piles.length && dealt < count; artist += 1) {
        const album = OtherAlbumsDealer.nextUnheard(piles[artist], taken);
        if (album) {
          hands[artist].push(album);
          taken.add(OtherAlbumsDealer.titleKey(album.name));
          dealt += 1;
          dealing = true;
        }
      }
    }
    return hands.flatMap((hand) => OtherAlbumsDealer.oldestFirst(hand));
  }

  /**
   * Refill a row already dealt: each album since played is swapped, in its own place, for its
   * artist's next unheard album; when that artist has none left, for the first artist's (in the
   * piles' order) that still has one; when nobody has, the place is dropped. Nothing else moves.
   *
   * @param {object} options
   * @param {Album[]} options.row The row as dealt (or last refilled).
   * @param {Album[][]} options.artistAlbums The same piles it was dealt from, in the same order.
   * @param {Album[]} options.heard Albums the listener has played.
   * @returns {Album[]}
   */
  static refill({ row, artistAlbums, heard }) {
    const heardKeys = new Set(heard.map((album) => OtherAlbumsDealer.titleKey(album.name)));
    const rowKeys = row.map((album) => OtherAlbumsDealer.titleKey(album.name));
    const taken = new Set([...heardKeys, ...rowKeys]);
    const piles = artistAlbums.map((albums) => albums.slice());
    const owners = artistAlbums.map((albums) => (albums.length > 0 ? albums[0].artistId : ''));
    const refilled = [];
    for (const album of row) {
      if (!heardKeys.has(OtherAlbumsDealer.titleKey(album.name))) {
        refilled.push(album);
        continue;
      }
      const own = owners.indexOf(album.artistId);
      let swap = own >= 0 ? OtherAlbumsDealer.nextUnheard(piles[own], taken) : null;
      for (let artist = 0; !swap && artist < piles.length; artist += 1) {
        swap = OtherAlbumsDealer.nextUnheard(piles[artist], taken);
      }
      if (swap) {
        refilled.push(swap);
        taken.add(OtherAlbumsDealer.titleKey(swap.name));
      }
    }
    return refilled;
  }

  /**
   * Take the next album from a pile whose title is not taken yet.
   *
   * @param {Album[]} pile A copy; albums are removed from its front as they are looked at.
   * @param {Set<string>} taken Title keys already heard or dealt.
   * @returns {Album|null}
   */
  static nextUnheard(pile, taken) {
    while (pile.length > 0) {
      const album = pile.shift();
      if (!taken.has(OtherAlbumsDealer.titleKey(album.name))) {
        return album;
      }
    }
    return null;
  }

  /**
   * An album title with edition endings removed, for telling editions of one album apart from
   * different albums.
   *
   * @param {string} name
   * @returns {string}
   */
  static titleKey(name) {
    let key = String(name).toLowerCase().trim();
    let previous;
    do {
      previous = key;
      key = key.replace(/\s*[([][^()[\]]*[)\]]\s*$/, '').replace(/\s+-\s+[^-]*$/, '').trim();
    } while (key !== previous && key !== '');
    return key === '' ? previous : key;
  }

  /**
   * A shuffled copy (Fisher-Yates).
   *
   * @param {Album[]} albums
   * @param {Function} random
   * @returns {Album[]}
   */
  static shuffle(albums, random) {
    const copy = albums.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /**
   * Albums sorted by release year, oldest first; albums without a year go last; equal years keep
   * their order.
   *
   * @param {Album[]} albums
   * @returns {Album[]}
   */
  static oldestFirst(albums) {
    const yearOf = (album) => (album.year ? Number(album.year) : Infinity);
    return albums
      .map((album, order) => ({ album, order }))
      .sort((a, b) => yearOf(a.album) - yearOf(b.album) || a.order - b.order)
      .map((entry) => entry.album);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = OtherAlbumsDealer;
}
