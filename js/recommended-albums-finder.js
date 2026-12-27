/**
 * RecommendedAlbumsFinder: finds the "Recommended albums" row. For the album played last
 * and those played most (between equals, most recently) it asks the recommender for albums to try, finds each on Spotify (one that is not there
 * is left out: it may not be real, and could not be played), and keeps them. The choosing is
 * RecommendedAlbumsDealer's.
 *
 * Usable in the browser as a plain script (defines the global RecommendedAlbumsFinder) and in
 * Node for tests (module.exports). Needs the globals Album, AlbumMatcher, RecommendedAlbumsDealer
 * and ValueCheck.
 */
class RecommendedAlbumsFinder {
  /**
   * @param {object} options
   * @param {RecommenderClient} options.recommender
   * @param {SpotifyApiClient} options.api To find the albums on Spotify.
   * @param {RecordKeeper} options.records The albums the listener has played.
   * @param {RecommendedAlbumsKeeper} options.keeper
   * @param {number} options.count How many albums the row holds.
   * @param {number} options.fromCount How many of the albums played to ask about: the last one played, then the most played.
   * @param {number} options.resultsLookedAt How many of Spotify's results to look for each in.
   * @param {number} options.titleMatchPercent How alike the titles must be (see AlbumMatcher).
   * @param {boolean} [options.strict=false] Raise on bad values instead of warning.
   */
  constructor({ recommender, api, records, keeper, count, fromCount, resultsLookedAt, titleMatchPercent, strict = false }) {
    this.recommender = recommender;
    this.api = api;
    this.records = records;
    this.keeper = keeper;
    const whole = (name, value, max, fallback) => ValueCheck.wholeNumber(value, {
      name: `RecommendedAlbumsFinder ${name}`, min: 1, max, fallback, strict,
    });
    this.count = whole('count', count, 50, 10);
    this.fromCount = whole('fromCount', fromCount, 200, 10);
    this.resultsLookedAt = whole('resultsLookedAt', resultsLookedAt, 50, 10);
    this.titleMatchPercent = whole('titleMatchPercent', titleMatchPercent, 100, 85);
    this.finding = new Map();   // album played -> what is being found for it, so it is asked once
  }

  /** @returns {Promise<Album[]>} The row, for the albums played up to now. */
  async find() {
    // The last album played always counts, and comes first, so the row stays fresh.
    const last = this.records.recents().slice(0, 1);
    const played = [...last, ...this.records.mostPlayed().filter((album) => !last.includes(album))]
      .filter((album) => album.artist !== '').slice(0, this.fromCount);
    const piles = await Promise.all(played.map((album) => this.recommendedFor(album)));
    return RecommendedAlbumsDealer.deal({ piles, heard: this.records.mostPlayed(), count: this.count });
  }

  /**
   * What is recommended for one album played: as kept, or else asked for now.
   *
   * @param {Album} played
   * @returns {Promise<Album[]>}
   */
  recommendedFor(played) {
    const kept = this.keeper.get(played.id);
    if (kept) {
      return Promise.resolve(kept);
    }
    if (!this.finding.has(played.id)) {
      this.finding.set(played.id, this.askAbout(played).finally(() => this.finding.delete(played.id)));
    }
    return this.finding.get(played.id);
  }

  /** Ask about one album played, find the picks on Spotify, and keep those found. */
  async askAbout(played) {
    const picks = await this.recommender.picksFor(played);
    const albums = (await Promise.all(picks.map((pick) => this.findOnSpotify(pick)))).filter(Boolean);
    if (albums.length > 0) {   // none may only mean Spotify was busy: ask again another time
      this.keeper.add(played.id, albums);
    }
    return albums;
  }

  /**
   * Find a pick on Spotify: by its exact names first, then loosely.
   *
   * @param {{album: string, artist: string}} pick
   * @returns {Promise<Album|null>}
   */
  async findOnSpotify(pick) {
    const bare = (text) => text.replace(/"/g, '');
    for (const query of [`album:"${bare(pick.album)}" artist:"${bare(pick.artist)}"`, `${pick.album} ${pick.artist}`]) {
      const items = await this.api.searchAlbums(query, this.resultsLookedAt, this.resultsLookedAt);
      const match = AlbumMatcher.find(items, pick, this.titleMatchPercent);
      if (match) {
        return Album.fromSpotify(match);
      }
    }
    return null;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RecommendedAlbumsFinder;
}
