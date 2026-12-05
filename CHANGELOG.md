# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-05

### Added

- Send messages to the "Cloud message receive" block of LlamaLab Automate flows
  on Android, through the official cloud message endpoint of LlamaLab.
- Scene action "Send an Automate message": text or JSON payload (2 KB), to one
  device of the configured list or every device of the account, normal or high
  priority.
- Gladys messages forwarded to Automate for each user who turns it on in "My
  account" (own Google account, device and priority optional).
- A daily cap over a sliding 24 hours, and the triggers "Automate daily cap
  reached" and "Automate message not sent" (filtered by reason and origin).
- Dashboard widget: state, messages sent over 24 h against the cap, last
  message, last failure, test button.
- A message whose fate is unknown (no answer, server error) is never sent
  twice.
- Documentation in English, French, German and Spanish, with the receiving
  flow to build in Automate.

[Unreleased]: https://github.com/guim31/gladys-llamalab-automate/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-llamalab-automate/releases/tag/v1.0.0
