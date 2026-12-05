// -----------------------------------------------------------------------------
// The one function that talks to the network: an HTTPS POST with a JSON body,
// on node:https, a deadline on the whole exchange. Redirects are not
// followed: the client reports them.
//
// A network error says whether the request may have reached the server
// (`error.sent`): before the body was handed to the socket (DNS, refused
// connection, TLS), the message surely did not leave; after it, it may have
// been delivered, and it is never sent again.
//
// The client takes this function as a parameter: the tests replace it with an
// in-memory Automate endpoint (test/helpers/fakeAutomate.js).
// (Adapted from guim31/gladys-prowl.)
// -----------------------------------------------------------------------------

import https from 'node:https';

// The endpoint answers a short HTML page: anything bigger is not it.
const MAX_BODY_BYTES = 256 * 1024;

/**
 * @param {string} url absolute https URL
 * @param {object} options
 * @param {unknown} options.json body, sent as JSON
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{ status: number, headers: Record<string, string>, body: string }>}
 */
export function httpPost(url, { json, timeoutMs = 10_000 }) {
  const payload = Buffer.from(JSON.stringify(json));
  return new Promise((resolve, reject) => {
    let sent = false;
    const fail = (error) => {
      error.sent = sent;
      reject(error);
    };
    const request = https.request(
      new URL(url),
      {
        method: 'POST',
        headers: {
          accept: 'text/html, application/json',
          'content-type': 'application/json',
          'content-length': payload.length,
        },
        timeout: timeoutMs,
      },
      (response) => {
        const chunks = [];
        let size = 0;
        response.on('data', (chunk) => {
          size += chunk.length;
          if (size > MAX_BODY_BYTES) {
            request.destroy(new Error('Response too large'));
            return;
          }
          chunks.push(chunk);
        });
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          }),
        );
        response.on('error', fail);
      },
    );
    const timeOut = () => {
      const error = new Error(`Timed out after ${timeoutMs} ms`);
      error.code = 'ETIMEDOUT';
      request.destroy(error);
    };
    // `timeout` only bounds the idle time between two packets: this one bounds it all.
    const deadline = setTimeout(timeOut, timeoutMs);
    deadline.unref?.();
    request.on('finish', () => {
      sent = true;
    });
    request.on('close', () => clearTimeout(deadline));
    request.on('timeout', timeOut);
    request.on('error', fail);
    request.end(payload);
  });
}
