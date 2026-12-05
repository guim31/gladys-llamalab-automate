# LlamaLab Automate

Run [Automate](https://llamalab.com/automate/) flows on your Android phone from
Gladys: a scene sends a message (text or JSON) through the official cloud
message service of LlamaLab, and a flow starting with a **Cloud message
receive** block reacts to it (show a notification, turn on the flashlight, open
an app, say something…). Gladys can also send you its own messages this way.

> **Developed without the hardware: feedback welcome.** This integration was
> tested against the real endpoint of LlamaLab (missing fields, refused
> secret) but without a secret of a real account, an Android phone running
> Automate nor a real Gladys installation: the successful sending was tested
> against a simulated endpoint built from LlamaLab's documentation. If
> something does not work as described, please say so on the
> [Gladys forum](https://community.gladysassistant.com) or in the
> [issues](https://github.com/guim31/gladys-llamalab-automate/issues).

## What you need

- Gladys Assistant 5.1.0 or later, with Internet access.
- The **Automate** app (LlamaLab) on each Android phone or tablet that receives
  the messages, from Google Play, with working Google Play services.
- The **Google account** Automate uses on these phones.
- A **secret**: on [llamalab.com/automate/cloud](https://llamalab.com/automate/cloud/),
  click the button next to **Secret**, sign in with a Google account and copy
  the secret shown. Generating a new one revokes the old one; you can also
  revoke it in the security settings of your Google account.

## Set up

Install the integration from **Integrations → Install from GitHub** with the
address `https://github.com/guim31/gladys-llamalab-automate`, then fill in its
configuration:

| Field                        | What to enter                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| Secret                       | The secret generated on llamalab.com. Never written in the logs.                                |
| Google account of the phones | The account Automate uses on the phones, e.g. `address@gmail.com`.                              |
| Devices (optional)           | Short names for your devices: `Kitchen = Google Pixel 8; Tablet = samsung SM-X200`.             |
| Default priority             | Normal, or High: High wakes the phone, use it sparingly (battery, and Google may throttle it).  |
| Daily cap                    | The most messages sent over 24 hours (100 by default): protects the phone from a looping scene. |
| Language                     | Language of the test message, of the errors given to the triggers and of the note on images.    |

The device is what Automate calls the "brand" of the device: the manufacturer
then the model, case-sensitive (for example `Google Pixel 8`). When unsure,
send a message from that phone with a **Cloud message send** block: the
**From device** output of the receiving block shows it. Without a device, a
message goes to every device of the account.

### The receiving flow

In Automate, create a flow, start it, and leave it running:

```
Flow beginning
     │
     ▼
Cloud message receive          To Google account: your account
     │                         Payload → variable: payload
     ▼
Notification show              Title: "Gladys"   Message: payload
     │
     └──────────► back to "Cloud message receive"
```

1. Add a **Cloud message receive** block, choose the Google account, and in
   **Payload** type a variable name, `payload`.
2. Connect it to what the message should do: **Notification show** with
   `payload` as the message, or an **Expression true?** block testing
   `payload = "open_garage"` to choose between several actions. A JSON message
   arrives as a dictionary: `payload["action"]`.
3. Connect the end back to **Cloud message receive**, so the flow waits for the
   next message.

Then press **Send a test message** in the configuration of the integration: the
flow receives `Test message from Gladys` (in the language of the integration).

## What Gladys sends

- **Your Gladys messages** (the messages of your scenes, the answers of Gladys,
  its system messages): only if you turn on **Send my Gladys messages to
  Automate** in your Gladys profile, under the Automate block of "My account".
  You can give another Google account, a device of the list and a priority.
  The message arrives as text; a longer one than 2 KB is cut with "…", and a
  camera image is replaced by a short note (2 KB cannot hold it).
- **The messages of the scene action**, as text or JSON.
- **The test message** of the configuration and of the dashboard.

## Dashboard

The **LlamaLab Automate** widget shows whether the integration is ready (or
which setting is missing, or whether Automate refused the secret), the messages
sent over the last 24 hours against the daily cap, the time of the last one,
the last failure, and a **Send a test** button. The failure row and the button
can each be hidden in the settings of the widget.

## Scenes

### Triggers

- **Automate message not sent**: a message of a scene or of Gladys could not be
  sent. Filters: the reason (configuration incomplete, secret refused, message
  refused, daily cap reached, too many messages for Automate, llamalab.com
  unreachable, no clear answer) and who sent it. Variables: `reason`,
  `origin`, `error`. At most once per reason every 15 minutes, so a scene
  answering it cannot loop.
- **Automate daily cap reached**: the messages of the last 24 hours reached the
  cap of the configuration. Once, until the count drops below. A message refused at the cap also fires **Automate message not sent** (reason: daily cap reached). Variable:
  `limit`.

### Actions

**Send an Automate message**: the message (2 KB at most, variables of the scene
allowed), its format (text by default, or JSON), the device (a name of the
list, or empty for every device) and the priority (empty: the one of the
configuration). A failure stops with a red message saying why.

### Scene ideas

- At sunset, send `lights_on` to the tablet of the living room: its flow turns
  the screen on and opens the dashboard.
- When the alarm goes off, send `{"action":"alarm","room":"garage"}` as JSON
  with the High priority: the flow plays a sound and shows the room.
- With **Automate message not sent**, send yourself a Gladys message by another
  channel (Telegram, e-mail).

## Troubleshooting

- **"Secret refused by Automate"**: the secret was revoked (a new one was
  generated, or the access was removed from the Google account). Generate one
  on llamalab.com and paste it in the configuration.
- **Sent, but nothing happens on the phone**: the flow must be running, its
  **Cloud message receive** block on the right Google account; the device of
  the message must be written exactly as Automate shows it (case included).
  Try without a device. Battery savers may delay a message of Normal priority.
- **"No clear answer from Automate"**: the request left but no answer came back.
  The message may have arrived: it is not sent again, so that a flow never runs
  twice by mistake.
- **"Daily cap of the configuration reached"**: raise the cap, or look for the
  scene sending too often.

## Limits

- Messages go through the servers of LlamaLab and Google: Internet is needed
  on both sides, and they are **not end-to-end encrypted** (LlamaLab's own
  warning). Do not send secrets in them.
- 2 KB at most per message. LlamaLab publishes no other limit; Google may
  throttle High priority messages. Automate may deliver a message twice.
- Sending only: a flow cannot answer Gladys through this integration.
- Not affiliated with LlamaLab. Automate is a trademark of LlamaLab.
