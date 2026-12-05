// -----------------------------------------------------------------------------
// Integration configuration (the `config_schema` of the manifest) and the
// per-user "My account" values (`contact_schema`), normalized so the rest of
// the code never deals with `undefined`, stray spaces or a priority Automate
// does not know.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// The two priorities of the Automate cloud endpoint (the values of its form).
export const PRIORITIES = ['normal', 'high'];

// Bounds of the daily cap (number field of the manifest).
export const DAILY_LIMIT_MIN = 1;
export const DAILY_LIMIT_MAX = 10000;

// More devices in one configuration is a typing mistake, not a household.
export const MAX_DEVICES = 20;
// Automate takes any text as the device; a longer one is a paste gone wrong.
export const MAX_DEVICE_LENGTH = 100;

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js).
export const DEFAULT_CONFIG = {
  secret: '',
  account: '',
  devices: '',
  priority: 'normal',
  daily_limit: 100,
  language: 'fr',
};

// Good enough to catch a typo; Google decides the rest.
export const ACCOUNT_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const trimmed = (value) => (typeof value === 'string' ? value.trim() : '');

/**
 * A priority as Automate takes it, or null when empty or unknown.
 * @param {unknown} value
 * @returns {'normal'|'high'|null}
 */
export function parsePriority(value) {
  const text = trimmed(value).toLowerCase();
  return PRIORITIES.includes(text) ? text : null;
}

/**
 * The device list typed by the user: one entry per line (or separated by
 * semicolons), each `Name = Automate device` or just `Automate device` (the
 * name is then the device itself). Names are matched without case; devices
 * are kept as typed (Automate compares them with case).
 * @param {unknown} value
 * @returns {{ devices: Array<{ name: string, device: string }>, errors: string[] }}
 */
export function parseDevices(value) {
  const devices = [];
  const errors = [];
  const entries = trimmed(value)
    .split(/[\n;]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
  for (const entry of entries) {
    const index = entry.indexOf('=');
    const name = (index === -1 ? entry : entry.slice(0, index)).trim();
    const device = (index === -1 ? entry : entry.slice(index + 1)).trim();
    if (name === '' || device === '' || device.length > MAX_DEVICE_LENGTH) {
      errors.push(entry);
    } else if (devices.some((known) => known.name.toLowerCase() === name.toLowerCase())) {
      errors.push(entry);
    } else {
      devices.push({ name, device });
    }
  }
  if (devices.length > MAX_DEVICES) {
    errors.push(...devices.splice(MAX_DEVICES).map(({ name }) => name));
  }
  return { devices, errors };
}

/**
 * The Automate device a scene, a widget or a user asks for: a name of the
 * list (any case) or a device of the list as typed. With an empty list, any
 * text is taken as the device itself. Empty: every device of the account.
 * @param {unknown} value
 * @param {Array<{ name: string, device: string }>} devices
 * @returns {{ device: string|null }|null} null when the list does not know it
 */
export function resolveDevice(value, devices) {
  const text = trimmed(value);
  if (text === '') {
    return { device: null };
  }
  const byName = devices.find((entry) => entry.name.toLowerCase() === text.toLowerCase());
  if (byName) {
    return { device: byName.device };
  }
  if (devices.length === 0 || devices.some((entry) => entry.device === text)) {
    return text.length > MAX_DEVICE_LENGTH ? null : { device: text };
  }
  return null;
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} [raw] config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const config = raw ?? {};
  const { devices, errors } = parseDevices(config.devices);
  const limit = Number(config.daily_limit);
  return {
    secret: trimmed(config.secret),
    account: trimmed(config.account),
    devices,
    device_errors: errors,
    priority: parsePriority(config.priority) ?? DEFAULT_CONFIG.priority,
    daily_limit:
      Number.isFinite(limit) && limit >= DAILY_LIMIT_MIN && config.daily_limit !== ''
        ? Math.min(Math.floor(limit), DAILY_LIMIT_MAX)
        : DEFAULT_CONFIG.daily_limit,
    language: LANGUAGES.includes(config.language) ? config.language : DEFAULT_CONFIG.language,
  };
}

/**
 * The "My account" values of one user, as Gladys hands them to onSendMessage.
 * Not enabled: the user receives nothing.
 * @param {Record<string, unknown>} [contact]
 * @returns {{ enabled: boolean, account: string, device: string, priority: string|null }}
 */
export function normalizeContact(contact = {}) {
  const values = contact ?? {};
  return {
    enabled: values.enabled === true || values.enabled === 'true',
    account: trimmed(values.account),
    device: trimmed(values.device),
    priority: parsePriority(values.priority),
  };
}
