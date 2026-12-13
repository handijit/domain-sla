import { describe, expect, test } from "vitest";

import * as pure from "../lib/index";
import * as sqlite from "../lib/sqlite";

const names = (module: object): string[] => Object.keys(module).sort();

// The sentinel of the public contract: a name that appears or disappears here is a release
// decision (minor or major), never an accident.
describe("the public API", () => {
  test("sentinel: the pure entry exports exactly its documented names", () => {
    expect(names(pure)).toEqual(
      [
        "DEFAULT_GRADE_THRESHOLDS",
        "LIMITS",
        "PRIORITY_GRADES",
        "WAITING",
        "isSlaError",
        "reviveSlaError",
        "SLA_REFUSAL_CODES",
        "SlaError",
        "slaError",
        "SLA_METHODS",
        "SLA_WRITES",
        "checkGradeOverride",
        "comparePriority",
        "gradeOf",
        "isFactField",
        "isGradeThresholds",
        "isPriorityFacts",
        "isPriorityGrade",
        "matchPriorityRules",
        "scorePriority",
        "waitingPoints",
        "fillText",
        "mergeSlaTexts",
        "SLA_TEXTS",
      ].sort()
    );
  });

  test("sentinel: the sqlite entry exports exactly its documented names", () => {
    expect(names(sqlite)).toEqual(
      [
        "createSlaService",
        "migrateSlaSchema",
        "SLA_MODULE",
        "SLA_SCHEMA_SQL",
        "SLA_SCHEMA_STEPS",
        "SLA_SCHEMA_VERSION",
        "SLA_TABLES",
        "slaSchemaVersion",
      ].sort()
    );
  });

  test("the refusal codes ORTAK §10 names, and the bridge's lists", () => {
    expect(pure.SLA_REFUSAL_CODES).toEqual({
      invalid: "INVALID",
      notFound: "NOT_FOUND",
      duplicate: "CONFLICT",
    });
    expect(
      pure.SLA_WRITES.every((method) => pure.SLA_METHODS.includes(method))
    ).toBe(true);
    expect(pure.SLA_METHODS).toHaveLength(6);
  });

  test("the closed lists hold what the engine's CHECKs hold", () => {
    expect(pure.PRIORITY_GRADES).toEqual(["urgent", "high", "normal", "low"]);
    expect(pure.DEFAULT_GRADE_THRESHOLDS).toEqual({
      urgent: 80,
      high: 50,
      normal: 20,
    });
    expect(pure.WAITING).toEqual({ pointsPerHour: 1, maxPoints: 48 });
    expect([pure.LIMITS.points, pure.LIMITS.reason]).toEqual([1000, 500]);
  });
});
