// -----------------------------------------------------------------------------
// What reaches `docker logs`: the lifecycle at info level, everything per
// message at debug level, repeated failures once, never the secret.
// -----------------------------------------------------------------------------

import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENE_ACTION_KEY } from '../src/app.js';
import { WIDGET_KEY } from '../src/widgets.js';
import { BASE_CONFIG, createWorld } from './helpers/world.js';

/**
 * Captures the lines of the SDK logger (console.log for debug/info,
 * console.error for warn/error), at every level.
 */
function captureLogs(t) {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = 'debug';
  const lines = [];
  // The SDK logger writes `[time] [LEVEL] [name]` then the arguments.
  const capture = (prefix, ...args) => {
    const [, level, name] = /\[(DEBUG|INFO|WARN|ERROR)\](?: \[([^\]]+)\])?/.exec(prefix) ?? [];
    const text = args.map((arg) => (arg instanceof Error ? arg.message : String(arg))).join(' ');
    lines.push({ level: level?.toLowerCase(), name, text });
  };
  t.mock.method(console, 'log', capture);
  t.mock.method(console, 'error', capture);
  t.after(() => {
    if (previous === undefined) {
      delete process.env.LOG_LEVEL;
    } else {
      process.env.LOG_LEVEL = previous;
    }
  });
  return {
    lines,
    at: (...levels) => lines.filter((line) => levels.includes(line.level)).map((l) => l.text),
    clear: () => lines.splice(0),
  };
}

test('a normal cycle writes nothing at info level', async (t) => {
  const logs = captureLogs(t);
  const world = await createWorld();
  t.after(() => world.app.stop());
  logs.clear();
  await world.fake.sceneAction(SCENE_ACTION_KEY, { message: 'x', device: 'Kitchen' });
  await world.fake.sendMessage({ enabled: true }, { text: 'hello' });
  await world.fake.sendMessage({}, { text: 'not for Automate' });
  await world.fake.widgetGet(WIDGET_KEY, { settings: {}, language: 'en' });
  assert.deepEqual(logs.at('info', 'warn', 'error'), []);
  assert.ok(logs.at('debug').length > 0);
});

test('a failure that repeats writes one line, and one when it ends', async (t) => {
  const logs = captureLogs(t);
  const world = await createWorld();
  t.after(() => world.app.stop());
  logs.clear();
  for (let i = 0; i < 3; i += 1) {
    world.automate.queue.push({ status: 429 });
    await world.fake.sceneAction(SCENE_ACTION_KEY, { message: 'x' });
  }
  assert.equal(logs.at('warn').length, 1);
  await world.fake.sceneAction(SCENE_ACTION_KEY, { message: 'x' });
  assert.deepEqual(logs.at('info'), ['Automate takes messages again']);
});

test('the secret never reaches the logs', async (t) => {
  const logs = captureLogs(t);
  const world = await createWorld({ config: { ...BASE_CONFIG, secret: 'never-in-logs-1234' } });
  t.after(() => world.app.stop());
  await world.fake.sceneAction(SCENE_ACTION_KEY, { message: 'x' });
  await world.fake.action('test_connection', {});
  assert.ok(logs.lines.length > 0);
  assert.ok(logs.lines.every((line) => !line.text.includes('never-in-logs-1234')));
});
