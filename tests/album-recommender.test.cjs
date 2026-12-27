/**
 * Tests for the album recommender service (album-recommender/), each class through its public
 * interface, with a pretend model and no network beyond this machine.
 * Run: node --test 'tests/*.test.cjs'
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const load = (name) => import(`../album-recommender/${name}.mjs`);
const KINDS = ['first', 'second', 'sideways'];
const PICKS = KINDS.map((kind) => ({ kind, album: `${kind} album`, artist: `${kind} artist` }));
const GOOD = JSON.stringify(Object.fromEntries(PICKS.map(({ kind, album, artist }) => [kind, { album, artist, year: 1970, why: 'x' }])));
const scratchFile = (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'recommender-'));
  t.after(() => fs.rmSync(folder, { recursive: true }));
  return path.join(folder, 'answers.json');
};
const quiet = (t) => t.mock.method(console, 'warn', () => {});

test('settings: the shipped ones check without a warning and match the defaults', async (t) => {
  const warn = quiet(t);
  const { RECOMMENDER_SETTINGS, RecommenderSettingsChecker } = await load('config');
  assert.deepEqual({ ...RecommenderSettingsChecker.check(RECOMMENDER_SETTINGS) }, RECOMMENDER_SETTINGS);
  assert.deepEqual({ ...RecommenderSettingsChecker.DEFAULTS }, RECOMMENDER_SETTINGS);
  assert.equal(warn.mock.callCount(), 0);
});

test('settings: a missing or bad one takes its default, with a warning', async (t) => {
  const warn = quiet(t);
  const { RecommenderSettingsChecker } = await load('config');
  const D = RecommenderSettingsChecker.DEFAULTS;
  assert.deepEqual({ ...RecommenderSettingsChecker.check({}) }, { ...D });
  assert.equal(warn.mock.callCount(), Object.keys(D).length);
  for (const allowedOrigins of [[], [''], 'https://modes.io', [3]]) {
    assert.deepEqual(RecommenderSettingsChecker.check({ ...D, allowedOrigins }).allowedOrigins, D.allowedOrigins);
  }
});

test('PicksReader reads the picks in order, past any words around them', async () => {
  const { PicksReader } = await load('picks-reader');
  assert.deepEqual(PicksReader.read(GOOD, KINDS, 200), PICKS);
  assert.deepEqual(PicksReader.read(`Here:\n\`\`\`json\n${GOOD}\n\`\`\``, KINDS, 200), PICKS);
});

test('PicksReader refuses an answer that is not JSON, lacks a pick, or runs on', async () => {
  const { PicksReader } = await load('picks-reader');
  assert.throws(() => PicksReader.read('sorry', KINDS, 200), /not JSON/);
  assert.throws(() => PicksReader.read('{"first": {"album": "a", "artist": "b"}}', KINDS, 200), /no second album/);
  assert.throws(() => PicksReader.read(GOOD.replace('second artist', ' '), KINDS, 200), /no second album/);
  assert.throws(() => PicksReader.read(GOOD, KINDS, 11), /no first album|no second album/);
});

test('AnswerKeeper keeps an answer until its days are up, in any capitals, over a restart', async (t) => {
  const { AnswerKeeper } = await load('answer-keeper');
  const file = scratchFile(t);
  const clock = { ms: 1000 };
  const make = () => new AnswerKeeper({ file, keptDays: 7, keptCount: 10, now: () => clock.ms });
  make().add('Closing Time', 'Tom Waits', PICKS);
  assert.deepEqual(make().get(' closing time', 'TOM WAITS'), PICKS);
  assert.equal(make().get('Closing Time', 'Semisonic'), null);
  clock.ms += 7 * 24 * 3600 * 1000 - 1;
  assert.deepEqual(make().get('Closing Time', 'Tom Waits'), PICKS);
  clock.ms += 1;
  assert.equal(make().get('Closing Time', 'Tom Waits'), null);
});

test('AnswerKeeper drops the oldest past its count, and starts over from a broken file', async (t) => {
  const warn = quiet(t);
  const { AnswerKeeper } = await load('answer-keeper');
  const file = scratchFile(t);
  const keeper = new AnswerKeeper({ file, keptDays: 7, keptCount: 2 });
  for (const album of ['a', 'b', 'a', 'c']) {
    keeper.add(album, 'x', PICKS);
  }
  assert.deepEqual(['a', 'b', 'c'].map((album) => keeper.get(album, 'x') !== null), [true, false, true]);
  fs.writeFileSync(file, '{broken');
  assert.equal(new AnswerKeeper({ file, keptDays: 7, keptCount: 2 }).get('a', 'x'), null);
  assert.equal(warn.mock.callCount(), 1);
});

test('UseLimiter gives each user their share, and a new one when the time is up', async () => {
  const { UseLimiter } = await load('use-limiter');
  const clock = { ms: 0 };
  const limiter = new UseLimiter({ count: 2, everySeconds: 60, now: () => clock.ms });
  assert.deepEqual(['a', 'a', 'a', 'b'].map((user) => limiter.allow(user)), [true, true, false, true]);
  clock.ms = 59999;
  assert.equal(limiter.allow('a'), false);
  clock.ms = 60000;
  assert.equal(limiter.allow('a'), true);
});

test('HaikuAsker sends the question and joins the answer\'s text; an answer cut off is an error', async () => {
  const { HaikuAsker } = await load('haiku-asker');
  const sent = [];
  const reply = { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"a":' }, { type: 'text', text: '1}' }] };
  const client = { messages: { create: async (...args) => { sent.push(args); return reply; } } };
  const asker = new HaikuAsker({ client, model: 'm', systemPrompt: 's', maxTokens: 9, timeoutSeconds: 3 });
  assert.equal(await asker.ask('q'), '{"a":1}');
  assert.deepEqual(sent, [[{ model: 'm', system: 's', max_tokens: 9, messages: [{ role: 'user', content: 'q' }] }, { timeout: 3000 }]]);
  reply.stop_reason = 'max_tokens';
  await assert.rejects(asker.ask('q'), /stopped early \(max_tokens\)/);
});

/** A recommender with a pretend model that gives these answers in turn. */
async function makeRecommender(t, answers, { questions = 10, tries = 2, keptDays = 7 } = {}) {
  const [{ AlbumRecommender }, { AnswerKeeper }, { UseLimiter }] = await Promise.all(
    ['album-recommender', 'answer-keeper', 'use-limiter'].map(load));
  const asked = [];
  const asker = { ask: async (question) => { asked.push(question); return answers.shift(); } };
  const recommender = new AlbumRecommender({
    asker,
    keeper: new AnswerKeeper({ file: scratchFile(t), keptDays, keptCount: 10 }),
    dailyLimit: new UseLimiter({ count: questions, everySeconds: 86400 }),
    prompt: 'Loves {album} by {artist}, not {artist}', kinds: KINDS, tries, nameMaxChars: 200,
  });
  return { recommender, asked };
}

test('AlbumRecommender asks once about an album, even for two at once, then uses the kept answer', async (t) => {
  const { recommender, asked } = await makeRecommender(t, [GOOD]);
  const both = await Promise.all([recommender.recommend('$& {artist}', 'B'), recommender.recommend('$& {artist}', 'B')]);
  assert.deepEqual(both, [PICKS, PICKS]);
  assert.deepEqual(await recommender.recommend('$& {artist}', 'B'), PICKS);
  assert.deepEqual(asked, ['Loves $& {artist} by B, not B']);   // names go in as they are
});

test('AlbumRecommender asks again after a bad answer, and gives up after its tries', async (t) => {
  const warn = quiet(t);
  const once = await makeRecommender(t, ['no', GOOD]);
  assert.deepEqual(await once.recommender.recommend('A', 'B'), PICKS);
  const never = await makeRecommender(t, ['no', 'no', GOOD]);
  assert.equal(await never.recommender.recommend('A', 'B'), null);
  assert.equal(never.asked.length, 2);
  assert.ok(warn.mock.calls.every((call) => !/\bA\b|\bB\b/.test(call.arguments[0].replace('AlbumRecommender', ''))));
});

test('AlbumRecommender stops asking when the day\'s questions are used up', async (t) => {
  quiet(t);
  const { recommender, asked } = await makeRecommender(t, [GOOD, GOOD], { questions: 1 });
  assert.deepEqual(await recommender.recommend('A', 'B'), PICKS);
  assert.equal(await recommender.recommend('C', 'D'), null);
  assert.deepEqual(await recommender.recommend('A', 'B'), PICKS);
  assert.equal(asked.length, 1);
});

/** A running service with a pretend recommender. */
async function serve(t, { allowed = 100, behindWebServer = false, recommend = async () => PICKS } = {}) {
  const [{ RecommenderServer }, { UseLimiter }] = await Promise.all(['recommender-server', 'use-limiter'].map(load));
  const server = new RecommenderServer({
    recommender: { recommend },
    visitorLimit: new UseLimiter({ count: allowed, everySeconds: 3600 }),
    allowedOrigins: ['https://here.test'], behindWebServer, nameMaxChars: 20,
  });
  const port = await server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  return ({ url = '/picks', method = 'POST', origin = 'https://here.test', body = { album: ' A ', artist: 'B' }, headers = {} } = {}) => fetch(
    `http://127.0.0.1:${port}${url}`,
    { method, headers: { Origin: origin, Connection: 'close', ...headers }, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined },
  );
}

test('the service gives the picks to a page that may ask', async (t) => {
  const asked = [];
  const send = await serve(t, { recommend: async (...names) => { asked.push(names); return PICKS; } });
  const reply = await send();
  assert.equal(reply.status, 200);
  assert.equal(reply.headers.get('access-control-allow-origin'), 'https://here.test');
  assert.equal(reply.headers.get('vary'), 'Origin');
  assert.deepEqual(await reply.json(), { picks: PICKS });
  assert.deepEqual(asked, [['A', 'B']]);
  const ahead = await send({ method: 'OPTIONS' });
  assert.equal(ahead.status, 204);
  assert.equal(ahead.headers.get('access-control-allow-headers'), 'Content-Type');
});

test('the service refuses other pages, other addresses, and requests that make no sense', async (t) => {
  const send = await serve(t);
  const status = async (options) => (await send(options)).status;
  assert.equal(await status({ origin: 'https://elsewhere.test' }), 403);
  assert.equal(await status({ url: '/' }), 404);
  assert.equal(await status({ method: 'GET' }), 405);
  for (const body of ['{', 'null', { album: 'A' }, { album: '', artist: 'B' }, { album: 'A', artist: 'B'.repeat(21) },
    { album: 'A', artist: 'B', more: 'x'.repeat(17000) }]) {
    assert.equal(await status({ body }), 400);
  }
});

test('the service says when it has no picks, and when it failed', async (t) => {
  quiet(t);
  assert.equal((await (await serve(t, { recommend: async () => null }))()).status, 503);
  assert.equal((await (await serve(t, { recommend: async () => { throw new Error('x'); } }))()).status, 500);
});

test('each visitor has their own limit, told apart by the web server\'s word only when there is one', async (t) => {
  const statuses = async (send) => {
    const got = [];
    for (const from of ['9.9.9.9, 1.1.1.1', '8.8.8.8, 1.1.1.1', '2.2.2.2']) {
      got.push((await send({ headers: { 'X-Forwarded-For': from } })).status);
    }
    return got;
  };
  assert.deepEqual(await statuses(await serve(t, { allowed: 1, behindWebServer: true })), [200, 429, 200]);
  assert.deepEqual(await statuses(await serve(t, { allowed: 1 })), [200, 429, 429]);
});

test('AlbumRecommender asks afresh once a kept answer is too old', async (t) => {
  const { recommender, asked } = await makeRecommender(t, [GOOD, GOOD], { keptDays: 0 });
  await recommender.recommend('A', 'B');
  await recommender.recommend('A', 'B');
  assert.equal(asked.length, 2);
});
