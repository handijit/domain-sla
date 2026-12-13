# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-14

First release under the `@handijitcom` scope: previously `@handijit/domain-sla` 0.1.1,
unpublished and used by no program, rebuilt against the service engine's `request` module (wave
2), which uses only the priority score. The archive build and this one were run side by side on
21,747 random calls of the pure functions and 60 random SQLite scenarios (2,460 operations):
no difference.

### Changed

- **Renamed** to `@handijitcom/domain-sla` on `@handijitcom/data` 2.1.
- Refusals carry `details.reason` (`invalid`, `notFound`, `duplicate`; `SLA_REFUSAL_CODES`,
  `slaError`).
- One schema step (`SLA_SCHEMA_SQL`) and `SLA_MODULE` for an engine's migration chain.
- Scoring a batch folds each rule's value once, not once per request.

### Fixed

- A fact holding an object (a malformed triage answer) threw a `TypeError` in the service; it is
  an `INVALID` refusal on `facts` now, and the pure match passes such a fact over.
- Rules to install and requests to score that are not lists, and a request without a key, are
  `INVALID` refusals instead of a `TypeError`.
- `fillText` no longer fills `{constructor}` and other inherited names.

### Removed

- Assignment rules (`sla_assignment_rule`, `saveAssignmentRule`, `removeAssignmentRule`,
  `listAssignmentRules`, `resolveAssignee`, `matchAssignmentRule`): no wave 2 operation uses them
  (FAZ5 R1).
- SLA clocks (`sla_clock`, `sla_clock_event`, `startClock`, `pauseClock`, `resumeClock`,
  `completeClock`, `cancelClock`, `reopenClock`, `getClock`, `clockStatus`, `clockStatuses`,
  `tick`), the working calendar (`createWorkingCalendar`, `createWorkTime`), the 80 % warning,
  the breach mark, the compliance report and the clocks' events (service engine Ek A).
- The `/testing` entry (`slaInvariants`, the clocks' invariants), `isRecordRef`, `isRecordType`.
- Peers `@handijit/decimal`, `@handijit/tr`, `@handijit/tr-codes`.
