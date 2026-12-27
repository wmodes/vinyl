/**
 * The album recommender's settings. Every value that changes what it does lives here. Each is
 * checked once, by RecommenderSettingsChecker below: a missing or bad value falls back to its
 * default and logs a warning naming the setting.
 *
 * The API key is not here: it comes from .env (see .env.example), and is never in git.
 */
import { createRequire } from 'node:module';

const ValueCheck = createRequire(import.meta.url)('../js/value-check.js');

export const RECOMMENDER_SETTINGS = {
  // Where the service listens. The loopback address means only this machine can reach it; the
  // web server passes requests on to it.
  listenAddress: '127.0.0.1',
  listenPort: 8787,

  // The web addresses whose pages may ask. A page from anywhere else is refused.
  allowedOrigins: ['https://modes.io', 'https://wmodes.github.io', 'http://127.0.0.1:8000'],

  // Whether a web server in front passes on each visitor's address (X-Forwarded-For). True
  // behind one, or every visitor counts as the same one. Make it false if listenAddress ever
  // lets visitors in directly, as they could then make up an address.
  behindWebServer: true,

  // Which model picks the albums.
  model: 'claude-haiku-5-5',

  // What the model is told before every question.
  systemPrompt: 'Answer with JSON only.',

  // The question. {album} and {artist} are replaced by the album played and its artist.
  prompt: `Someone loves the album {album} by {artist}. Recommend three albums:
- first: a classic album in the same genre
- second: another classic album in the same genre, but not {artist}
- sideways: an album from a different genre that they would probably love as well: a classic in its own genre, but not one of the albums everyone already recommends

Reply as {"first": {"album": "", "artist": "", "year": 0, "why": "one short sentence"}, "second": {"album": "", "artist": "", "year": 0, "why": "one short sentence"}, "sideways": {"genre": "", "album": "", "artist": "", "year": 0, "why": "one short sentence"}}`,

  // The kinds of pick the prompt asks for, in the order they are given back. Every answer must
  // have each one. Change them together with the prompt.
  kinds: ['first', 'second', 'sideways'],

  // The longest answer allowed, in tokens (the model's thinking counts too). Lower costs less if
  // the model rambles; too low cuts answers off. From 200 to 20000.
  answerMaxTokens: 4000,

  // How long to wait for one answer. From 1 to 300.
  answerTimeoutSeconds: 60,

  // How many times a question is asked before giving up, when an answer is incomplete or fails.
  // From 1 to 5.
  answerTries: 2,

  // How long an answer is kept, so the same album is not asked about twice. Higher costs less;
  // lower gives fresh picks sooner. From 0 to 365.
  answerKeptDays: 7,

  // How many answers are kept at most; the oldest are dropped. From 1 to 100000.
  answersKeptCount: 10000,

  // The file the answers are kept in, relative to this folder. On a public server, put it
  // outside the folders the web server shows.
  answersFile: 'answers.json',

  // How many questions one visitor may send in an hour. A first visit sends one for each album
  // in the listener's history, up to the page's recommendedFromCount. From 1 to 10000.
  visitorRequestsPerHour: 60,

  // How many times the model may be asked in a day, by everyone together: the ceiling on the
  // bill. Past it, only kept answers are given. From 1 to 100000.
  questionsPerDay: 1000,

  // The longest album title or artist name accepted. From 20 to 1000.
  nameMaxChars: 200,
};

/** Checks the settings. */
export class RecommenderSettingsChecker {
  /** The defaults: the shipped values, used when a setting is missing or bad. */
  static DEFAULTS = Object.freeze({
    listenAddress: '127.0.0.1',
    listenPort: 8787,
    allowedOrigins: ['https://modes.io', 'https://wmodes.github.io', 'http://127.0.0.1:8000'],
    behindWebServer: true,
    model: 'claude-haiku-5-5',
    systemPrompt: 'Answer with JSON only.',
    prompt: `Someone loves the album {album} by {artist}. Recommend three albums:
- first: a classic album in the same genre
- second: another classic album in the same genre, but not {artist}
- sideways: an album from a different genre that they would probably love as well: a classic in its own genre, but not one of the albums everyone already recommends

Reply as {"first": {"album": "", "artist": "", "year": 0, "why": "one short sentence"}, "second": {"album": "", "artist": "", "year": 0, "why": "one short sentence"}, "sideways": {"genre": "", "album": "", "artist": "", "year": 0, "why": "one short sentence"}}`,
    kinds: ['first', 'second', 'sideways'],
    answerMaxTokens: 4000,
    answerTimeoutSeconds: 60,
    answerTries: 2,
    answerKeptDays: 7,
    answersKeptCount: 10000,
    answersFile: 'answers.json',
    visitorRequestsPerHour: 60,
    questionsPerDay: 1000,
    nameMaxChars: 200,
  });

  /**
   * @param {object} settings
   * @returns {Readonly<object>} Every setting, checked.
   */
  static check(settings) {
    const raw = settings && typeof settings === 'object' ? settings : {};
    const D = RecommenderSettingsChecker.DEFAULTS;
    const spec = (key) => ({ name: `Recommender setting ${key}`, fallback: D[key] });
    const text = (key) => ValueCheck.text(raw[key], spec(key));
    const whole = (key, min, max) => ValueCheck.wholeNumber(raw[key], { ...spec(key), min, max });
    const texts = (key) => {
      const good = Array.isArray(raw[key]) && raw[key].length > 0
        && raw[key].every((entry) => typeof entry === 'string' && entry.trim() !== '');
      return Object.freeze([...(good ? raw[key] : ValueCheck.reject(`Recommender setting ${key} must be a list of text`, D[key], false))]);
    };
    return Object.freeze({
      listenAddress: text('listenAddress'),
      listenPort: whole('listenPort', 1, 65535),
      allowedOrigins: texts('allowedOrigins'),
      behindWebServer: ValueCheck.boolean(raw.behindWebServer, spec('behindWebServer')),
      model: text('model'),
      systemPrompt: text('systemPrompt'),
      prompt: text('prompt'),
      kinds: texts('kinds'),
      answerMaxTokens: whole('answerMaxTokens', 200, 20000),
      answerTimeoutSeconds: whole('answerTimeoutSeconds', 1, 300),
      answerTries: whole('answerTries', 1, 5),
      answerKeptDays: whole('answerKeptDays', 0, 365),
      answersKeptCount: whole('answersKeptCount', 1, 100000),
      answersFile: text('answersFile'),
      visitorRequestsPerHour: whole('visitorRequestsPerHour', 1, 10000),
      questionsPerDay: whole('questionsPerDay', 1, 100000),
      nameMaxChars: whole('nameMaxChars', 20, 1000),
    });
  }
}
