// -----------------------------------------------------------------------------
// Dashboard widget "Automate" (manifest `widgets`, key `automate`): is the
// integration ready, how many messages left over the last 24 hours against
// the daily cap, when the last one went out, the last failure, and a button
// sending a test message. The failure row and the button can each be hidden
// (widget settings).
//
// Budget of the core: 8 components, 2 texts. Here: 1 status (up to 4 rows),
// 1 button.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { ERROR_KINDS, failureReason } from './automate/client.js';
import { pick } from './texts.js';

export const WIDGET_KEY = 'automate';
export const TEST_ACTION = 'test';

// Short texts of the widget: labels and values of status rows (≤ 40), button (≤ 24).
export const TEXT = {
  state: { en: 'Automate', fr: 'Automate', de: 'Automate', es: 'Automate' },
  ready: { en: 'Ready', fr: 'Prêt', de: 'Bereit', es: 'Listo' },
  notConfigured: {
    en: 'Not configured',
    fr: 'Non configuré',
    de: 'Nicht konfiguriert',
    es: 'Sin configurar',
  },
  secretRefused: {
    en: 'Secret refused',
    fr: 'Secret refusé',
    de: 'Geheimnis abgelehnt',
    es: 'Secreto rechazado',
  },
  sent: {
    en: 'Sent in 24 h',
    fr: 'Envoyés en 24 h',
    de: 'In 24 h gesendet',
    es: 'Enviados en 24 h',
  },
  lastSent: { en: 'Last sent', fr: 'Dernier envoi', de: 'Zuletzt gesendet', es: 'Último envío' },
  never: { en: 'Never', fr: 'Jamais', de: 'Nie', es: 'Nunca' },
  lastError: { en: 'Last failure', fr: 'Dernier échec', de: 'Letzter Fehler', es: 'Último fallo' },
  test: {
    en: 'Send a test',
    fr: 'Envoyer un test',
    de: 'Test senden',
    es: 'Enviar una prueba',
  },
};

// The failure reasons (src/automate/client.js), short enough for a status row.
export const REASON_TEXT = {
  configuration: {
    en: 'Configuration incomplete',
    fr: 'Configuration incomplète',
    de: 'Konfiguration unvollständig',
    es: 'Configuración incompleta',
  },
  secret: {
    en: 'Secret refused',
    fr: 'Secret refusé',
    de: 'Geheimnis abgelehnt',
    es: 'Secreto rechazado',
  },
  message: {
    en: 'Message refused',
    fr: 'Message refusé',
    de: 'Nachricht abgelehnt',
    es: 'Mensaje rechazado',
  },
  daily_limit: {
    en: 'Daily cap reached',
    fr: 'Plafond quotidien atteint',
    de: 'Tageslimit erreicht',
    es: 'Límite diario alcanzado',
  },
  throttled: {
    en: 'Too many messages',
    fr: 'Trop de messages',
    de: 'Zu viele Nachrichten',
    es: 'Demasiados mensajes',
  },
  unreachable: {
    en: 'llamalab.com unreachable',
    fr: 'llamalab.com injoignable',
    de: 'llamalab.com nicht erreichbar',
    es: 'llamalab.com inaccesible',
  },
  uncertain: {
    en: 'No clear answer',
    fr: 'Pas de réponse claire',
    de: 'Keine klare Antwort',
    es: 'Sin respuesta clara',
  },
};

/**
 * A time of the last days, in the time zone of the process (Gladys injects
 * TZ): the hour today, the date and hour before.
 * @param {string} iso
 * @param {string} language
 * @param {Date} now
 */
export function formatWhen(iso, language, now) {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === now.toDateString()) {
    return time;
  }
  const day = date.toLocaleDateString(language, { day: 'numeric', month: 'short' });
  return `${day} ${time}`.slice(0, 40);
}

function stateRow(configured, secretRefused, language) {
  const row = (key, color, icon) => ({
    label: pick(TEXT.state, language),
    value: pick(TEXT[key], language),
    color,
    ...(icon ? { icon } : {}),
  });
  if (!configured) {
    return row('notConfigured', WIDGET_COLORS.WARNING);
  }
  if (secretRefused) {
    return row('secretRefused', WIDGET_COLORS.DANGER, 'alert-triangle');
  }
  return row('ready', WIDGET_COLORS.SUCCESS, 'check-circle');
}

/**
 * The content of the widget.
 * @param {object} state
 * @param {boolean} state.configured
 * @param {boolean} [state.secretRefused] Automate refused the secret of this configuration
 * @param {number} state.count messages counted over the last 24 hours
 * @param {number} state.limit the daily cap
 * @param {string|null} state.lastSent ISO time of the last message accepted
 * @param {{ kind: string, at: string }|null} state.lastError the last failure, if after the last message
 * @param {Date} state.now
 * @param {string} language
 * @param {{ show_last_failure?: boolean, show_test_button?: boolean }} [settings] widget settings
 */
export function buildWidgetContent(
  { configured, secretRefused = false, count, limit, lastSent, lastError, now },
  language,
  settings = {},
) {
  const showFailure = settings?.show_last_failure !== false;
  const showTest = settings?.show_test_button !== false;
  let sentColor = WIDGET_COLORS.NEUTRAL;
  if (count >= limit) {
    sentColor = WIDGET_COLORS.DANGER;
  } else if (count >= limit * 0.8) {
    sentColor = WIDGET_COLORS.WARNING;
  }
  const items = [
    stateRow(configured, secretRefused, language),
    { label: pick(TEXT.sent, language), value: `${count} / ${limit}`, color: sentColor },
    {
      label: pick(TEXT.lastSent, language),
      value: lastSent ? formatWhen(lastSent, language, now) : pick(TEXT.never, language),
      color: WIDGET_COLORS.NEUTRAL,
    },
  ];
  // A refused secret is already the state row: not said twice.
  if (showFailure && lastError && lastError.kind !== ERROR_KINDS.SECRET_REFUSED) {
    items.push({
      label: pick(TEXT.lastError, language),
      value: pick(REASON_TEXT[failureReason(lastError.kind)], language),
      color: WIDGET_COLORS.WARNING,
    });
  }
  const components = [{ type: 'status', items }];
  if (showTest) {
    components.push({
      type: 'button',
      label: pick(TEXT.test, language),
      icon: 'send',
      style: 'secondary',
      action: { key: TEST_ACTION, confirm: true },
    });
  }
  return { ttl_seconds: 300, components };
}
