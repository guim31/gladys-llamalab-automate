// -----------------------------------------------------------------------------
// The integration wired to the fake Gladys of the SDK and to the fake
// Automate endpoint, on a clock the test moves.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { ACCOUNT, SECRET, createFakeAutomate, createMemoryStore } from './fakeAutomate.js';

export const BASE_CONFIG = {
  secret: SECRET,
  account: ACCOUNT,
  devices: 'Kitchen = Google Pixel 8; Tablet = samsung SM-X200',
  language: 'en',
};

export async function createWorld({
  config = BASE_CONFIG,
  stored = {},
  automate = createFakeAutomate(),
  connect = true,
} = {}) {
  const gladys = createFakeGladys({ config });
  const store = createMemoryStore(stored);
  const clock = { time: new Date('2026-12-05T10:00:00Z') };
  const app = registerHandlers(gladys, {
    request: automate.request,
    store,
    now: () => new Date(clock.time),
  });
  if (connect) {
    await gladys.connect();
  }
  const advance = (ms) => {
    clock.time = new Date(clock.time.getTime() + ms);
  };
  return { gladys, fake: gladys.fake, automate, store, clock, advance, app };
}
