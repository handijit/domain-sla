import { toServiceFailure } from "@handijitcom/data";
import { describe, expect, test } from "vitest";

import {
  fillText,
  isSlaError,
  mergeSlaTexts,
  reviveSlaError,
  SLA_TEXTS,
  SlaError,
  slaError,
} from "../../lib";

describe("the sentences", () => {
  test("are Turkish and none is empty", () => {
    for (const group of Object.values(SLA_TEXTS))
      for (const sentence of Object.values(group))
        expect(sentence.trim()).not.toBe("");
    expect(SLA_TEXTS.grades.urgent).toBe("acil");
    expect(SLA_TEXTS.grades.low).toBe("düşük");
  });

  test("a program replaces any of them, the others stay", () => {
    const texts = mergeSlaTexts({
      grades: { urgent: "Acil" },
      priorityRules: { notFound: "Kural yok." },
    });
    expect(texts.grades.urgent).toBe("Acil");
    expect(texts.grades.high).toBe("yüksek");
    expect(texts.priorityRules.notFound).toBe("Kural yok.");
    expect(texts.priority).toEqual(SLA_TEXTS.priority);
    expect(mergeSlaTexts()).toEqual(SLA_TEXTS);
  });

  test("fillText fills the marks it has values for", () => {
    expect(fillText("{a} ve {b}", { a: 1 })).toBe("1 ve {b}");
    expect(fillText("{a}")).toBe("{a}");
    expect(fillText("{constructor} {toString}", {})).toBe(
      "{constructor} {toString}"
    );
  });
});

describe("SlaError", () => {
  test("is data's ServiceError with its code, fields and details, across a process", () => {
    const error = slaError("duplicate", "Kural zaten var.", "value", {
      ruleId: "x",
    });
    expect(error.name).toBe("SlaError");
    expect(isSlaError(error)).toBe(true);
    expect(isSlaError(new Error("x"))).toBe(false);
    const revived = reviveSlaError(toServiceFailure(error));
    expect(revived).toBeInstanceOf(SlaError);
    expect([revived.code, revived.message, revived.details]).toEqual([
      "CONFLICT",
      "Kural zaten var.",
      { reason: "duplicate", ruleId: "x" },
    ]);
    expect(revived.fields).toEqual([
      { field: "value", message: "Kural zaten var." },
    ]);
    expect(new SlaError("x", "INVALID").fields).toEqual([]);
  });
});
