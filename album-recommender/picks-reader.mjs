/** PicksReader: reads the model's answer into picks, or refuses it. Stateless. */
export class PicksReader {
  /**
   * @param {string} answer The model's words: JSON, perhaps with other words around it.
   * @param {ReadonlyArray<string>} kinds The kinds of pick there must be, in order.
   * @param {number} maxChars The longest title or artist accepted.
   * @returns {{kind: string, album: string, artist: string}[]}
   * @throws {Error} When the answer is not JSON or a pick is missing.
   */
  static read(answer, kinds, maxChars) {
    let data;
    try {
      data = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1));
    } catch (err) {
      throw new Error('the answer was not JSON');
    }
    const good = (value) => typeof value === 'string' && value.trim() !== '' && value.length <= maxChars;
    return kinds.map((kind) => {
      const pick = data[kind];
      if (!pick || !good(pick.album) || !good(pick.artist)) {
        throw new Error(`the answer had no ${kind} album`);
      }
      return { kind, album: pick.album.trim(), artist: pick.artist.trim() };
    });
  }
}
