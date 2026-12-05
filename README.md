# LlamaLab Automate for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com)
that runs [LlamaLab Automate](https://llamalab.com/automate/) flows on your
Android phone: a scene (or a message of Gladys) sends a text or JSON payload
through the official cloud message service of LlamaLab, and a flow starting
with a **Cloud message receive** block reacts to it.

> **Developed without the hardware: feedback welcome.** The integration was
> tested against the real endpoint of LlamaLab (missing fields, refused secret),
> but without the secret of a real account, an Android phone running Automate
> nor a real Gladys: a successful delivery was only tested against a simulated
> endpoint built from LlamaLab's documentation. Please report what works and
> what does not in the
> [issues](https://github.com/guim31/gladys-llamalab-automate/issues) or on the
> [Gladys forum](https://community.gladysassistant.com).

## Features

- **Scene action** _Send an Automate message_: text or JSON (2 KB at most), to
  one device of the configured list (short names such as `Kitchen`) or to every
  device of the account, normal or high priority.
- **A Gladys notification channel** (send-only communication integration): the
  messages Gladys sends to a user reach Automate when that user turns it on in
  "My account" (own Google account, device and priority optional).
- **Daily cap** over a sliding 24 hours, to protect the phone from a looping
  scene.
- **Scene triggers**: _Automate message not sent_ (filtered by reason and
  origin, at most once per reason every 15 minutes), _Automate daily cap
  reached_.
- **Dashboard widget** _LlamaLab Automate_: state, messages over 24 h against
  the cap, last message, last failure, _Send a test_ button (the failure row
  and the button can be hidden).
- **Configuration test**: sends a test message to every device of the account.
- Four languages (English, French, German, Spanish).

## Requirements

- Gladys Assistant **5.1.0** or later, with Internet access.
- Automate on each Android device, with Google Play services, and a flow
  running a _Cloud message receive_ block.
- A secret generated on
  [llamalab.com/automate/cloud](https://llamalab.com/automate/cloud/) with a
  Google account.

## Installation

In Gladys: **Integrations → Install from GitHub**, then enter
`https://github.com/guim31/gladys-llamalab-automate`. Paste the secret, the
Google account of the phones and, if you like, the device list, then click
**Send a test message**. The full documentation, with the receiving flow to
build, is in [docs/en.md](docs/en.md) (also in [French](docs/fr.md),
[German](docs/de.md) and [Spanish](docs/es.md)).

## How it works

- One `POST https://llamalab.com/automate/cloud/message` per message, JSON body
  `{ secret, to, device?, priority, payload }`. The secret travels in the body
  only, never in a URL nor in a log.
- The endpoint cannot check a secret without sending a message: nothing is sent
  when the integration starts. The connection status turns red when Automate
  refuses the secret (HTTP 401), green again once it takes a message or the
  configuration changes.
- A message whose fate is unknown (no answer after the request left, HTTP 5xx)
  is **never sent again**: a duplicate would run the flow twice. Only a request
  that surely never left (DNS failure, refused connection) gets a second try,
  for scene actions and tests.
- Gladys waits 5 seconds for a message to be acknowledged: the request gives up
  after 4 seconds. Scene actions and tests get 10 seconds.
- `/data/automate-state.json` keeps the times of the messages of the last 24
  hours, the time of the last one and the kind of the last failure.

## Checked for real, and what was not

Checked against the real endpoint (`llamalab.com`), with an invented secret and
reserved addresses: a missing secret (400 `secret`), a missing recipient (400
`to`), a priority it does not know (400), a wrong secret (401 `secret`); those
pages are the fixtures of [test/fixtures/automate/](test/fixtures/automate/).
The Docker image was built and run in the locked-down sandbox of Gladys
(read-only root, all capabilities dropped, 256 MB), where the client met the
real endpoint, and the whole integration ran against the fake Gladys of the
SDK.

Not checked: a successful delivery and what Automate shows (it needs a secret
of a real Google account and a phone), the exact device name Automate expects,
the limits LlamaLab applies without publishing them, and the "My account"
block and the scene editor in a real Gladys.

## Limitations

- Send only: a flow cannot answer Gladys through this integration.
- 2 KB per message; no image. Messages are not end-to-end encrypted (LlamaLab
  and Google can read them).
- LlamaLab publishes no rate limit; Google may throttle high priority messages,
  and Automate may deliver a message twice.

## Development

```bash
npm ci
npm run format:check
npm run lint
npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the fake Gladys of the SDK and an in-memory endpoint that
answers with the real error pages; they never touch the network. See
[CLAUDE.md](CLAUDE.md) for the project rules.

## Credits

- [LlamaLab](https://llamalab.com): Automate, its cloud message endpoint and
  its documentation. The cover shows the Automate icon (Google Play) and
  wordmark (llamalab.com).
- [Prowl for Gladys](https://github.com/guim31/gladys-prowl) and
  [Pushcut for Gladys](https://github.com/guim31/gladys-pushcut): the structure
  of this integration ("My account", triggers, widget, `/data` store).
- Home Assistant has no Automate integration; no third-party code was copied.

## Disclaimer

This project is not affiliated with, endorsed or sponsored by LlamaLab.
Automate is a trademark of LlamaLab.
