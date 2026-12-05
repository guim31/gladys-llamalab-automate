// -----------------------------------------------------------------------------
// The integration: wires the Gladys SDK to the Automate cloud endpoint.
//
// - Scene action `send_message`: a text or JSON payload to one Automate device
//   (or every device of the account), received by the "Cloud message receive"
//   block of a flow.
// - onSendMessage: Gladys sends a message to ONE user (a scene "Send a
//   message", the replies of the brain, the system messages). Users who
//   enabled it in "My account" receive it as a text payload.
// - Action `test_connection` and the widget button: a test message to every
//   device of the account. The endpoint has no way to check a secret without
//   sending: nothing is sent at start, the status turns red once Automate
//   refuses the secret, green again once it takes a message.
// - Daily cap: every message that may have reached Automate counts over a
//   sliding 24 h window (src/history.js); beyond the cap nothing is sent and
//   the `daily_limit_reached` trigger fires once.
// - No message is sent twice when its fate is unknown (timeout after the body
//   left, 5xx): a duplicate would run the flow twice. Only a request that
//   surely never left (DNS, refused connection) is tried a second time.
// - Trigger `delivery_failed`: at most once per reason per 15 minutes, so a
//   scene answering it with another Automate message cannot loop.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ACCOUNT_PATTERN, normalizeConfig, normalizeContact } from './config.js';
import { AutomateClient, AutomateError, ERROR_KINDS, failureReason } from './automate/client.js';
import { httpPost } from './automate/http.js';
import { History } from './history.js';
import { createFailureLog } from './log.js';
import { fromGladysMessage, fromSceneAction, testMessage } from './message.js';
import { Store } from './store.js';
import { REPORT_TEXT, each, errorText, errorTexts } from './texts.js';
import { TEST_ACTION, WIDGET_KEY, buildWidgetContent } from './widgets.js';

const logger = createLogger({ name: 'automate' });

/**
 * A failed user action: Gladys shows in red what a handler throws, in green
 * what it returns. The message is the multi-language object of the report.
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

export const ACTION_KEY = 'test_connection';
export const SCENE_ACTION_KEY = 'send_message';
export const TRIGGERS = {
  FAILED: 'delivery_failed',
  DAILY_LIMIT: 'daily_limit_reached',
};

export const FAILURE_EVENT_INTERVAL_MS = 15 * 60 * 1000;
// Gladys waits 5 s for the ack of a message: answer before, even if Automate is slow.
export const MESSAGE_TIMEOUT_MS = 4000;
// Two tries of 10 s at most: under the 30 s of the scene action and of the test.
export const ACTION_TIMEOUT_MS = 10_000;

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [options] replaced by the tests
 * @param {typeof httpPost} [options.request]
 * @param {{ load(): Promise<object>, save(data: object): Promise<void>, flush(): Promise<void> }} [options.store]
 * @param {() => Date} [options.now]
 */
export function registerHandlers(gladys, options = {}) {
  const { request = httpPost, store = new Store(), now = () => new Date() } = options;

  const history = new History({ store, now });
  const loaded = history.load();

  let config = normalizeConfig({});
  let configError = new AutomateError(ERROR_KINDS.NOT_CONFIGURED, 'Not configured yet');
  let client = null;
  let secretRefused = false; // Automate refused the secret of this configuration
  let generation = 0; // bumped at each configuration: stale answers are ignored
  let inFlight = 0; // messages being sent: they hold a place under the cap
  let lastStatus = null; // the last connection status published, to publish changes only
  let appliedRaw = null; // the configuration applied last, as received
  const lastFailureEvent = new Map(); // reason → time of the last delivery_failed event
  const statusLog = createFailureLog(logger, { recovered: 'Connection status published again' });
  const deliveryLog = createFailureLog(logger, { recovered: 'Automate takes messages again' });

  // --- Gladys side effects, never fatal --------------------------------------

  async function publishStatus() {
    const error =
      configError ??
      (secretRefused ? new AutomateError(ERROR_KINDS.SECRET_REFUSED, 'Secret refused') : null);
    const message = error ? errorTexts(error) : undefined;
    const key = JSON.stringify([error === null, message ?? null]);
    if (key === lastStatus || !gladys.connected) {
      return;
    }
    try {
      await (error ? gladys.setConnectionStatus(false, message) : gladys.setConnectionStatus(true));
      lastStatus = key;
      statusLog.ok();
    } catch (err) {
      statusLog.fail(`Cannot publish the connection status: ${err.message}`);
    }
  }

  async function fire(key, data) {
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.warn(`Cannot fire the "${key}" trigger: ${err.message}`);
    }
  }

  function refreshWidget() {
    try {
      gladys.requestWidgetRefresh(WIDGET_KEY);
    } catch (err) {
      logger.debug(`Widget refresh not requested: ${err.message}`);
    }
  }

  // --- Configuration -----------------------------------------------------------

  function applyConfig(raw) {
    const text = JSON.stringify(raw ?? {});
    if (text !== appliedRaw) {
      // Another secret may be good: say nothing of it until Automate answers.
      secretRefused = false;
    }
    appliedRaw = text;
    config = normalizeConfig(raw);
    generation += 1;
    if (config.secret === '' || config.account === '') {
      configError = new AutomateError(ERROR_KINDS.NOT_CONFIGURED, 'Secret or account missing');
    } else if (!ACCOUNT_PATTERN.test(config.account)) {
      configError = new AutomateError(ERROR_KINDS.INVALID_ACCOUNT, 'Account is not an e-mail');
    } else if (config.device_errors.length > 0) {
      configError = new AutomateError(ERROR_KINDS.INVALID_DEVICES, 'Device list unreadable', {
        detail: config.device_errors[0].slice(0, 40),
      });
    } else {
      configError = null;
    }
    client = configError
      ? null
      : new AutomateClient({ request, secret: config.secret, timeoutMs: ACTION_TIMEOUT_MS });
    if (configError) {
      logger.warn(`Configuration incomplete: ${configError.message}`);
    } else {
      logger.info(`Configured: ${config.devices.length} device(s) listed`);
    }
    refreshWidget();
    return publishStatus();
  }

  // --- Daily cap -----------------------------------------------------------------

  // Whether the trigger fired is stored (history.data.alerted): a restart at
  // the cap does not fire it again.
  function checkLimit(limit) {
    const count = history.count();
    if (count < limit) {
      history.setAlerted(false);
      return;
    }
    if (!history.data.alerted) {
      history.setAlerted(true);
      logger.warn(`Daily cap reached: ${count} message(s) in 24 h`);
      fire(TRIGGERS.DAILY_LIMIT, { limit });
    }
  }

  // --- Deliveries ----------------------------------------------------------------

  /**
   * Sends one message, built by `build` from the configuration of the moment.
   * Every failure (configuration, message, Automate) ends here: counted when
   * the message may be out, said on the widget, the trigger fired.
   * @param {string} origin `scene_action`, `gladys_message` or `test`
   * @param {(settings: object) => object} build
   * @param {{ timeoutMs: number, retry: boolean }} options
   * @returns {Promise<{ count: number, limit: number }>}
   */
  async function deliver(origin, build, { timeoutMs, retry }) {
    await loaded;
    // Captured once: a configuration saved meanwhile must not mix settings.
    const settings = config;
    const current = generation;
    const sender = client;
    try {
      if (configError) {
        throw configError;
      }
      const message = build(settings);
      checkLimit(settings.daily_limit);
      // Messages still on their way count: a burst cannot overshoot the cap.
      if (history.count() + inFlight >= settings.daily_limit) {
        throw new AutomateError(ERROR_KINDS.DAILY_LIMIT, 'Daily cap reached');
      }
      inFlight += 1;
      try {
        await sender.send(message, { timeoutMs });
      } catch (err) {
        if (!retry || err?.kind !== ERROR_KINDS.UNREACHABLE) {
          throw err;
        }
        logger.debug(`Endpoint not reached, second try: ${err.message}`);
        await sender.send(message, { timeoutMs });
      } finally {
        // Released just before the message is recorded (no await in between).
        inFlight -= 1;
      }
    } catch (err) {
      if (err?.uncertain) {
        history.recordSent({ uncertain: true });
      }
      history.recordFailure(err?.kind ?? 'unknown');
      if (err?.kind === ERROR_KINDS.SECRET_REFUSED && current === generation) {
        secretRefused = true;
        await publishStatus();
      }
      deliveryLog.fail(`Message not sent (${origin}): ${err?.message}`);
      checkLimit(settings.daily_limit);
      refreshWidget();
      if (origin !== 'test') {
        const event = failed(origin, err, settings);
        // A Gladys message is acked within 5 s: its trigger is not waited for.
        if (origin !== 'gladys_message') {
          await event;
        }
      }
      throw err;
    }
    history.recordSent();
    history.clearFailure();
    deliveryLog.ok();
    logger.debug(`Message sent (${origin})`);
    if (secretRefused && current === generation) {
      secretRefused = false;
      await publishStatus();
    }
    checkLimit(settings.daily_limit);
    refreshWidget();
    return { count: history.count(), limit: settings.daily_limit };
  }

  function failed(origin, err, settings) {
    const reason = failureReason(err?.kind);
    const last = lastFailureEvent.get(reason);
    if (last !== undefined && now().getTime() - last < FAILURE_EVENT_INTERVAL_MS) {
      return Promise.resolve();
    }
    lastFailureEvent.set(reason, now().getTime());
    return fire(TRIGGERS.FAILED, { reason, origin, error: errorText(err, settings.language) });
  }

  /** An action the user is looking at: green report, or red ActionFailure. */
  async function userAction(origin, build) {
    try {
      const { count, limit } = await deliver(origin, build, {
        timeoutMs: ACTION_TIMEOUT_MS,
        retry: true,
      });
      return each(REPORT_TEXT, (t) => t.sent(count, limit));
    } catch (err) {
      throw new ActionFailure(each(REPORT_TEXT, (t, lang) => t.failed(errorText(err, lang))));
    }
  }

  async function testConnection() {
    const report = await userAction('test', testMessage).catch((err) => {
      logger.info('Test message not sent');
      throw err;
    });
    logger.info('Test message sent');
    return report;
  }

  // --- Handlers ----------------------------------------------------------------

  gladys.onSendMessage(async (contact, message) => {
    const values = normalizeContact(contact);
    if (!values.enabled) {
      return; // the user did not ask for Automate in "My account"
    }
    try {
      await deliver(
        'gladys_message',
        (settings) => {
          if (values.account !== '' && !ACCOUNT_PATTERN.test(values.account)) {
            throw new AutomateError(ERROR_KINDS.INVALID_ACCOUNT, 'Personal account malformed');
          }
          return fromGladysMessage(message, values, settings);
        },
        { timeoutMs: MESSAGE_TIMEOUT_MS, retry: false },
      );
    } catch (err) {
      // The core logs this text: the English explanation, never the secret.
      throw new Error(`Automate: ${errorText(err, 'en')}`, { cause: err });
    }
  });

  gladys.onSceneAction(SCENE_ACTION_KEY, (fields) =>
    userAction('scene_action', (settings) => fromSceneAction(fields, settings)),
  );

  gladys.onAction(ACTION_KEY, () => testConnection());

  gladys.onWidgetGet(WIDGET_KEY, async ({ language, settings }) => {
    await loaded;
    const { lastSent, lastError } = history.data;
    return buildWidgetContent(
      {
        configured: configError === null,
        secretRefused,
        count: history.count(),
        limit: config.daily_limit,
        lastSent,
        lastError,
        now: now(),
      },
      language,
      settings,
    );
  });

  gladys.onWidgetAction(WIDGET_KEY, async (actionKey) => {
    if (actionKey !== TEST_ACTION) {
      throw new ActionFailure(each(REPORT_TEXT, (t) => t.failed(`"${actionKey}"?`)));
    }
    // A toast holds 200 characters.
    const fit = (report) =>
      each(report, (text) => (text.length > 200 ? `${text.slice(0, 199)}…` : text));
    try {
      return fit(await testConnection());
    } catch (err) {
      if (err instanceof ActionFailure) {
        throw new ActionFailure(fit(err.message));
      }
      throw err;
    }
  });

  gladys.onConfigUpdated((raw) => applyConfig(raw));

  gladys.on('connected', async () => {
    lastStatus = null; // a new connection: publish the status again
    try {
      await applyConfig(gladys.config);
    } catch (err) {
      logger.error('Cannot apply the configuration', err);
    }
  });

  return {
    history,
    get config() {
      return config;
    },
    async stop() {
      generation += 1;
      await history.flush();
    },
  };
}
