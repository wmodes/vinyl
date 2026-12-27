import { fileURLToPath } from 'node:url';
import { AlbumRecommender } from './album-recommender.mjs';
import { AnswerKeeper } from './answer-keeper.mjs';
import { RecommenderServer } from './recommender-server.mjs';
import { UseLimiter } from './use-limiter.mjs';

/**
 * Build the service from its settings and whatever asks the model.
 *
 * @param {Readonly<object>} config The checked settings.
 * @param {{ask: Function}} asker
 * @returns {RecommenderServer} Not yet listening.
 */
export function buildServer(config, asker) {
  return new RecommenderServer({
    recommender: new AlbumRecommender({
      asker,
      keeper: new AnswerKeeper({
        file: fileURLToPath(new URL(config.answersFile, import.meta.url)),
        keptDays: config.answerKeptDays,
        keptCount: config.answersKeptCount,
      }),
      dailyLimit: new UseLimiter({ count: config.questionsPerDay, everySeconds: 24 * 60 * 60 }),
      prompt: config.prompt,
      kinds: config.kinds,
      tries: config.answerTries,
      nameMaxChars: config.nameMaxChars,
    }),
    visitorLimit: new UseLimiter({ count: config.visitorRequestsPerHour, everySeconds: 60 * 60 }),
    allowedOrigins: config.allowedOrigins,
    behindWebServer: config.behindWebServer,
    nameMaxChars: config.nameMaxChars,
  });
}
