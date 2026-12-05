// -----------------------------------------------------------------------------
// Client of the Automate cloud message endpoint (LlamaLab):
//
//   POST https://llamalab.com/automate/cloud/message
//   { secret, to, device?, priority?, payload? }   (JSON: any JSON payload)
//
// The endpoint answers a small HTML page whose <h1> is "Error <status>" and
// whose first <p> names the field at fault, as observed on 05/12/2026:
//   400 "secret"  no secret        401 "secret"  secret refused
//   400 "to"      no recipient     400 ""        a value it cannot read
// A success answers 2xx. The payload is limited to 2 KB; LlamaLab publishes no
// rate limit, but Google may throttle "high" priority messages.
//
// Errors carry a `kind` (ERROR_KINDS) the rest of the code reads, and
// `uncertain` when the message may have been delivered anyway: such a message
// is never sent again (a duplicate would run the flow twice).
// -----------------------------------------------------------------------------

import { httpPost } from './http.js';

export const ENDPOINT = 'https://llamalab.com/automate/cloud/message';

// "max 2KB" in the documentation of the endpoint and of the blocks.
export const MAX_PAYLOAD_BYTES = 2048;

export const ERROR_KINDS = {
  NOT_CONFIGURED: 'not_configured',
  INVALID_ACCOUNT: 'invalid_account',
  INVALID_DEVICES: 'invalid_devices',
  UNKNOWN_DEVICE: 'unknown_device',
  EMPTY_MESSAGE: 'empty_message',
  INVALID_JSON: 'invalid_json',
  PAYLOAD_TOO_LARGE: 'payload_too_large',
  DAILY_LIMIT: 'daily_limit',
  SECRET_REFUSED: 'secret_refused',
  REFUSED: 'refused',
  THROTTLED: 'throttled',
  UNREACHABLE: 'unreachable',
  UNCERTAIN: 'uncertain',
};

// The reasons of the `delivery_failed` trigger: a few families a scene can
// tell apart, rather than every kind.
export const FAILURE_REASONS = [
  'configuration',
  'secret',
  'message',
  'daily_limit',
  'throttled',
  'unreachable',
  'uncertain',
];

const REASON_OF_KIND = {
  [ERROR_KINDS.NOT_CONFIGURED]: 'configuration',
  [ERROR_KINDS.INVALID_ACCOUNT]: 'configuration',
  [ERROR_KINDS.INVALID_DEVICES]: 'configuration',
  [ERROR_KINDS.SECRET_REFUSED]: 'secret',
  [ERROR_KINDS.UNKNOWN_DEVICE]: 'message',
  [ERROR_KINDS.EMPTY_MESSAGE]: 'message',
  [ERROR_KINDS.INVALID_JSON]: 'message',
  [ERROR_KINDS.PAYLOAD_TOO_LARGE]: 'message',
  [ERROR_KINDS.REFUSED]: 'message',
  [ERROR_KINDS.DAILY_LIMIT]: 'daily_limit',
  [ERROR_KINDS.THROTTLED]: 'throttled',
  [ERROR_KINDS.UNREACHABLE]: 'unreachable',
  [ERROR_KINDS.UNCERTAIN]: 'uncertain',
};

/** The trigger reason of an error kind (`uncertain` for an unknown one). */
export const failureReason = (kind) => REASON_OF_KIND[kind] ?? 'uncertain';

export class AutomateError extends Error {
  /**
   * @param {string} kind one of ERROR_KINDS
   * @param {string} message English, for the logs (never the secret)
   * @param {object} [extra]
   * @param {number} [extra.status] HTTP status, when the endpoint answered
   * @param {string} [extra.detail] the field the endpoint named, or a device name
   */
  constructor(kind, message, { status, detail } = {}) {
    super(message);
    this.name = 'AutomateError';
    this.kind = kind;
    this.status = status;
    this.detail = detail;
    this.uncertain = kind === ERROR_KINDS.UNCERTAIN;
  }
}

/** Size of a payload as the endpoint counts it (UTF-8 bytes of its JSON). */
export const payloadBytes = (payload) => Buffer.byteLength(JSON.stringify(payload), 'utf8');

/** The field the error page names ("secret", "to"…), or ''. */
export function errorField(body) {
  const match = /<h1>[^<]*<\/h1>\s*<p>([^<]{0,40})<\/p>/i.exec(body ?? '');
  return match ? match[1].trim() : '';
}

/**
 * The error of an answer that is not a success.
 * @param {{ status: number, body: string }} response
 */
export function errorOfResponse({ status, body }) {
  const field = errorField(body);
  if (status === 401 || status === 403 || (status === 400 && field === 'secret')) {
    return new AutomateError(ERROR_KINDS.SECRET_REFUSED, `Secret refused (HTTP ${status})`, {
      status,
    });
  }
  if (status === 429) {
    return new AutomateError(ERROR_KINDS.THROTTLED, 'Too many messages (HTTP 429)', { status });
  }
  if (status >= 400 && status < 500) {
    const what = field ? `: ${field}` : '';
    return new AutomateError(ERROR_KINDS.REFUSED, `Message refused (HTTP ${status}${what})`, {
      status,
      detail: field || `HTTP ${status}`,
    });
  }
  // 5xx (the server may have passed it on before failing), a redirect, or an
  // answer no documented exchange gives: the message may or may not be out.
  return new AutomateError(ERROR_KINDS.UNCERTAIN, `Unexpected answer (HTTP ${status})`, {
    status,
  });
}

export class AutomateClient {
  /**
   * @param {object} options
   * @param {typeof httpPost} [options.request]
   * @param {string} options.secret
   * @param {number} [options.timeoutMs]
   */
  constructor({ request = httpPost, secret, timeoutMs = 10_000 }) {
    this.request = request;
    this.secret = secret;
    this.timeoutMs = timeoutMs;
  }

  /**
   * Sends one message. Resolves when the endpoint accepted it.
   * @param {object} message
   * @param {string} message.to Google account of the recipient
   * @param {string|null} [message.device] Automate device, null for every device
   * @param {'normal'|'high'} message.priority
   * @param {unknown} message.payload text or any JSON value, 2 KB at most
   * @param {object} [options]
   * @param {number} [options.timeoutMs]
   */
  async send({ to, device, priority, payload }, { timeoutMs = this.timeoutMs } = {}) {
    if (payloadBytes(payload) > MAX_PAYLOAD_BYTES) {
      throw new AutomateError(ERROR_KINDS.PAYLOAD_TOO_LARGE, 'Payload over 2 KB');
    }
    const body = { secret: this.secret, to, priority, payload };
    if (device) {
      body.device = device;
    }
    let response;
    try {
      response = await this.request(ENDPOINT, { json: body, timeoutMs });
    } catch (err) {
      // Before the body left, the message surely did not go; after, maybe.
      throw err?.sent === false
        ? new AutomateError(ERROR_KINDS.UNREACHABLE, `Endpoint unreachable: ${err.message}`)
        : new AutomateError(ERROR_KINDS.UNCERTAIN, `No answer: ${err?.message}`);
    }
    if (response.status >= 200 && response.status < 300) {
      return;
    }
    throw errorOfResponse(response);
  }
}
