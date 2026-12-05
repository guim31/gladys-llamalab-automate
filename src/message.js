// -----------------------------------------------------------------------------
// Gladys message / scene action / test → the fields of an Automate cloud
// message. Pure functions, no I/O.
//
// - A scene sends text, or JSON (the flow then reads a dictionary or a list).
//   A payload over 2 KB is refused: cut, a JSON value would be broken and a
//   command ambiguous.
// - A Gladys message (onSendMessage) is a text: cut to 2 KB with an ellipsis,
//   so the user still gets it. Its camera image cannot follow (2 KB): a line
//   says so instead.
// -----------------------------------------------------------------------------

import { parsePriority, resolveDevice } from './config.js';
import { AutomateError, ERROR_KINDS, MAX_PAYLOAD_BYTES, payloadBytes } from './automate/client.js';
import { IMAGE_DROPPED, TEST_PAYLOAD, pick } from './texts.js';

export const FORMATS = ['text', 'json'];

const asText = (value) =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';

/** Cuts a text so its JSON fits in `maxBytes`, an ellipsis included. */
export function fitText(text, maxBytes = MAX_PAYLOAD_BYTES) {
  if (payloadBytes(text) <= maxBytes) {
    return text;
  }
  const characters = Array.from(text);
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (payloadBytes(`${characters.slice(0, middle).join('')}…`) <= maxBytes) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return `${characters.slice(0, low).join('')}…`;
}

function deviceOf(value, config) {
  const resolved = resolveDevice(value, config.devices);
  if (!resolved) {
    throw new AutomateError(ERROR_KINDS.UNKNOWN_DEVICE, 'Device not in the list', {
      detail: asText(value).slice(0, 40),
    });
  }
  return resolved.device;
}

/**
 * The message of the "Send an Automate message" scene action.
 * @param {Record<string, unknown>} fields the resolved scene action fields
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 */
export function fromSceneAction(fields, config) {
  const text = asText(fields?.message);
  if (text === '') {
    throw new AutomateError(ERROR_KINDS.EMPTY_MESSAGE, 'Empty message');
  }
  let payload = text;
  if (asText(fields?.format) === 'json') {
    try {
      payload = JSON.parse(text);
    } catch {
      throw new AutomateError(ERROR_KINDS.INVALID_JSON, 'The message is not valid JSON');
    }
  }
  if (payloadBytes(payload) > MAX_PAYLOAD_BYTES) {
    throw new AutomateError(ERROR_KINDS.PAYLOAD_TOO_LARGE, 'Payload over 2 KB');
  }
  return {
    to: config.account,
    device: deviceOf(fields?.device, config),
    priority: parsePriority(fields?.priority) ?? config.priority,
    payload,
  };
}

/**
 * The message for a Gladys message to one user (onSendMessage).
 * @param {{ text?: unknown, file?: unknown }} gladysMessage
 * @param {ReturnType<import('./config.js').normalizeContact>} contact
 * @param {ReturnType<import('./config.js').normalizeConfig>} config
 */
export function fromGladysMessage(gladysMessage, contact, config) {
  const { text, file } = gladysMessage ?? {};
  let body = asText(text);
  if (file) {
    // The note is kept whole: the text is cut to leave room for it.
    const note = pick(IMAGE_DROPPED, config.language);
    // The two JSON strings share one pair of quotes once joined.
    const room = MAX_PAYLOAD_BYTES - payloadBytes(`\n\n${note}`) + 2;
    body = body === '' ? note : `${fitText(body, room)}\n\n${note}`;
  }
  if (body === '') {
    throw new AutomateError(ERROR_KINDS.EMPTY_MESSAGE, 'Empty message');
  }
  return {
    to: contact.account || config.account,
    device: deviceOf(contact.device, config),
    priority: contact.priority ?? config.priority,
    payload: fitText(body),
  };
}

/** The test message of the action and of the widget button: every device of the account. */
export function testMessage(config) {
  return {
    to: config.account,
    device: null,
    priority: 'normal',
    payload: pick(TEST_PAYLOAD, config.language),
  };
}
