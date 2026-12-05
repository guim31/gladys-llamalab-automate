// -----------------------------------------------------------------------------
// The whole integration against the fake Gladys of the SDK and an in-memory
// Automate endpoint answering like the real one (test/helpers/fakeAutomate.js).
// -----------------------------------------------------------------------------

import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import {
  ACTION_KEY,
  FAILURE_EVENT_INTERVAL_MS,
  MESSAGE_TIMEOUT_MS,
  SCENE_ACTION_KEY,
  TRIGGERS,
} from '../src/app.js';
import { ENDPOINT } from '../src/automate/client.js';
import { WINDOW_MS } from '../src/history.js';
import { TEST_ACTION, WIDGET_KEY } from '../src/widgets.js';
import { ACCOUNT, PAGES, WRONG_SECRET } from './helpers/fakeAutomate.js';
import { BASE_CONFIG, createWorld } from './helpers/world.js';

const events = (fake, key) => fake.sceneEvents.filter((event) => event.key === key);
const contentOf = (ack) => ack.data.content ?? ack.data;
const rows = async (world, settings = {}) => {
  const ack = await world.fake.widgetGet(WIDGET_KEY, { settings, language: 'en' });
  return contentOf(ack);
};
// 10:00Z in the time zone of the process, as the widget shows it.
const AT_TEN = new Date('2026-12-05T10:00:00Z').toLocaleTimeString('en', {
  hour: '2-digit',
  minute: '2-digit',
});
const send = (world, fields) => world.fake.sceneAction(SCENE_ACTION_KEY, fields);

test('connecting sends nothing and reports connected: the endpoint has no check', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(world.automate.calls.length, 0);
  assert.deepEqual(world.fake.discoveredDevices, []);
});

test('a configuration Automate would refuse is said on the status, in four languages', async (t) => {
  const world = await createWorld({ config: {} });
  t.after(() => world.app.stop());
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.deepEqual(Object.keys(world.fake.connectionStatus.message).sort(), [
    'de',
    'en',
    'es',
    'fr',
  ]);
  assert.match(world.fake.connectionStatus.message.fr, /secret ou compte Google manquant/);

  await world.fake.configUpdated({ ...BASE_CONFIG, account: 'not-an-address' });
  assert.match(world.fake.connectionStatus.message.en, /not an e-mail address/);

  await world.fake.configUpdated({ ...BASE_CONFIG, devices: 'Kitchen = Pixel; kitchen = Other' });
  assert.match(world.fake.connectionStatus.message.en, /repeated line: kitchen = Other/);

  const ack = await send(world, { message: 'hello' });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /^Non envoyé : la liste des appareils/);
  assert.equal(world.automate.calls.length, 0);

  await world.fake.configUpdated(BASE_CONFIG);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('the scene action sends text to a device of the list, by its name', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ack = await send(world, { message: ' open_garage ', device: 'kitchen' });
  assert.equal(ack.success, true);
  assert.equal(world.automate.calls[0].url, ENDPOINT);
  assert.deepEqual(world.automate.messages, [
    {
      secret: BASE_CONFIG.secret,
      to: ACCOUNT,
      priority: 'normal',
      payload: 'open_garage',
      device: 'Google Pixel 8',
    },
  ]);
  assert.match(JSON.stringify(ack), /1 of 100 in 24 h/);
});

test('JSON payload, priority, every device, the Automate device itself', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  assert.equal(
    (
      await send(world, {
        message: '{"action":"lights","level":3}',
        format: 'json',
        priority: 'high',
      })
    ).success,
    true,
  );
  assert.equal((await send(world, { message: 'x', device: 'samsung SM-X200' })).success, true);
  const [json, exact] = world.automate.messages;
  assert.deepEqual(json.payload, { action: 'lights', level: 3 });
  assert.equal(json.priority, 'high');
  assert.equal('device' in json, false, 'empty device: every device of the account');
  assert.equal(exact.device, 'samsung SM-X200');
});

test('a message the flow could not take fails in red, without a call', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const cases = [
    [{ message: '   ' }, /le message est vide/],
    [{ message: '{"a":', format: 'json' }, /pas du JSON valide/],
    [{ message: 'é'.repeat(1100) }, /dépasse 2 Ko/],
    [{ message: 'x', device: 'Garage' }, /« Garage » n'est pas dans la liste/],
    [{ message: 'x', device: 'google pixel 8' }, /n'est pas dans la liste/],
  ];
  for (const [fields, error] of cases) {
    const ack = await send(world, fields);
    assert.equal(ack.success, false, JSON.stringify(fields));
    assert.match(ack.error.fr, error);
    assert.equal(typeof ack.error.de, 'string');
  }
  assert.equal(world.automate.calls.length, 0);
  // One trigger for the reason "message", not one per failure.
  const failed = events(world.fake, TRIGGERS.FAILED);
  assert.equal(failed.length, 1);
  assert.deepEqual(
    { reason: failed[0].data.reason, origin: failed[0].data.origin },
    { reason: 'message', origin: 'scene_action' },
  );
});

test('a 2 KB payload goes; 2 KB and one byte does not', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  // A JSON string counts its two quotes.
  assert.equal((await send(world, { message: 'a'.repeat(2046) })).success, true);
  assert.equal((await send(world, { message: 'a'.repeat(2047) })).success, false);
  assert.equal(world.automate.calls.length, 1);
});

test('an empty device list takes any device as typed', async (t) => {
  const world = await createWorld({ config: { ...BASE_CONFIG, devices: '' } });
  t.after(() => world.app.stop());
  assert.equal((await send(world, { message: 'x', device: 'motorola edge 40' })).success, true);
  assert.equal(world.automate.messages[0].device, 'motorola edge 40');
});

test('a refused secret turns the status red until Automate takes a message', async (t) => {
  const world = await createWorld({ config: { ...BASE_CONFIG, secret: WRONG_SECRET } });
  t.after(() => world.app.stop());
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  const ack = await send(world, { message: 'x' });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /secret refusé par Automate/);
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.de, /Geheimnis von Automate abgelehnt/);
  const [event] = events(world.fake, TRIGGERS.FAILED);
  assert.equal(event.data.reason, 'secret');
  assert.deepEqual(
    (await rows(world)).components[0].items.map((item) => item.value),
    ['Secret refused', '0 / 100', 'Never'],
  );
  // A refused message is not counted.
  assert.equal(world.app.history.count(), 0);

  // The same configuration again (a reconnection): still red.
  world.gladys.emit('connected');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(world.fake.connectionStatus.connected, false);

  // Revoked secret made valid again on llamalab.com: the next message says so.
  world.automate.secrets.add(WRONG_SECRET);
  assert.equal((await send(world, { message: 'x' })).success, true);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal((await rows(world)).components[0].items[0].value, 'Ready');
});

test('a new secret clears the red status at once', async (t) => {
  const world = await createWorld({ config: { ...BASE_CONFIG, secret: WRONG_SECRET } });
  t.after(() => world.app.stop());
  await send(world, { message: 'x' });
  assert.equal(world.fake.connectionStatus.connected, false);
  await world.fake.configUpdated(BASE_CONFIG);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('a message of unknown fate is never sent again, and counts', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.automate.queue.push({ error: 'socket hang up', sent: true });
  let ack = await send(world, { message: 'x' });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /may have gone, not sent again/);
  assert.equal(world.automate.calls.length, 1);
  assert.equal(world.app.history.count(), 1);

  world.automate.queue.push({ status: 502, body: '<h1>Bad gateway</h1>' });
  ack = await send(world, { message: 'x' });
  assert.equal(ack.success, false);
  assert.equal(world.automate.calls.length, 2);
  assert.equal(world.app.history.count(), 2);
  assert.equal(world.app.history.data.lastSent, null, 'an uncertain message is not "last sent"');
});

test('a request that surely never left is tried once more', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.automate.queue.push({
    error: 'getaddrinfo ENOTFOUND llamalab.com',
    code: 'ENOTFOUND',
    sent: false,
  });
  assert.equal((await send(world, { message: 'x' })).success, true);
  assert.equal(world.automate.calls.length, 2);

  world.automate.queue.push(
    { error: 'connect ECONNREFUSED', code: 'ECONNREFUSED', sent: false },
    { error: 'connect ECONNREFUSED', code: 'ECONNREFUSED', sent: false },
  );
  const ack = await send(world, { message: 'x' });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /llamalab\.com injoignable : rien envoyé/);
  assert.equal(world.app.history.count(), 1, 'never sent: not counted');
});

test('HTTP 429 and a value Automate cannot read are refusals, not counted', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.automate.queue.push({ status: 429, body: '' });
  let ack = await send(world, { message: 'x' });
  assert.match(ack.error.en, /refuses more messages for now/);
  world.automate.queue.push({ status: 400, body: PAGES.missingTo });
  ack = await send(world, { message: 'x' });
  assert.match(ack.error.en, /message refused by Automate \(to\)/);
  assert.equal(world.app.history.count(), 0);
  const reasons = events(world.fake, TRIGGERS.FAILED).map((event) => event.data.reason);
  assert.deepEqual(reasons, ['throttled', 'message']);
});

test('the daily cap stops the messages over a sliding 24 h, and fires once', async (t) => {
  const world = await createWorld({ config: { ...BASE_CONFIG, daily_limit: 2 } });
  t.after(() => world.app.stop());
  assert.equal((await send(world, { message: '1' })).success, true);
  world.advance(60 * 60 * 1000);
  assert.equal((await send(world, { message: '2' })).success, true);
  assert.deepEqual(
    events(world.fake, TRIGGERS.DAILY_LIMIT).map((event) => event.data),
    [{ limit: 2 }],
  );
  const ack = await send(world, { message: '3' });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /plafond quotidien de la configuration atteint/);
  assert.equal(world.automate.calls.length, 2);
  assert.equal(events(world.fake, TRIGGERS.DAILY_LIMIT).length, 1);
  const sent = (await rows(world)).components[0].items[1];
  assert.deepEqual([sent.value, sent.color], ['2 / 2', 'danger']);

  // The first message leaves the window: one more fits.
  world.advance(WINDOW_MS - 60 * 60 * 1000 + 1);
  assert.equal((await send(world, { message: '4' })).success, true);
  // Back at the cap: the trigger, re-armed, fires again.
  assert.equal(events(world.fake, TRIGGERS.DAILY_LIMIT).length, 2);
});

test('messages sent at once cannot overshoot the cap', async (t) => {
  const world = await createWorld({ config: { ...BASE_CONFIG, daily_limit: 2 } });
  t.after(() => world.app.stop());
  const acks = await Promise.all([1, 2, 3, 4].map((n) => send(world, { message: String(n) })));
  assert.deepEqual(
    acks.map((ack) => ack.success),
    [true, true, false, false],
  );
  assert.equal(world.automate.calls.length, 2);
});

test('a restart at the cap does not fire the trigger again', async (t) => {
  const first = await createWorld({ config: { ...BASE_CONFIG, daily_limit: 1 } });
  await send(first, { message: 'x' });
  assert.equal(events(first.fake, TRIGGERS.DAILY_LIMIT).length, 1);
  await first.app.stop();
  const world = await createWorld({
    config: { ...BASE_CONFIG, daily_limit: 1 },
    stored: first.store.data,
  });
  t.after(() => world.app.stop());
  assert.equal((await send(world, { message: 'x' })).success, false);
  assert.equal(events(world.fake, TRIGGERS.DAILY_LIMIT).length, 0);
});

test('the count survives a restart (stored under /data)', async (t) => {
  const first = await createWorld();
  await send(first, { message: 'x' });
  await first.app.stop();
  const world = await createWorld({ stored: first.store.data });
  t.after(() => world.app.stop());
  assert.equal(world.app.history.count(), 1);
  assert.equal((await rows(world)).components[0].items[1].value, '1 / 100');
});

test('delivery_failed fires at most once per reason every 15 minutes', async (t) => {
  const world = await createWorld({ config: { ...BASE_CONFIG, secret: WRONG_SECRET } });
  t.after(() => world.app.stop());
  await send(world, { message: 'x' });
  await send(world, { message: 'x' });
  assert.equal(events(world.fake, TRIGGERS.FAILED).length, 1);
  world.advance(FAILURE_EVENT_INTERVAL_MS);
  await send(world, { message: 'x' });
  assert.equal(events(world.fake, TRIGGERS.FAILED).length, 2);
  assert.deepEqual(Object.keys(events(world.fake, TRIGGERS.FAILED)[0].data), [
    'reason',
    'origin',
    'error',
  ]);
});

// --- Gladys messages -------------------------------------------------------------

test('a Gladys message goes to the users who enabled it, as text', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  assert.equal((await world.fake.sendMessage({}, { text: 'x' })).success, true);
  assert.equal((await world.fake.sendMessage({ enabled: false }, { text: 'x' })).success, true);
  assert.equal(world.automate.calls.length, 0, 'not enabled: nothing sent');

  const ack = await world.fake.sendMessage(
    { enabled: true, device: 'Tablet', account: 'me@example.org', priority: 'high' },
    { text: 'The washing machine is done' },
  );
  assert.equal(ack.success, true);
  assert.deepEqual(world.automate.messages[0], {
    secret: BASE_CONFIG.secret,
    to: 'me@example.org',
    priority: 'high',
    payload: 'The washing machine is done',
    device: 'samsung SM-X200',
  });
  assert.equal(world.automate.calls[0].timeoutMs, MESSAGE_TIMEOUT_MS);

  await world.fake.sendMessage(
    { enabled: true },
    { text: 'Hi', file: 'data:image/jpeg;base64,AAAA' },
  );
  const second = world.automate.messages[1];
  assert.equal(second.to, ACCOUNT);
  assert.equal(second.payload, 'Hi\n\nImage not sent: an Automate message holds 2 KB.');
});

test('a long Gladys message is cut to 2 KB rather than lost', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ack = await world.fake.sendMessage({ enabled: true }, { text: 'é'.repeat(4096) });
  assert.equal(ack.success, true);
  const { payload } = world.automate.messages[0];
  assert.ok(Buffer.byteLength(JSON.stringify(payload)) <= 2048);
  assert.ok(payload.endsWith('…'));
});

test('a long Gladys message with an image keeps the note whole', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await world.fake.sendMessage({ enabled: true }, { text: 'a'.repeat(3000), file: 'data:x' });
  const { payload } = world.automate.messages[0];
  assert.ok(Buffer.byteLength(JSON.stringify(payload)) <= 2048);
  assert.ok(payload.endsWith('…\n\nImage not sent: an Automate message holds 2 KB.'));
});

test('a Gladys message that fails is reported to the core, never resent', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  let ack = await world.fake.sendMessage({ enabled: true, account: 'nope' }, { text: 'x' });
  assert.equal(ack.success, false);
  world.automate.queue.push({ error: 'connect ECONNREFUSED', code: 'ECONNREFUSED', sent: false });
  ack = await world.fake.sendMessage({ enabled: true }, { text: 'x' });
  assert.equal(ack.success, false);
  assert.equal(world.automate.calls.length, 1, 'no second try within the 5 s of the core');
  assert.ok(!JSON.stringify(ack).includes(BASE_CONFIG.secret));
  const origins = events(world.fake, TRIGGERS.FAILED).map((event) => event.data.origin);
  assert.deepEqual(origins, ['gladys_message', 'gladys_message']);
});

// --- Test action and widget ------------------------------------------------------

test('the test action sends a test message to every device and says so', async (t) => {
  const world = await createWorld({ config: { ...BASE_CONFIG, language: 'fr' } });
  t.after(() => world.app.stop());
  const ack = await world.fake.action(ACTION_KEY, {});
  assert.equal(ack.success, true);
  assert.equal(world.automate.messages[0].payload, 'Message de test de Gladys');
  assert.equal('device' in world.automate.messages[0], false);
  assert.match(JSON.stringify(ack), /Message envoyé à Automate \(1 sur 100 en 24 h\)/);

  world.automate.secrets.clear();
  const failed = await world.fake.action(ACTION_KEY, {});
  assert.equal(failed.success, false);
  assert.match(failed.error.fr, /^Non envoyé : secret refusé/);
  assert.equal(events(world.fake, TRIGGERS.FAILED).length, 0, 'the user sees the test result');
});

test('the widget: state, count, last message, last failure, test button', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  let content = await rows(world);
  assert.deepEqual(validateWidgetContent(content).errors ?? [], []);
  assert.deepEqual(
    content.components[0].items.map((item) => item.value),
    ['Ready', '0 / 100', 'Never'],
  );
  assert.equal(content.components[1].action.key, TEST_ACTION);

  const ack = await world.fake.widgetAction(WIDGET_KEY, TEST_ACTION);
  assert.equal(ack.success, true);
  world.automate.queue.push({ status: 429 });
  await send(world, { message: 'x' });
  content = await rows(world);
  assert.deepEqual(
    content.components[0].items.map((item) => item.value),
    ['Ready', '1 / 100', AT_TEN, 'Too many messages'],
  );
  assert.ok(world.fake.widgetRefreshes.length > 0);

  content = await rows(world, { show_last_failure: false, show_test_button: false });
  assert.equal(content.components.length, 1);
  assert.equal(content.components[0].items.length, 3);
  const unknown = await world.fake.widgetAction(WIDGET_KEY, 'other');
  assert.equal(unknown.success, false);
  assert.equal(typeof unknown.error.fr, 'string');

  const notConfigured = await createWorld({ config: {} });
  t.after(() => notConfigured.app.stop());
  assert.equal((await rows(notConfigured)).components[0].items[0].value, 'Not configured');
  const refused = await notConfigured.fake.widgetAction(WIDGET_KEY, TEST_ACTION);
  assert.equal(refused.success, false);
  assert.match(refused.error.en, /^Not sent: secret or Google account missing/);
});
