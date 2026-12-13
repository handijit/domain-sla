import { describe, expect, test } from "vitest";

import { isSlaError } from "../../lib";
import { createSlaService } from "../../lib/sqlite";
import { HOUR, NOW, openWorld } from "../support/db";

/** A UUIDv7-shaped id ending in `n` (hex). */
const uid = (n: number): string =>
  `0193a3c4-7e21-7a3b-9c4d-${n.toString(16).padStart(12, "0")}`;

/** The code, the field and the sentence of a refusal, or the error itself when it is not one. */
const refusal = (work: () => unknown): unknown => {
  try {
    work();
  } catch (error) {
    if (!isSlaError(error)) return error;
    return [error.code, error.fields[0]?.field, error.message];
  }
  return null;
};

const iso = (ms: number) => new Date(ms).toISOString();

describe("priority rules", () => {
  test("adds, lists, changes and removes a rule, journaled with its version", () => {
    const { sla, close } = openWorld();
    const rule = sla.savePriorityRule({
      field: "triage.heating_out",
      value: " Evet ",
      points: 40,
      description: "Isınma yok",
    });
    expect(rule).toMatchObject({
      version: 1,
      field: "triage.heating_out",
      value: "Evet",
      points: 40,
      description: "Isınma yok",
      active: true,
    });
    const changed = sla.savePriorityRule({
      id: rule.id,
      version: 1,
      field: "triage.heating_out",
      value: "evet",
      points: 45,
      active: false,
    });
    expect(changed).toMatchObject({
      version: 2,
      points: 45,
      description: "",
      active: false,
    });
    expect(sla.listPriorityRules()).toEqual([]);
    expect(sla.listPriorityRules({ includeInactive: true })).toEqual([changed]);
    sla.removePriorityRule(rule.id, 2);
    expect(sla.listPriorityRules({ includeInactive: true })).toEqual([]);
    close();
  });

  test("one live rule per condition, folded; a removed one frees it", () => {
    const { sla, close } = openWorld();
    const rule = sla.savePriorityRule({
      field: "channel",
      value: "Telefon",
      points: 5,
    });
    const other = sla.savePriorityRule({
      field: "channel",
      value: "web",
      points: 5,
    });
    expect(
      refusal(() =>
        sla.savePriorityRule({ field: "channel", value: "TELEFON ", points: 1 })
      )
    ).toEqual([
      "CONFLICT",
      "value",
      "Bu koşul için zaten bir kural var (channel = TELEFON); onu düzenleyin.",
    ]);
    expect(
      refusal(() =>
        sla.savePriorityRule({
          id: other.id,
          version: 1,
          field: "channel",
          value: "telefon",
          points: 1,
        })
      )
    ).toEqual(expect.arrayContaining(["CONFLICT"]));
    // Changing a rule keeps its own condition.
    expect(
      sla.savePriorityRule({
        id: rule.id,
        version: 1,
        field: "channel",
        value: "telefon",
        points: 6,
      }).points
    ).toBe(6);
    sla.removePriorityRule(rule.id, 2);
    expect(
      sla.savePriorityRule({ field: "channel", value: "Telefon", points: 7 })
        .points
    ).toBe(7);
    close();
  });

  test("refuses what the table may not keep (boundaries of points and lengths)", () => {
    const { sla, close } = openWorld();
    const base = { field: "channel", value: "phone", points: 1 };
    expect(
      refusal(() => sla.savePriorityRule({ ...base, field: "Kanal" }))
    ).toEqual([
      "INVALID",
      "field",
      "Koşul alanı geçersiz: küçük harf, rakam ve alt çizgiyle, noktayla ayrılmış en çok 64 karakter (ör. kanal, triage.isinma_yok).",
    ]);
    expect(
      refusal(() => sla.savePriorityRule({ ...base, value: "  " }))
    ).toEqual(["INVALID", "value", "Koşul değerini yazın."]);
    expect(
      refusal(() => sla.savePriorityRule({ ...base, value: 5 as never }))
    ).toEqual(expect.arrayContaining(["INVALID", "value"]));
    expect(
      refusal(() => sla.savePriorityRule({ ...base, value: "x".repeat(201) }))
    ).toEqual([
      "INVALID",
      "value",
      "Koşul değeri en çok 200 karakter olabilir.",
    ]);
    for (const points of [1001, -1001, 1.5, Number.NaN])
      expect(refusal(() => sla.savePriorityRule({ ...base, points }))).toEqual([
        "INVALID",
        "points",
        "Puan -1000 ile 1000 arasında bir tam sayı olmalı.",
      ]);
    expect(
      refusal(() =>
        sla.savePriorityRule({ ...base, description: "x".repeat(501) })
      )
    ).toEqual(expect.arrayContaining(["INVALID", "description"]));
    expect(
      refusal(() => sla.savePriorityRule({ ...base, active: 1 as never }))
    ).toEqual(expect.arrayContaining(["INVALID", "active"]));
    expect(
      sla.savePriorityRule({ ...base, points: 1000, value: "x".repeat(200) })
        .points
    ).toBe(1000);
    expect(
      sla.savePriorityRule({ ...base, points: -1000, value: "y" }).points
    ).toBe(-1000);
    close();
  });

  test("refuses a change of a missing rule, one without its version, and a stale version", () => {
    const { sla, close } = openWorld();
    const rule = sla.savePriorityRule({
      field: "channel",
      value: "phone",
      points: 1,
    });
    expect(
      refusal(() =>
        sla.savePriorityRule({
          id: uid(0x999) as never,
          version: 1,
          field: "channel",
          value: "x",
          points: 1,
        })
      )
    ).toEqual(expect.arrayContaining(["NOT_FOUND", "id"]));
    expect(
      refusal(() =>
        sla.savePriorityRule({
          id: rule.id,
          field: "channel",
          value: "phone",
          points: 2,
        })
      )
    ).toEqual([
      "INVALID",
      "version",
      "Kaydın sürümü eksik; kaydı yenileyip yeniden deneyin.",
    ]);
    expect(() =>
      sla.savePriorityRule({
        id: rule.id,
        version: 5,
        field: "channel",
        value: "phone",
        points: 2,
      })
    ).toThrow(expect.objectContaining({ code: "VERSION_CONFLICT" }));
    expect(
      refusal(() => sla.removePriorityRule(uid(0x999) as never, 1))
    ).toEqual(expect.arrayContaining(["NOT_FOUND", "id"]));
    close();
  });

  test("installs a sector's rules once, leaving the user's own as they are", () => {
    const { sla, close } = openWorld();
    sla.savePriorityRule({ field: "channel", value: "phone", points: 9 });
    const seeds = [
      { field: "channel", value: "Phone", points: 5 },
      { field: "triage.heating_out", value: "evet", points: 40 },
      { field: "triage.vulnerable", value: "evet", points: 30, active: false },
    ];
    const added = sla.installPriorityRules(seeds);
    expect(added.map((rule) => rule.field)).toEqual([
      "triage.heating_out",
      "triage.vulnerable",
    ]);
    expect(sla.installPriorityRules(seeds)).toEqual([]);
    expect(
      sla
        .listPriorityRules({ includeInactive: true })
        .map((rule) => rule.points)
    ).toEqual([9, 40, 30]);
    expect(
      refusal(() =>
        sla.installPriorityRules(
          Array.from({ length: 1001 }, (_, n) => ({
            field: "f",
            value: String(n),
            points: 1,
          }))
        )
      )
    ).toEqual([
      "INVALID",
      "rules",
      "Bir seferde en çok 1000 kural kurulabilir.",
    ]);
    // A broken seed undoes the whole installation.
    expect(
      refusal(() =>
        sla.installPriorityRules([
          { field: "channel", value: "web", points: 1 },
          { field: "Bad", value: "x", points: 1 },
        ])
      )
    ).toEqual(expect.arrayContaining(["INVALID", "field"]));
    expect(
      refusal(() =>
        sla.installPriorityRules([
          { field: "channel", value: 3 as never, points: 1 },
        ])
      )
    ).toEqual(expect.arrayContaining(["INVALID", "value"]));
    expect(sla.listPriorityRules()).toHaveLength(2);
    close();
  });
});

describe("the priority score", () => {
  const seed = (sla: ReturnType<typeof openWorld>["sla"]) =>
    sla.installPriorityRules([
      {
        field: "triage.heating_out",
        value: "evet",
        points: 40,
        description: "Isınma yok",
      },
      { field: "triage.vulnerable", value: "evet", points: 30 },
      { field: "channel", value: "phone", points: 5 },
      { field: "work_type", value: "bakim", points: 10, active: false },
    ]);

  test("scores a request on the live active rules with waiting, now by default", () => {
    const world = openWorld();
    const [heating] = seed(world.sla);
    const score = world.sla.scorePriority({
      facts: {
        "triage.heating_out": true,
        channel: "phone",
        work_type: "bakim",
      },
      receivedAt: iso(NOW - 5 * HOUR),
    });
    expect(score).toMatchObject({
      score: 50,
      grade: "high",
      computedGrade: "high",
      overridden: false,
      breakdown: {
        rulePoints: 45,
        waitingHours: 5,
        waitingPoints: 5,
      },
    });
    expect(score.breakdown.rules[0]).toEqual({
      ruleId: heating?.id,
      field: "triage.heating_out",
      value: "evet",
      points: 40,
      description: "Isınma yok",
    });
    expect(score.computedAt > iso(NOW)).toBe(true);
    world.close();
  });

  test("scores at a given moment, with the user's grade and its reason", () => {
    const world = openWorld();
    seed(world.sla);
    const at = iso(NOW + 48 * HOUR);
    const score = world.sla.scorePriority({
      facts: {},
      receivedAt: iso(NOW - 2 * HOUR),
      at,
      override: { grade: "urgent", reason: " Hastane " },
    });
    expect(score).toMatchObject({
      score: 48,
      grade: "urgent",
      computedGrade: "normal",
      overridden: true,
      overrideReason: "Hastane",
      computedAt: at,
    });
    expect(
      world.sla.scorePriority({
        facts: {},
        receivedAt: iso(NOW),
        at,
        override: null,
      }).overridden
    ).toBe(false);
    world.close();
  });

  test("uses the program's thresholds", () => {
    const world = openWorld({
      thresholds: { urgent: 40, high: 30, normal: 1 },
    });
    seed(world.sla);
    expect(
      world.sla.scorePriority({
        facts: { "triage.heating_out": "Evet" },
        receivedAt: iso(NOW),
        at: iso(NOW),
      }).grade
    ).toBe("urgent");
    world.close();
  });

  test("refuses facts, moments and overrides it cannot read", () => {
    const { sla, close } = openWorld();
    const input = { facts: {}, receivedAt: iso(NOW), at: iso(NOW) };
    for (const facts of [null, [], "x"])
      expect(
        refusal(() => sla.scorePriority({ ...input, facts: facts as never }))
      ).toEqual(["INVALID", "facts", "Talebin öncelik bilgileri okunamadı."]);
    expect(
      refusal(() => sla.scorePriority({ ...input, receivedAt: "dün" }))
    ).toEqual(["INVALID", "receivedAt", "Talebin alındığı an geçersiz."]);
    expect(
      refusal(() => sla.scorePriority({ ...input, at: "2026-11-13" }))
    ).toEqual(["INVALID", "at", "Puanın hesaplanacağı an geçersiz."]);
    expect(
      refusal(() =>
        sla.scorePriority({
          ...input,
          override: { grade: "high", reason: "" },
        })
      )
    ).toEqual([
      "INVALID",
      "reason",
      "Öncelik derecesini değiştirmek için gerekçe yazın.",
    ]);
    close();
  });

  test("scores many requests on the rules read once, in the order given", () => {
    const world = openWorld();
    seed(world.sla);
    const at = iso(NOW);
    const scored = world.sla.scorePriorities([
      { key: "r2", facts: { channel: "phone" }, receivedAt: at, at },
      {
        key: "r1",
        facts: { "triage.vulnerable": ["hayır", "evet"] },
        receivedAt: iso(NOW - 60 * HOUR),
        at,
      },
    ]);
    expect(scored.map(({ key, priority }) => [key, priority.score])).toEqual([
      ["r2", 5],
      ["r1", 78],
    ]);
    expect(world.sla.scorePriorities([])).toEqual([]);
    expect(
      refusal(() =>
        world.sla.scorePriorities([
          { key: "a", facts: {}, receivedAt: at },
          { key: "a", facts: {}, receivedAt: at },
        ])
      )
    ).toEqual(["INVALID", "inputs", "Aynı talep iki kez puanlanamaz (a)."]);
    expect(
      refusal(() =>
        world.sla.scorePriorities(
          Array.from({ length: 1001 }, (_, n) => ({
            key: String(n),
            facts: {},
            receivedAt: at,
          }))
        )
      )
    ).toEqual([
      "INVALID",
      "inputs",
      "Bir seferde en çok 1000 talep puanlanabilir.",
    ]);
    world.close();
  });
});

describe("refusals of the service's inputs", () => {
  test("refuses facts the rules cannot read, lists that are not lists and keys that are not keys", () => {
    const { sla, close } = openWorld();
    sla.savePriorityRule({ field: "channel", value: "phone", points: 5 });
    expect(
      refusal(() =>
        sla.scorePriority({
          facts: { channel: { name: "phone" } } as never,
          receivedAt: iso(NOW),
        })
      )
    ).toEqual(["INVALID", "facts", "Talebin öncelik bilgileri okunamadı."]);
    expect(refusal(() => sla.installPriorityRules("channel" as never))).toEqual(
      ["INVALID", "rules", "Kurulacak kurallar bir liste olmalı."]
    );
    expect(refusal(() => sla.scorePriorities(null as never))).toEqual([
      "INVALID",
      "inputs",
      "Puanlanacak talepler bir liste olmalı.",
    ]);
    for (const key of ["", 7, undefined])
      expect(
        refusal(() =>
          sla.scorePriorities([
            { key: key as never, facts: {}, receivedAt: iso(NOW) },
          ])
        )
      ).toEqual(["INVALID", "inputs", "Her talebin bir anahtarı olmalı."]);
    close();
  });

  test("every refusal names its reason in details, with the conflicting rule", () => {
    const { sla, close } = openWorld();
    const rule = sla.savePriorityRule({
      field: "channel",
      value: "phone",
      points: 5,
    });
    const reasons: unknown[] = [];
    for (const work of [
      () =>
        sla.savePriorityRule({ field: "channel", value: "PHONE", points: 1 }),
      () => sla.savePriorityRule({ field: "Channel", value: "x", points: 1 }),
      () => sla.removePriorityRule(uid(0x999) as never, 1),
    ])
      try {
        work();
      } catch (error) {
        if (isSlaError(error)) reasons.push([error.code, error.details]);
      }
    expect(reasons).toEqual([
      ["CONFLICT", { reason: "duplicate", ruleId: rule.id }],
      ["INVALID", { reason: "invalid" }],
      ["NOT_FOUND", { reason: "notFound" }],
    ]);
    close();
  });
});

describe("the service's options", () => {
  test("refuses thresholds that do not fall", () => {
    const { data, close } = openWorld();
    expect(() =>
      createSlaService(data, { thresholds: { urgent: 1, high: 2, normal: 3 } })
    ).toThrow(TypeError);
    close();
  });
});
