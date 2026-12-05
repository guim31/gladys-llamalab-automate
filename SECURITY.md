# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

What the integration handles:

- The Automate **secret** (configuration, kept by Gladys): it travels only in
  the JSON body of the HTTPS request to `llamalab.com`, never in a URL nor in
  the logs. Anyone holding it can send messages to the Google account it was
  generated for: revoke it by generating a new one on llamalab.com.
- `/data/automate-state.json`: the times of the messages of the last 24 hours
  (the daily cap), the time of the last message and the kind of the last
  failure. No secret, account or message text is stored.
- Network: outgoing HTTPS to `llamalab.com` only; nothing listens. The messages
  are not end-to-end encrypted (LlamaLab and Google can read them).

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
LlamaLab Automate, its cloud endpoint and Google's push service.
