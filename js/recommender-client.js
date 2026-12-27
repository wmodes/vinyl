/**
 * RecommenderClient: asks the album recommender (album-recommender/, a small service of ours)
 * which albums to try after one the listener played. It is told the album and its artist, and
 * nothing about the listener. A request that fails is a warning, never an error: the row it
 * fills just does without.
 *
 * Usable in the browser as a plain script (defines the global RecommenderClient) and in Node for
 * tests (module.exports). Needs the global ValueCheck.
 */
class RecommenderClient {
  /**
   * @param {object} options
   * @param {string} options.address Where the recommender answers.
   * @param {number} options.timeoutSeconds How long to wait for an answer.
   * @param {Function} [options.fetchFn] fetch(), injectable for tests.
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ address, timeoutSeconds, fetchFn = (...args) => globalThis.fetch(...args), strict = false }) {
    this.address = ValueCheck.text(address, { name: 'RecommenderClient address', fallback: '', strict });
    this.timeoutSeconds = ValueCheck.wholeNumber(timeoutSeconds, {
      name: 'RecommenderClient timeoutSeconds', min: 1, max: 600, fallback: 20, strict,
    });
    this.fetchFn = fetchFn;
  }

  /**
   * @param {Album} album An album the listener played.
   * @returns {Promise<{album: string, artist: string}[]>} The picks, best first; none on failure.
   */
  async picksFor(album) {
    try {
      const response = await this.fetchFn(this.address, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ album: album.name, artist: album.artist }),
        signal: AbortSignal.timeout(this.timeoutSeconds * 1000),
      });
      if (!response.ok) {
        throw new Error(`it answered ${response.status}`);
      }
      const { picks } = await response.json();
      return picks.filter((pick) => pick && typeof pick.album === 'string' && typeof pick.artist === 'string')
        .map((pick) => ({ album: pick.album, artist: pick.artist }));
    } catch (err) {
      console.warn(`RecommenderClient: no recommendations: ${err.message}`);
      return [];
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RecommenderClient;
}
