# @handijitcom/domain-sla

> Formerly `@handijit/domain-sla` 0.1.1 (unpublished); see [Migrating](#migrating-from-handijitdomain-sla).

[![npm version](https://img.shields.io/npm/v/@handijitcom/domain-sla.svg)](https://www.npmjs.com/package/@handijitcom/domain-sla)
[![license](https://img.shields.io/npm/l/@handijitcom/domain-sla.svg)](./LICENSE)

The priority of a service request (the service engine's `request` module: "Talep ve çağrı"), in
plain TypeScript on `@handijitcom/data`'s contract layer: **priority rules** (when a request's
fact has a value, add points), the **priority score** (the points of the matched active rules,
each from -1000 to 1000, plus **one point per whole hour waited, at most 48**), the **grade**
(**80 and above urgent, 50–79 high, 20–49 normal, below low**; a program may give its own
thresholds), a user's **grade override with its reason** (required, at most 500 characters), the
**breakdown** that explains the score, and the **queue order** (grade, then score, then the
earlier arrival).

- **On the data contract (ORTAK §2–§7).** One `sla_` table, `sla_priority_rule`, declared with
  its class: UUIDv7 key, `version`, ISO 8601 times and soft deletes, written through data's
  record store and journal. One live rule per condition (the field and the folded value).
- **The score is never stored here.** The engine keeps it in its own derived table
  (`service_request_priority`), rebuilt from `scorePriorities` at opening and every hour.
- **Turkish-insensitive matching.** A rule's value and a fact's text are compared by data's
  `uniqueKey`: case, Turkish letters and runs of space do not matter (`"Isınma yok"` matches
  `"ISINMA YOK"`); a yes-or-no fact matches `true`, `1`, `evet` (or `false`, `0`, `hayır`).
- **Refusals in ORTAK §10's codes** with the refusal in `details.reason`.
- **Two entries by environment:** `@handijitcom/domain-sla` (pure: the score, the grade, the
  override check, the queue order, the sentences and the error) and `@handijitcom/domain-sla/sqlite`
  (the table, its migration, `SLA_MODULE` and the service).

## Table of contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Tables](#tables)
- [API reference](#api-reference)
- [Semantics](#semantics)
- [Errors](#errors)
- [Contributing](#contributing)
- [Releasing](#releasing)
- [Migrating from @handijit/domain-sla](#migrating-from-handijitdomain-sla)
- [License](#license)

## Requirements

- Node.js 24 or later (`node:sqlite`), or Electron's utility process, for the `/sqlite` entry;
  the pure entry runs anywhere.
- The program's one database file, migrated in order: `migrateDataTables`, then
  `migrateSlaSchema` (or an engine's chain with `SLA_MODULE`).

## Installation

```sh
npm install @handijitcom/domain-sla @handijitcom/data
```

## Quick start

```ts
import { DatabaseSync } from "node:sqlite";
import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import { checkGradeOverride, comparePriority } from "@handijitcom/domain-sla";
import {
  createSlaService,
  migrateSlaSchema,
} from "@handijitcom/domain-sla/sqlite";

const db = new DatabaseSync(path);
migrateDataTables(db);
migrateSlaSchema(db);
const sla = createSlaService(createDataContext(db));

// A sector package's rules, installed once (a second install adds nothing).
sla.installPriorityRules([
  {
    field: "triage.gas_smell",
    value: "evet",
    points: 90,
    description: "Gaz kokusu",
  },
  { field: "triage.heating_out", value: "evet", points: 40 },
  { field: "triage.vulnerable", value: "evet", points: 30 },
]);

const score = sla.scorePriority({
  facts: { "triage.heating_out": true, "triage.vulnerable": "Evet" },
  receivedAt: "2026-11-13T09:00:00.000Z",
  at: "2026-11-13T15:20:00.000Z",
});
// score.score 76 (40 + 30 + 6 hours), score.grade "high"

// The user raises the grade; the reason is required.
const override = checkGradeOverride({
  grade: "urgent",
  reason: " Yaşlı hasta ",
});
sla.scorePriority({
  facts: {},
  receivedAt: "2026-11-13T09:00:00.000Z",
  override,
});

// The queue: grade, then score, then the earlier arrival.
requests.sort(comparePriority);
```

## Tables

| Table               | Class     | Holds                                                                                                                                |
| ------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `sla_priority_rule` | main      | `field`, `value`, `rule_key` (`<field>:<uniqueKey(value)>`, unique among live rules), `points` (-1000…1000), `description`, `active` |
| `sla_schema`        | auxiliary | the module's schema version                                                                                                          |

`SLA_MODULE` (`/sqlite`) is the module an engine's migration chain takes: name `sla`, layer
`domain`, its tables and its one step, after no other module (it references no other table).

## API reference

**Pure entry** (`@handijitcom/domain-sla`):

| Name                                                                        | What                                                                                          |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `scorePriority({ rules, facts, receivedAt, at, thresholds?, override? })`   | score, grade, computed grade, override and breakdown; a programmer's mistake is a `TypeError` |
| `matchPriorityRules(rules, facts)`                                          | the matched active rules, in rule order                                                       |
| `waitingPoints(receivedAt, at)`                                             | whole hours waited and their points (at most 48)                                              |
| `gradeOf(score, thresholds?)`                                               | the grade of a score                                                                          |
| `checkGradeOverride(override, texts?)`                                      | the override with its reason trimmed, or an `INVALID` refusal                                 |
| `comparePriority(a, b)`                                                     | the queue order, for `Array.prototype.sort`                                                   |
| `isFactField`, `isPriorityFacts`, `isPriorityGrade`, `isGradeThresholds`    | checks                                                                                        |
| `PRIORITY_GRADES`, `DEFAULT_GRADE_THRESHOLDS`, `WAITING`, `LIMITS`          | closed lists and limits                                                                       |
| `SLA_TEXTS`, `mergeSlaTexts`, `fillText`                                    | the Turkish sentences and a program's replacements                                            |
| `SlaError`, `slaError`, `isSlaError`, `reviveSlaError`, `SLA_REFUSAL_CODES` | refusals                                                                                      |
| `SLA_METHODS`, `SLA_WRITES`                                                 | the service's methods for data's bridge; the writes a read-only installation refuses          |

**SQLite entry** (`@handijitcom/domain-sla/sqlite`): `createSlaService(data, { thresholds?, texts? })`
with `savePriorityRule`, `removePriorityRule`, `listPriorityRules`, `installPriorityRules`,
`scorePriority` (the engine's `request.priority.explain`) and `scorePriorities` (the queue's
refresh, at most 1,000 requests at once, the rules read once); `migrateSlaSchema`,
`slaSchemaVersion`, `SLA_MODULE`, `SLA_SCHEMA_SQL`, `SLA_SCHEMA_STEPS`, `SLA_SCHEMA_VERSION`,
`SLA_TABLES`.

## Semantics

- **Facts.** The engine flattens a request and its triage answers into facts by field name
  (`channel`, `work_type`, `triage.heating_out`). A fact is a text, a finite number, a yes or no,
  a list of those, or none; the service refuses anything else (`INVALID` on `facts`).
- **Match.** An active rule matches when the facts give its field with its value; a list matches
  when any item does; a number matches its digits.
- **Waiting.** One point per whole hour from `receivedAt` to `at` (default now), at most 48;
  nothing for a request dated ahead.
- **Grade.** At or above a threshold is that grade; thresholds must fall (urgent > high > normal).
  An override replaces the grade shown; the score and the computed grade stay.
- **Queue.** The more urgent grade first, then the higher score, then the earlier arrival.

## Errors

`SlaError` is data's `ServiceError` (it crosses the bridge whole). Codes: `INVALID` (`invalid`),
`NOT_FOUND` (`notFound`: the rule is gone) and `CONFLICT` (`duplicate`: another live rule holds
the condition, `details.ruleId`); the name in parentheses is `details.reason`. A stale `version`
is data's `VERSION_CONFLICT`.

## Contributing

`npm run verify` runs lint, the architecture check, the type check, the tests at 100 % coverage,
the build, the build check, the size budgets, publint, attw and the smoke test of the packed
tarball.

## Releasing

A push to `master` with a version not yet on npm publishes it with provenance (`publish.yml`).

## Migrating from @handijit/domain-sla

- Only the priority score stays. Assignment rules (`saveAssignmentRule`, `resolveAssignee`,
  `sla_assignment_rule`), SLA clocks (`startClock` … `tick`, `sla_clock`, `sla_clock_event`), the
  working calendar, the 80 % warning, the breach mark, clock statuses and the compliance report
  are gone (service engine Ek A: "SLA saati ve %80 uyarısı"; FAZ5 R1).
- `@handijitcom/decimal`, `tr` and `tr-codes` are no longer peers; `/testing` is gone (its
  invariants were the clocks').
- Refusals carry `details.reason` (`SLA_REFUSAL_CODES`, `slaError`); `isRecordRef`,
  `isRecordType` and the events (`SlaEvent`, `onEvent`) are gone with the clocks.
- One schema step (`SLA_SCHEMA_SQL`) replaces versions 1 and 2.

## License

[MIT](./LICENSE)
