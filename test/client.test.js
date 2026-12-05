// -----------------------------------------------------------------------------
// The client of the Automate cloud endpoint, the configuration parsing and the
// message building, on their own.
// -----------------------------------------------------------------------------

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AutomateClient,
  ENDPOINT,
  ERROR_KINDS,
  errorField,
  errorOfResponse,
} from '../src/automate/client.js';
import { normalizeConfig, normalizeContact, parseDevices, resolveDevice } from '../src/config.js';
import { fitText, fromSceneAction } from '../src/message.js';
import { PAGES, SECRET, createFakeAutomate } from './helpers/fakeAutomate.js';

test('the error pages of llamalab.com name the field at fault', () => {
  assert.equal(errorField(PAGES.missingSecret), 'secret');
  assert.equal(errorField(PAGES.missingTo), 'to');
  assert.equal(errorField(PAGES.badValue), '');
  assert.equal(errorField(PAGES.badSecret), 'secret');
  assert.equal(errorField('<html>nothing</html>'), '');
});

test('each answer of the endpoint has its kind', () => {
  const kind = (status, body = '') => errorOfResponse({ status, body }).kind;
  assert.equal(kind(401, PAGES.badSecret), ERROR_KINDS.SECRET_REFUSED);
  assert.equal(kind(400, PAGES.missingSecret), ERROR_KINDS.SECRET_REFUSED);
  assert.equal(kind(400, PAGES.missingTo), ERROR_KINDS.REFUSED);
  assert.equal(errorOfResponse({ status: 400, body: PAGES.missingTo }).detail, 'to');
  assert.equal(kind(400, PAGES.badValue), ERROR_KINDS.REFUSED);
  assert.equal(errorOfResponse({ status: 400, body: PAGES.badValue }).detail, 'HTTP 400');
  assert.equal(kind(429), ERROR_KINDS.THROTTLED);
  assert.equal(kind(500), ERROR_KINDS.UNCERTAIN);
  assert.equal(kind(302), ERROR_KINDS.UNCERTAIN);
  assert.equal(errorOfResponse({ status: 503, body: '' }).uncertain, true);
});

test('the client posts the documented JSON body, the device only when set', async () => {
  const automate = createFakeAutomate();
  const client = new AutomateClient({ request: automate.request, secret: SECRET });
  await client.send({ to: 'a@example.com', device: null, priority: 'normal', payload: { a: [1] } });
  await client.send({
    to: 'a@example.com',
    device: 'Google Pixel 8',
    priority: 'high',
    payload: 'x',
  });
  assert.equal(automate.calls[0].url, ENDPOINT);
  assert.deepEqual(automate.messages, [
    { secret: SECRET, to: 'a@example.com', priority: 'normal', payload: { a: [1] } },
    {
      secret: SECRET,
      to: 'a@example.com',
      priority: 'high',
      payload: 'x',
      device: 'Google Pixel 8',
    },
  ]);
});

test('the client never logs nor throws the secret', async () => {
  const automate = createFakeAutomate();
  const client = new AutomateClient({ request: automate.request, secret: 'nope-secret' });
  const error = await client
    .send({ to: 'a@example.com', device: null, priority: 'normal', payload: 'x' })
    .catch((err) => err);
  assert.equal(error.kind, ERROR_KINDS.SECRET_REFUSED);
  assert.ok(!JSON.stringify({ ...error, message: error.message }).includes('nope-secret'));
});

test('the device list: names, devices, separators, mistakes', () => {
  assert.deepEqual(parseDevices(' Kitchen = Google Pixel 8 ;\nsamsung SM-X200; ;'), {
    devices: [
      { name: 'Kitchen', device: 'Google Pixel 8' },
      { name: 'samsung SM-X200', device: 'samsung SM-X200' },
    ],
    errors: [],
  });
  assert.deepEqual(parseDevices('= Pixel; Tablet =; A = 1; a = 2').errors, [
    '= Pixel',
    'Tablet =',
    'a = 2',
  ]);
  assert.deepEqual(parseDevices(undefined), { devices: [], errors: [] });
  const many = Array.from({ length: 21 }, (_, i) => `D${i}`).join(';');
  assert.deepEqual(parseDevices(many).errors, ['D20']);
});

test('a device is found by its name (any case) or as Automate names it (exact case)', () => {
  const { devices } = parseDevices('Kitchen = Google Pixel 8');
  assert.deepEqual(resolveDevice('KITCHEN', devices), { device: 'Google Pixel 8' });
  assert.deepEqual(resolveDevice('Google Pixel 8', devices), { device: 'Google Pixel 8' });
  assert.equal(resolveDevice('google pixel 8', devices), null);
  assert.deepEqual(resolveDevice('', devices), { device: null });
  assert.deepEqual(resolveDevice('anything', []), { device: 'anything' });
});

test('the configuration falls back to the defaults of the manifest', () => {
  const config = normalizeConfig({ daily_limit: '0', priority: 'HIGH', language: 'it' });
  assert.equal(config.daily_limit, 100);
  assert.equal(config.priority, 'high');
  assert.equal(config.language, 'fr');
  assert.equal(normalizeConfig({ daily_limit: 99999 }).daily_limit, 10000);
  assert.equal(normalizeConfig({ daily_limit: '12' }).daily_limit, 12);
  assert.equal(normalizeConfig(null).secret, '');
  assert.deepEqual(normalizeContact(null), {
    enabled: false,
    account: '',
    device: '',
    priority: null,
  });
});

test('text cut to the 2 KB of a payload, characters kept whole', () => {
  const cut = fitText('😀'.repeat(1000));
  assert.ok(Buffer.byteLength(JSON.stringify(cut)) <= 2048);
  assert.ok(Buffer.byteLength(JSON.stringify(cut)) > 2040);
  assert.ok(!cut.includes('�'));
  assert.equal(fitText('short'), 'short');
});

test('a scene message: a number typed in a variable, JSON values of any type', () => {
  const config = normalizeConfig({ account: 'a@example.com' });
  assert.equal(fromSceneAction({ message: 42 }, config).payload, '42');
  assert.equal(fromSceneAction({ message: 'true', format: 'json' }, config).payload, true);
  assert.deepEqual(fromSceneAction({ message: '[1,"a"]', format: 'json' }, config).payload, [
    1,
    'a',
  ]);
  assert.equal(fromSceneAction({ message: 'x', priority: 'bogus' }, config).priority, 'normal');
});
