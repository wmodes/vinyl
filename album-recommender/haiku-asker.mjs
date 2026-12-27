/** HaikuAsker: sends one question to the model through Anthropic's API and gives back its words. */
export class HaikuAsker {
  /**
   * @param {object} options
   * @param {object} options.client Anthropic's API client.
   * @param {string} options.model
   * @param {string} options.systemPrompt What the model is told before the question.
   * @param {number} options.maxTokens The longest answer allowed.
   * @param {number} options.timeoutSeconds How long to wait for it.
   */
  constructor({ client, model, systemPrompt, maxTokens, timeoutSeconds }) {
    this.client = client;
    this.request = { model, system: systemPrompt, max_tokens: maxTokens };
    this.timeoutMs = timeoutSeconds * 1000;
  }

  /**
   * @param {string} question
   * @returns {Promise<string>} The answer's text.
   * @throws When the request fails, or the answer was refused or cut off.
   */
  async ask(question) {
    const reply = await this.client.messages.create(
      { ...this.request, messages: [{ role: 'user', content: question }] },
      { timeout: this.timeoutMs },
    );
    if (reply.stop_reason !== 'end_turn') {
      throw new Error(`the model stopped early (${reply.stop_reason})`);
    }
    return reply.content.filter((block) => block.type === 'text').map((block) => block.text).join('');
  }
}
