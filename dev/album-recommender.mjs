/**
 * The album recommender for trying Vinyl on your own computer, with no API key: the real service,
 * but its questions go through the Claude Code program and your own Claude sign-in.
 *
 * Run: node dev/album-recommender.mjs [where the claude program is]
 */
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { buildServer } from '../album-recommender/build-server.mjs';
import { RECOMMENDER_SETTINGS, RecommenderSettingsChecker } from '../album-recommender/config.mjs';

/** Asks the model through the Claude Code program. */
class ClaudeCodeAsker {
  /**
   * @param {string} command Where the program is.
   * @param {Readonly<object>} config The recommender's settings.
   */
  constructor(command, config) {
    this.command = command;
    this.config = config;
    this.run = promisify(execFile);
  }

  /** @param {string} question @returns {Promise<string>} The answer's text. */
  async ask(question) {
    const { model, systemPrompt, answerTimeoutSeconds } = this.config;
    // No tools, settings, memory or project files: the model has only the question.
    const job = this.run(this.command, ['-p', '--model', model, '--system-prompt', systemPrompt,
      '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence',
      '--output-format', 'json'], { cwd: tmpdir(), timeout: answerTimeoutSeconds * 1000 });
    job.child.stdin.end(question);
    return JSON.parse((await job).stdout).result;
  }
}

const config = RecommenderSettingsChecker.check(RECOMMENDER_SETTINGS);
const asker = new ClaudeCodeAsker(process.argv[2] ?? 'claude', config);
const port = await buildServer(config, asker).listen(config.listenPort, config.listenAddress);
console.log(`The album recommender is listening on ${config.listenAddress}:${port}, asking through Claude Code.`);
