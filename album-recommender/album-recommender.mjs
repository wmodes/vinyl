import { PicksReader } from './picks-reader.mjs';

/**
 * AlbumRecommender: gives the albums to try for one album played: a kept answer when there is
 * one, or else the model's. Two people asking about one album at once share one question.
 */
export class AlbumRecommender {
  /**
   * @param {object} options
   * @param {{ask: Function}} options.asker Sends a question to the model.
   * @param {AnswerKeeper} options.keeper
   * @param {UseLimiter} options.dailyLimit How often the model may be asked.
   * @param {string} options.prompt The question, with {album} and {artist} to fill in.
   * @param {ReadonlyArray<string>} options.kinds The kinds of pick to expect.
   * @param {number} options.tries How often to ask before giving up.
   * @param {number} options.nameMaxChars The longest title or artist accepted in an answer.
   */
  constructor({ asker, keeper, dailyLimit, prompt, kinds, tries, nameMaxChars }) {
    Object.assign(this, { asker, keeper, dailyLimit, prompt, kinds, tries, nameMaxChars });
    this.asking = new Map();   // album -> the answer on its way
  }

  /**
   * @param {string} album
   * @param {string} artist
   * @returns {Promise<{kind: string, album: string, artist: string}[]|null>} Null when there is
   *   no answer to give (the day's questions are used up, or the model failed every time).
   */
  async recommend(album, artist) {
    const kept = this.keeper.get(album, artist);
    if (kept) {
      return kept;
    }
    const key = JSON.stringify([album, artist]);
    if (!this.asking.has(key)) {
      this.asking.set(key, this.askFor(album, artist).finally(() => this.asking.delete(key)));
    }
    return this.asking.get(key);
  }

  /** Ask the model, again if need be, and keep a good answer. */
  async askFor(album, artist) {
    const names = { '{album}': album, '{artist}': artist };
    const question = this.prompt.replace(/\{album\}|\{artist\}/g, (place) => names[place]);
    for (let tried = 0; tried < this.tries; tried += 1) {
      if (!this.dailyLimit.allow('everyone')) {
        console.warn('AlbumRecommender: the day\'s questions are used up.');
        return null;
      }
      try {
        const picks = PicksReader.read(await this.asker.ask(question), this.kinds, this.nameMaxChars);
        this.keeper.add(album, artist, picks);
        return picks;
      } catch (err) {
        // The reason only, never the album: what people listen to stays out of the logs.
        console.warn(`AlbumRecommender: no answer: ${err.message}`);
      }
    }
    return null;
  }
}
