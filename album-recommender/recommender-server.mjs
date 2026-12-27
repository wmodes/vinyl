import { createServer } from 'node:http';

/**
 * RecommenderServer: answers Vinyl's pages. One address, POST /picks, takes {album, artist} and
 * gives {picks}. The names come in the body, so the web server's logs never hold them.
 */
export class RecommenderServer {
  /** The most a request may weigh; two names at their longest fit many times over. */
  static BODY_MAX_BYTES = 16 * 1024;

  /**
   * @param {object} options
   * @param {AlbumRecommender} options.recommender
   * @param {UseLimiter} options.visitorLimit How often one visitor may ask.
   * @param {ReadonlyArray<string>} options.allowedOrigins Whose pages may ask.
   * @param {boolean} options.behindWebServer Whether X-Forwarded-For can be believed.
   * @param {number} options.nameMaxChars The longest title or artist accepted.
   */
  constructor({ recommender, visitorLimit, allowedOrigins, behindWebServer, nameMaxChars }) {
    Object.assign(this, { recommender, visitorLimit, allowedOrigins, behindWebServer, nameMaxChars });
    this.server = createServer((request, response) => {
      this.answer(request, response).catch((err) => {
        console.warn(`RecommenderServer: a request failed: ${err.message}`);
        RecommenderServer.send(response, 500, { error: 'something went wrong' });
      });
    });
  }

  /**
   * @param {number} port 0 for any free one.
   * @param {string} address
   * @returns {Promise<number>} The port it listens on.
   */
  listen(port, address) {
    return new Promise((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, address, () => resolve(this.server.address().port));
    });
  }

  /** @returns {Promise<void>} When it has stopped. */
  close() {
    return new Promise((resolve) => { this.server.close(() => resolve()); });
  }

  /** Answer one request. */
  async answer(request, response) {
    const send = (status, data) => RecommenderServer.send(response, status, data);
    const { origin } = request.headers;
    response.setHeader('Vary', 'Origin');
    if (!this.allowedOrigins.includes(origin)) {
      return send(403, { error: 'not from here' });
    }
    response.setHeader('Access-Control-Allow-Origin', origin);
    if (request.url !== '/picks') {
      return send(404, { error: 'nothing here' });
    }
    if (request.method === 'OPTIONS') {   // the browser asking whether its page may ask
      response.setHeader('Access-Control-Allow-Methods', 'POST');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      return send(204);
    }
    if (request.method !== 'POST') {
      return send(405, { error: 'POST only' });
    }
    if (!this.visitorLimit.allow(this.visitorOf(request))) {
      return send(429, { error: 'too many requests' });
    }
    const asked = await RecommenderServer.readJson(request);
    if (!asked || !this.isName(asked.album) || !this.isName(asked.artist)) {
      return send(400, { error: 'album and artist must be text' });
    }
    const picks = await this.recommender.recommend(asked.album.trim(), asked.artist.trim());
    return picks ? send(200, { picks }) : send(503, { error: 'no picks just now' });
  }

  /** @returns {boolean} Whether a value can be a title or an artist's name. */
  isName(value) {
    return typeof value === 'string' && value.trim() !== '' && value.length <= this.nameMaxChars;
  }

  /** @returns {string} The visitor's address: the last one listed is what our web server saw. */
  visitorOf(request) {
    const passedOn = this.behindWebServer ? String(request.headers['x-forwarded-for'] ?? '') : '';
    return passedOn.split(',').pop().trim() || request.socket.remoteAddress;
  }

  /** @returns {Promise<object|null>} The request's JSON; null when it is not, or is too long. */
  static async readJson(request) {
    const parts = [];
    let bytes = 0;
    for await (const part of request) {
      bytes += part.length;
      if (bytes <= RecommenderServer.BODY_MAX_BYTES) {
        parts.push(part);
      }
    }
    try {
      return bytes <= RecommenderServer.BODY_MAX_BYTES ? JSON.parse(Buffer.concat(parts).toString('utf8')) : null;
    } catch (err) {
      return null;
    }
  }

  /** Send a status and, with it, any data as JSON. */
  static send(response, status, data) {
    response.statusCode = status;
    response.setHeader('Content-Type', 'application/json');
    response.end(data === undefined ? '' : JSON.stringify(data));
  }
}
