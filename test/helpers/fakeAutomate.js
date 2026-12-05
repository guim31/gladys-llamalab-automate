// -----------------------------------------------------------------------------
// An in-memory Automate cloud endpoint, answering like the real one: the error
// pages are the ones llamalab.com served on 05/12/2026
// (test/fixtures/automate/), the checks follow the documentation of
// https://llamalab.com/automate/cloud/ and what the endpoint did with bad
// requests (no secret → 400 "secret", no recipient → 400 "to", a priority it
// does not know → 400 "", wrong secret → 401 "secret").
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';

const page = (name) =>
  readFileSync(new URL(`../fixtures/automate/${name}.html`, import.meta.url), 'utf8');

export const PAGES = {
  missingSecret: page('error-400-secret'),
  missingTo: page('error-400-to'),
  badValue: page('error-400-empty'),
  badSecret: page('error-401-secret'),
};

// Invented: the real secrets are long opaque strings from llamalab.com.
export const SECRET = '1.test-secret-0123456789abcdef';
export const WRONG_SECRET = '1.revoked-secret-fedcba9876543210';
export const ACCOUNT = 'household@example.com';

export function createFakeAutomate() {
  const fake = {
    calls: [],
    secrets: new Set([SECRET]),
    /** Next answers forced by a test: { status, body } or { error, sent }. */
    queue: [],
    async request(url, { json, timeoutMs }) {
      fake.calls.push({ url, json: structuredClone(json), timeoutMs });
      const forced = fake.queue.shift();
      if (forced?.error) {
        const error = new Error(forced.error);
        error.code = forced.code ?? 'ECONNRESET';
        error.sent = forced.sent;
        throw error;
      }
      if (forced) {
        return { status: forced.status, headers: {}, body: forced.body ?? '' };
      }
      if (!json.secret) {
        return { status: 400, headers: {}, body: PAGES.missingSecret };
      }
      if (!json.to) {
        return { status: 400, headers: {}, body: PAGES.missingTo };
      }
      if (json.priority && !['normal', 'high'].includes(String(json.priority).toLowerCase())) {
        return { status: 400, headers: {}, body: PAGES.badValue };
      }
      if (!fake.secrets.has(json.secret)) {
        return { status: 401, headers: {}, body: PAGES.badSecret };
      }
      return { status: 200, headers: {}, body: '' };
    },
    get messages() {
      return fake.calls.map((call) => call.json);
    },
  };
  fake.request = fake.request.bind(fake);
  return fake;
}

export function createMemoryStore(initial = {}) {
  const store = {
    data: structuredClone(initial),
    saves: 0,
    async load() {
      return structuredClone(store.data);
    },
    async save(data) {
      store.saves += 1;
      store.data = structuredClone(data);
    },
    async flush() {},
  };
  return store;
}
