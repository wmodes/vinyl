/** The album recommender's entry point: reads the settings, builds the service, and starts it. */
import Anthropic from '@anthropic-ai/sdk';
import { buildServer } from './build-server.mjs';
import { RECOMMENDER_SETTINGS, RecommenderSettingsChecker } from './config.mjs';
import { HaikuAsker } from './haiku-asker.mjs';

const config = RecommenderSettingsChecker.check(RECOMMENDER_SETTINGS);
const asker = new HaikuAsker({
  client: new Anthropic({ maxRetries: 0 }),   // its key comes from the environment; answerTries does the retrying
  model: config.model,
  systemPrompt: config.systemPrompt,
  maxTokens: config.answerMaxTokens,
  timeoutSeconds: config.answerTimeoutSeconds,
});
const port = await buildServer(config, asker).listen(config.listenPort, config.listenAddress);
console.log(`The album recommender is listening on ${config.listenAddress}:${port}.`);
