import { DatabaseSync } from "node:sqlite";

import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import { expect, test } from "vitest";

import { checkGradeOverride, comparePriority } from "../lib/index";
import type { QueueEntry } from "../lib/index";
import { createSlaService, migrateSlaSchema } from "../lib/sqlite";

// The README's quick start, as written there.
test("quick start", () => {
  const db = new DatabaseSync(":memory:");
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
  expect([score.score, score.grade, score.breakdown.waitingPoints]).toEqual([
    76,
    "high",
    6,
  ]);

  // The user raises the grade; the reason is required.
  const override = checkGradeOverride({
    grade: "urgent",
    reason: " Yaşlı hasta ",
  });
  const raised = sla.scorePriority({
    facts: {},
    receivedAt: "2026-11-13T09:00:00.000Z",
    at: "2026-11-13T09:30:00.000Z",
    override,
  });
  expect([raised.grade, raised.computedGrade, raised.overrideReason]).toEqual([
    "urgent",
    "low",
    "Yaşlı hasta",
  ]);

  // The queue: grade, then score, then the earlier arrival.
  const requests: QueueEntry[] = [
    { grade: "normal", score: 40, receivedAt: "2026-11-13T08:00:00.000Z" },
    { grade: "urgent", score: 20, receivedAt: "2026-11-13T10:00:00.000Z" },
    { grade: "normal", score: 40, receivedAt: "2026-11-13T07:00:00.000Z" },
  ];
  const queue = [...requests].sort(comparePriority);
  expect(queue.map((entry) => entry.receivedAt)).toEqual([
    "2026-11-13T10:00:00.000Z",
    "2026-11-13T07:00:00.000Z",
    "2026-11-13T08:00:00.000Z",
  ]);
  db.close();
});
