import { describe, expect, test } from "vitest";

import {
  checkGradeOverride,
  comparePriority,
  gradeOf,
  isFactField,
  isGradeThresholds,
  isPriorityFacts,
  isPriorityGrade,
  isSlaError,
  matchPriorityRules,
  scorePriority,
  waitingPoints,
} from "../../lib";
import type { PriorityRuleLike } from "../../lib";

const rule = (
  n: number,
  field: string,
  value: string,
  points: number,
  active = true
): PriorityRuleLike => ({
  id: `0193a3c4-7e21-7a3b-9c4d-00000000000${n}` as never,
  field,
  value,
  points,
  description: `kural ${n}`,
  active,
});

const RULES = [
  rule(1, "triage.heating_out", "evet", 40),
  rule(2, "channel", "phone", 5),
  rule(3, "triage.vulnerable", "Yaşlı", 30),
  rule(4, "contracted", "true", 20),
  rule(5, "work_type", "bakim", -10),
  rule(6, "channel", "web_form", 50, false),
];

const AT = "2026-11-13T12:00:00.000Z";
const hoursBefore = (hours: number, ms = 0) =>
  new Date(Date.parse(AT) - hours * 3_600_000 - ms).toISOString();

describe("waitingPoints", () => {
  test("adds one point per whole hour waited, at most 48 (boundaries)", () => {
    expect(waitingPoints(AT, AT)).toEqual({ hours: 0, points: 0 });
    expect(waitingPoints(hoursBefore(1, -1), AT)).toEqual({
      hours: 0,
      points: 0,
    });
    expect(waitingPoints(hoursBefore(1), AT)).toEqual({ hours: 1, points: 1 });
    expect(waitingPoints(hoursBefore(47, 1), AT)).toEqual({
      hours: 47,
      points: 47,
    });
    expect(waitingPoints(hoursBefore(48), AT)).toEqual({
      hours: 48,
      points: 48,
    });
    expect(waitingPoints(hoursBefore(49), AT)).toEqual({
      hours: 49,
      points: 48,
    });
    expect(waitingPoints(hoursBefore(500), AT).points).toBe(48);
  });

  test("gives nothing for a request dated ahead", () => {
    expect(waitingPoints(hoursBefore(-3), AT)).toEqual({
      hours: 0,
      points: 0,
    });
  });
});

describe("gradeOf", () => {
  test("80 and above urgent, 50–79 high, 20–49 normal, below 20 low (boundaries)", () => {
    expect(gradeOf(200)).toBe("urgent");
    expect(gradeOf(80)).toBe("urgent");
    expect(gradeOf(79)).toBe("high");
    expect(gradeOf(50)).toBe("high");
    expect(gradeOf(49)).toBe("normal");
    expect(gradeOf(20)).toBe("normal");
    expect(gradeOf(19)).toBe("low");
    expect(gradeOf(0)).toBe("low");
    expect(gradeOf(-30)).toBe("low");
  });

  test("takes a program's thresholds", () => {
    const thresholds = { urgent: 100, high: 60, normal: 10 };
    expect(gradeOf(99, thresholds)).toBe("high");
    expect(gradeOf(100, thresholds)).toBe("urgent");
    expect(gradeOf(10, thresholds)).toBe("normal");
    expect(gradeOf(9, thresholds)).toBe("low");
  });

  test("isGradeThresholds wants whole numbers that fall", () => {
    expect(isGradeThresholds({ urgent: 80, high: 50, normal: 20 })).toBe(true);
    expect(isGradeThresholds({ urgent: 50, high: 50, normal: 20 })).toBe(false);
    expect(isGradeThresholds({ urgent: 80, high: 20, normal: 20 })).toBe(false);
    expect(isGradeThresholds({ urgent: 80.5, high: 50, normal: 20 })).toBe(
      false
    );
    expect(isGradeThresholds({ urgent: 80, high: "50", normal: 20 })).toBe(
      false
    );
    expect(isGradeThresholds({ urgent: 80, high: 50 })).toBe(false);
    expect(isGradeThresholds(null)).toBe(false);
    expect(isGradeThresholds("80")).toBe(false);
  });
});

describe("matchPriorityRules", () => {
  test("matches a field's value without regard to case or Turkish letters, active rules only", () => {
    const hits = matchPriorityRules(RULES, {
      "triage.heating_out": "EVET",
      channel: "web_form",
      "triage.vulnerable": "  yasli ",
    });
    expect(hits.map((hit) => hit.ruleId)).toEqual([RULES[0]?.id, RULES[2]?.id]);
    expect(hits[0]).toEqual({
      ruleId: RULES[0]?.id,
      field: "triage.heating_out",
      value: "evet",
      points: 40,
      description: "kural 1",
    });
  });

  test("a yes-or-no fact matches true, 1 and evet, or false, 0 and hayır", () => {
    const yes = [
      rule(1, "flag", "true", 1),
      rule(2, "flag", "1", 2),
      rule(3, "flag", "Evet", 3),
      rule(4, "flag", "hayır", 4),
      rule(5, "flag", "false", 5),
      rule(6, "flag", "0", 6),
    ];
    expect(
      matchPriorityRules(yes, { flag: true }).map((hit) => hit.points)
    ).toEqual([1, 2, 3]);
    expect(
      matchPriorityRules(yes, { flag: false }).map((hit) => hit.points)
    ).toEqual([4, 5, 6]);
  });

  test("a number matches its digits; a list matches when any item does", () => {
    const rules = [rule(1, "floor", "3", 7), rule(2, "tags", "kritik", 9)];
    expect(matchPriorityRules(rules, { floor: 3 })).toHaveLength(1);
    expect(matchPriorityRules(rules, { floor: 4 })).toHaveLength(0);
    expect(
      matchPriorityRules(rules, { tags: ["normal", "KRİTİK"] })
    ).toHaveLength(1);
    expect(matchPriorityRules(rules, { tags: [1, false] })).toHaveLength(0);
  });

  test("a missing, null or undefined fact matches nothing, nor an inherited name", () => {
    const rules = [rule(1, "toString", "x", 1), rule(2, "a", "x", 1)];
    expect(matchPriorityRules(rules, {})).toEqual([]);
    expect(matchPriorityRules(rules, { a: null })).toEqual([]);
    expect(matchPriorityRules(rules, { a: undefined })).toEqual([]);
  });
});

describe("a rule changed in place", () => {
  test("matches on its new value: the folded value is not kept past a change", () => {
    const changing = { ...rule(9, "channel", "phone", 5) };
    expect(matchPriorityRules([changing], { channel: "PHONE" })).toHaveLength(
      1
    );
    changing.value = "web";
    expect(matchPriorityRules([changing], { channel: "PHONE" })).toEqual([]);
    expect(matchPriorityRules([changing], { channel: "Web" })).toHaveLength(1);
  });
});

describe("scorePriority", () => {
  test("adds the matched rules' points and the waiting points, with the breakdown", () => {
    const score = scorePriority({
      rules: RULES,
      facts: { "triage.heating_out": true, channel: "phone" },
      receivedAt: hoursBefore(3, 59 * 60_000),
      at: AT,
    });
    expect(score).toEqual({
      score: 48,
      grade: "normal",
      computedGrade: "normal",
      overridden: false,
      overrideReason: "",
      breakdown: {
        rules: [
          expect.objectContaining({ ruleId: RULES[0]?.id, points: 40 }),
          expect.objectContaining({ ruleId: RULES[1]?.id, points: 5 }),
        ],
        rulePoints: 45,
        waitingHours: 3,
        waitingPoints: 3,
      },
      computedAt: AT,
    });
  });

  test("reaches a grade's threshold exactly through waiting (49 → 50 is high)", () => {
    const facts = { "triage.heating_out": "evet", contracted: false };
    const at49 = scorePriority({
      rules: RULES,
      facts,
      receivedAt: hoursBefore(10, -1),
      at: AT,
    });
    expect([at49.score, at49.grade]).toEqual([49, "normal"]);
    const at50 = scorePriority({
      rules: RULES,
      facts,
      receivedAt: hoursBefore(10),
      at: AT,
    });
    expect([at50.score, at50.grade]).toEqual([50, "high"]);
  });

  test("waiting stops at 48 points; negative points lower the score", () => {
    const score = scorePriority({
      rules: RULES,
      facts: { work_type: "Bakım" },
      receivedAt: hoursBefore(100),
      at: AT,
    });
    expect(score.score).toBe(38);
    expect(score.breakdown.waitingPoints).toBe(48);
    expect(score.breakdown.waitingHours).toBe(100);
  });

  test("a grade override replaces the grade, keeps the score and the computed grade", () => {
    const score = scorePriority({
      rules: RULES,
      facts: {},
      receivedAt: AT,
      at: AT,
      override: { grade: "urgent", reason: "Hastane" },
    });
    expect(score).toMatchObject({
      score: 0,
      grade: "urgent",
      computedGrade: "low",
      overridden: true,
      overrideReason: "Hastane",
    });
  });

  test("takes a program's thresholds", () => {
    expect(
      scorePriority({
        rules: RULES,
        facts: { contracted: true },
        receivedAt: AT,
        at: AT,
        thresholds: { urgent: 30, high: 20, normal: 5 },
      }).grade
    ).toBe("high");
  });

  test("a programmer's mistake is a TypeError", () => {
    const base = { rules: RULES, facts: {}, receivedAt: AT, at: AT };
    expect(() => scorePriority({ ...base, receivedAt: "dün" })).toThrow(
      TypeError
    );
    expect(() => scorePriority({ ...base, at: "2026-11-13" })).toThrow(
      TypeError
    );
    expect(() =>
      scorePriority({
        ...base,
        thresholds: { urgent: 10, high: 20, normal: 5 },
      })
    ).toThrow(TypeError);
    expect(() =>
      scorePriority({
        ...base,
        override: { grade: "critical" as never, reason: "x" },
      })
    ).toThrow(/unknown grade override "critical"/);
  });
});

describe("checkGradeOverride", () => {
  test("keeps a known grade with its reason trimmed", () => {
    expect(
      checkGradeOverride({ grade: "low", reason: "  bekleyebilir " })
    ).toEqual({ grade: "low", reason: "bekleyebilir" });
  });

  test("refuses an unknown grade, an empty or missing reason and a long one", () => {
    const refusal = (override: unknown) => {
      try {
        checkGradeOverride(override as never);
      } catch (error) {
        if (!isSlaError(error)) throw error;
        return [error.code, error.fields[0]?.field, error.message];
      }
      return null;
    };
    expect(refusal({ grade: "kritik", reason: "x" })).toEqual([
      "INVALID",
      "grade",
      "Öncelik derecesi tanınmıyor.",
    ]);
    expect(refusal({ grade: "high", reason: "   " })).toEqual([
      "INVALID",
      "reason",
      "Öncelik derecesini değiştirmek için gerekçe yazın.",
    ]);
    expect(refusal({ grade: "high" })).toEqual([
      "INVALID",
      "reason",
      "Öncelik derecesini değiştirmek için gerekçe yazın.",
    ]);
    expect(refusal({ grade: "high", reason: "x".repeat(501) })).toEqual([
      "INVALID",
      "reason",
      "Gerekçe en çok 500 karakter olabilir.",
    ]);
    expect(refusal({ grade: "high", reason: "x".repeat(500) })).toBeNull();
  });

  test("speaks the program's words", () => {
    expect(() =>
      checkGradeOverride(
        { grade: "high", reason: "" },
        { priority: { reasonRequired: "Neden?" } }
      )
    ).toThrow("Neden?");
  });
});

describe("comparePriority", () => {
  test("orders by grade, then score, then the earlier arrival", () => {
    const entries = [
      { key: "a", grade: "normal" as const, score: 30, receivedAt: AT },
      { key: "b", grade: "urgent" as const, score: 10, receivedAt: AT },
      { key: "c", grade: "normal" as const, score: 45, receivedAt: AT },
      {
        key: "d",
        grade: "normal" as const,
        score: 30,
        receivedAt: hoursBefore(1),
      },
      { key: "e", grade: "low" as const, score: 90, receivedAt: AT },
      { key: "f", grade: "normal" as const, score: 30, receivedAt: AT },
    ];
    expect(
      [...entries].sort(comparePriority).map((entry) => entry.key)
    ).toEqual(["b", "c", "d", "a", "f", "e"]);
  });
});

describe("names and references", () => {
  test("a fact's field is lower-case words joined by dots", () => {
    expect(isFactField("channel")).toBe(true);
    expect(isFactField("triage.heating_out")).toBe(true);
    expect(isFactField("a1.b_2.c")).toBe(true);
    expect(isFactField("Channel")).toBe(false);
    expect(isFactField("triage.")).toBe(false);
    expect(isFactField("1a")).toBe(false);
    expect(isFactField("a".repeat(65))).toBe(false);
    expect(isFactField(3)).toBe(false);
  });

  test("a grade is one of the four", () => {
    expect(isPriorityGrade("urgent")).toBe(true);
    expect(isPriorityGrade("kritik")).toBe(false);
  });

  test("facts are a plain object of texts, finite numbers, yes or no, and lists of those", () => {
    expect(
      isPriorityFacts({
        channel: "phone",
        count: 2,
        urgent: true,
        tags: ["a", 1, false],
        none: null,
        gone: undefined,
      })
    ).toBe(true);
    expect(isPriorityFacts({})).toBe(true);
    expect(isPriorityFacts({ a: { b: 1 } })).toBe(false);
    expect(isPriorityFacts({ a: [{ b: 1 }] })).toBe(false);
    expect(isPriorityFacts({ a: [[1]] })).toBe(false);
    expect(isPriorityFacts({ a: Number.NaN })).toBe(false);
    expect(isPriorityFacts({ a: [Number.POSITIVE_INFINITY] })).toBe(false);
    expect(isPriorityFacts([])).toBe(false);
    expect(isPriorityFacts(null)).toBe(false);
    expect(isPriorityFacts("x")).toBe(false);
  });

  test("a fact the rules cannot read (an object, a number that is not finite) matches nothing", () => {
    const rules = [rule(1, "a", "NaN", 10), rule(2, "b", "x", 20)];
    expect(
      matchPriorityRules(rules, {
        a: Number.NaN,
        b: { x: "x" } as never,
      })
    ).toEqual([]);
    expect(
      matchPriorityRules(rules, { b: [{ x: 1 }, "X"] as never }).map(
        (hit) => hit.points
      )
    ).toEqual([20]);
  });
});
