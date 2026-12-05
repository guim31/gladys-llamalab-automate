// -----------------------------------------------------------------------------
// Texts the integration sends to Gladys outside the widget (src/widgets.js):
// connection status, action reports, errors, the test message, the line
// replacing a dropped image. Four languages, the four of the Gladys
// interface; German says "du", Spanish "usted". test/i18n.test.js checks
// every table.
// -----------------------------------------------------------------------------

import { ERROR_KINDS } from './automate/client.js';

export const LANGUAGE_FALLBACK = 'en';

export const pick = (text, language) => text[language] ?? text[LANGUAGE_FALLBACK];

/** Applies `render` to each language of a table of functions or texts. */
export const each = (table, render) =>
  Object.fromEntries(Object.entries(table).map(([lang, value]) => [lang, render(value, lang)]));

// Appended to a Gladys message whose camera image could not follow.
export const IMAGE_DROPPED = {
  en: 'Image not sent: an Automate message holds 2 KB.',
  fr: 'Image non transmise : un message Automate contient 2 Ko au plus.',
  de: 'Bild nicht gesendet: Eine Automate-Nachricht fasst höchstens 2 KB.',
  es: 'Imagen no enviada: un mensaje de Automate admite 2 KB como máximo.',
};

// The payload of the test message.
export const TEST_PAYLOAD = {
  en: 'Test message from Gladys',
  fr: 'Message de test de Gladys',
  de: 'Testnachricht von Gladys',
  es: 'Mensaje de prueba de Gladys',
};

// One short explanation per error kind (src/automate/client.js). `%s` is the
// detail: the device typed, or the field the endpoint named.
export const ERROR_TEXT = {
  [ERROR_KINDS.NOT_CONFIGURED]: {
    en: 'secret or Google account missing: fill them in the configuration',
    fr: 'secret ou compte Google manquant : remplissez-les dans la configuration',
    de: 'Geheimnis oder Google-Konto fehlt: Trage sie in der Konfiguration ein',
    es: 'falta el secreto o la cuenta de Google: rellénelos en la configuración',
  },
  [ERROR_KINDS.INVALID_ACCOUNT]: {
    en: 'the Google account is not an e-mail address',
    fr: "le compte Google n'est pas une adresse e-mail",
    de: 'das Google-Konto ist keine E-Mail-Adresse',
    es: 'la cuenta de Google no es una dirección de correo',
  },
  [ERROR_KINDS.INVALID_DEVICES]: {
    en: 'the device list has an unreadable or repeated line: %s',
    fr: 'la liste des appareils a une ligne illisible ou en double : %s',
    de: 'die Geräteliste hat eine unlesbare oder doppelte Zeile: %s',
    es: 'la lista de dispositivos tiene una línea ilegible o repetida: %s',
  },
  [ERROR_KINDS.UNKNOWN_DEVICE]: {
    en: '"%s" is not in the device list of the configuration',
    fr: "« %s » n'est pas dans la liste des appareils de la configuration",
    de: '„%s“ ist nicht in der Geräteliste der Konfiguration',
    es: '«%s» no está en la lista de dispositivos de la configuración',
  },
  [ERROR_KINDS.EMPTY_MESSAGE]: {
    en: 'the message is empty',
    fr: 'le message est vide',
    de: 'die Nachricht ist leer',
    es: 'el mensaje está vacío',
  },
  [ERROR_KINDS.INVALID_JSON]: {
    en: 'the message is not valid JSON',
    fr: "le message n'est pas du JSON valide",
    de: 'die Nachricht ist kein gültiges JSON',
    es: 'el mensaje no es un JSON válido',
  },
  [ERROR_KINDS.PAYLOAD_TOO_LARGE]: {
    en: 'the message is over 2 KB, the limit of Automate',
    fr: "le message dépasse 2 Ko, la limite d'Automate",
    de: 'die Nachricht ist größer als 2 KB, die Grenze von Automate',
    es: 'el mensaje supera 2 KB, el límite de Automate',
  },
  [ERROR_KINDS.DAILY_LIMIT]: {
    en: 'daily cap of the configuration reached: nothing sent',
    fr: 'plafond quotidien de la configuration atteint : rien envoyé',
    de: 'Tageslimit der Konfiguration erreicht: nichts gesendet',
    es: 'límite diario de la configuración alcanzado: no se envió nada',
  },
  [ERROR_KINDS.SECRET_REFUSED]: {
    en: 'secret refused by Automate: generate a new one on llamalab.com',
    fr: 'secret refusé par Automate : générez-en un nouveau sur llamalab.com',
    de: 'Geheimnis von Automate abgelehnt: Erzeuge ein neues auf llamalab.com',
    es: 'secreto rechazado por Automate: genere uno nuevo en llamalab.com',
  },
  [ERROR_KINDS.REFUSED]: {
    en: 'message refused by Automate (%s)',
    fr: 'message refusé par Automate (%s)',
    de: 'Nachricht von Automate abgelehnt (%s)',
    es: 'mensaje rechazado por Automate (%s)',
  },
  [ERROR_KINDS.THROTTLED]: {
    en: 'Automate refuses more messages for now: try again later',
    fr: "Automate refuse d'autres messages pour l'instant : réessayez plus tard",
    de: 'Automate nimmt gerade keine weiteren Nachrichten an: Versuche es später erneut',
    es: 'Automate no acepta más mensajes por ahora: inténtelo más tarde',
  },
  [ERROR_KINDS.UNREACHABLE]: {
    en: 'llamalab.com unreachable: nothing sent',
    fr: 'llamalab.com injoignable : rien envoyé',
    de: 'llamalab.com nicht erreichbar: nichts gesendet',
    es: 'llamalab.com inaccesible: no se envió nada',
  },
  [ERROR_KINDS.UNCERTAIN]: {
    en: 'no clear answer from Automate: the message may have gone, not sent again',
    fr: "pas de réponse claire d'Automate : le message est peut-être parti, il n'est pas renvoyé",
    de: 'keine klare Antwort von Automate: Die Nachricht ist vielleicht raus, sie wird nicht erneut gesendet',
    es: 'sin respuesta clara de Automate: puede que el mensaje haya salido, no se reenvía',
  },
};

// Reports of the test action, the widget button and the scene action.
export const REPORT_TEXT = {
  en: {
    sent: (count, limit) => `Message sent to Automate (${count} of ${limit} in 24 h).`,
    failed: (error) => `Not sent: ${error}.`,
  },
  fr: {
    sent: (count, limit) => `Message envoyé à Automate (${count} sur ${limit} en 24 h).`,
    failed: (error) => `Non envoyé : ${error}.`,
  },
  de: {
    sent: (count, limit) => `Nachricht an Automate gesendet (${count} von ${limit} in 24 h).`,
    failed: (error) => `Nicht gesendet: ${error}.`,
  },
  es: {
    sent: (count, limit) => `Mensaje enviado a Automate (${count} de ${limit} en 24 h).`,
    failed: (error) => `No enviado: ${error}.`,
  },
};

/** The explanation of an error, in one language (an unknown error: its own message). */
export function errorText(error, language) {
  const table = ERROR_TEXT[error?.kind];
  if (!table) {
    return String(error?.message ?? error);
  }
  const detail = error.detail || '?';
  return pick(table, language).replace('%s', () => detail);
}

/** The explanation in the four languages: the connection status, an action failure. */
export const errorTexts = (error) =>
  Object.fromEntries(Object.keys(REPORT_TEXT).map((lang) => [lang, errorText(error, lang)]));
