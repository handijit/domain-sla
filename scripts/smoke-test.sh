#!/bin/sh
# The gate measures the source; this measures the tarball a consumer installs. It packs the built
# package, installs the tarball into an empty project with its peers from npm, loads every entry
# by its published name as an ES module and as CommonJS, and runs real work through each: a
# migrated file where a sector's rules are installed, a request scored and graded, a duplicate
# condition refused with its reason and a grade override without a reason refused.
# Run it after `npm run build`. Network access is needed for the peers.
set -e

ROOT="$(pwd)"
TARBALL="$ROOT/$(npm pack --silent | tail -n 1)"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"; rm -f "$TARBALL"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --ignore-scripts --no-audit --no-fund --loglevel=error \
  "$TARBALL" "@handijitcom/data@^2.1.0" "@handijitcom/decimal@^1.0.0" \
  "@handijitcom/tr@^1.1.0"

cat > esm.mjs <<'JS'
import { DatabaseSync } from "node:sqlite";

import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import { checkGradeOverride, comparePriority, isSlaError } from "@handijitcom/domain-sla";
import { createSlaService, migrateSlaSchema, SLA_MODULE } from "@handijitcom/domain-sla/sqlite";

const db = new DatabaseSync(":memory:");
migrateDataTables(db);
migrateSlaSchema(db);
const sla = createSlaService(createDataContext(db));
sla.installPriorityRules([
  { field: "triage.gas_smell", value: "evet", points: 90 },
  { field: "channel", value: "phone", points: 5 },
]);
const score = sla.scorePriority({
  facts: { "triage.gas_smell": true, channel: "PHONE" },
  receivedAt: "2026-11-13T09:00:00.000Z",
  at: "2026-11-14T15:30:00.000Z",
});
let reason;
try {
  sla.savePriorityRule({ field: "channel", value: " Phone ", points: 1 });
} catch (error) {
  if (isSlaError(error)) reason = error.details.reason;
}
let refused = false;
try {
  checkGradeOverride({ grade: "high", reason: " " });
} catch (error) {
  refused = isSlaError(error) && error.code === "INVALID";
}
const queue = [
  { grade: "normal", score: 30, receivedAt: "2026-11-13T08:00:00.000Z" },
  { grade: "urgent", score: 95, receivedAt: "2026-11-13T09:00:00.000Z" },
].sort(comparePriority);
if (
  score.score !== 125 ||
  score.grade !== "urgent" ||
  score.breakdown.waitingPoints !== 30 ||
  reason !== "duplicate" ||
  !refused ||
  queue[0].grade !== "urgent" ||
  SLA_MODULE.name !== "sla"
)
  throw new Error("ESM: the entries do not work together");
console.log("@handijitcom/domain-sla and its /sqlite entry: ESM OK");
JS

cat > cjs.cjs <<'JS'
const { DatabaseSync } = require("node:sqlite");

const { migrateDataTables } = require("@handijitcom/data/sqlite");
const { SlaError, gradeOf } = require("@handijitcom/domain-sla");
const { migrateSlaSchema, SLA_SCHEMA_VERSION } = require("@handijitcom/domain-sla/sqlite");

if (new SlaError("x", "CONFLICT").name !== "SlaError" || gradeOf(79) !== "high")
  throw new Error("CJS: the pure entry is broken");
const db = new DatabaseSync(":memory:");
migrateDataTables(db);
if (migrateSlaSchema(db).to !== SLA_SCHEMA_VERSION)
  throw new Error("CJS: the sqlite entry is broken");
console.log("@handijitcom/domain-sla and its /sqlite entry: CJS OK");
JS

node esm.mjs
node cjs.cjs
