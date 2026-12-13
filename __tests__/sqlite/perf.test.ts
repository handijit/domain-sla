import { describe, expect, test } from "vitest";

import { openWorld } from "../support/db";

// The queue's refresh (at opening and every hour, into the engine's derived
// `service_request_priority`) scores the open requests in batches of at most 1,000. The budget is
// a list's, 50 ms per batch on 200 live rules. Best of five runs, so a busy machine's one slow
// run does not fail the gate.

const best = (work: () => void): number => {
  let fastest = Number.POSITIVE_INFINITY;
  for (let run = 0; run < 5; run += 1) {
    const start = performance.now();
    work();
    fastest = Math.min(fastest, performance.now() - start);
  }
  return fastest;
};

describe("performance", () => {
  test("a batch of 1,000 requests on 200 rules and a rule's save stay within budget", () => {
    const world = openWorld();
    const { sla } = world;
    world.data.transaction(() => {
      for (let n = 0; n < 200; n += 1)
        sla.savePriorityRule({
          field: `triage.f${String(n % 20)}`,
          value: `Değer ${String(n)}`,
          points: (n % 21) - 10,
        });
    });
    const at = "2026-11-14T09:00:00.000Z";
    const queue = best(() => {
      const scores = sla.scorePriorities(
        Array.from({ length: 1000 }, (_, n) => ({
          key: String(n),
          facts: {
            "triage.f1": `DEĞER ${String(n % 200)}`,
            "triage.f2": "değer 22",
            "triage.f3": ["değer 3", "Değer 23", n],
            channel: "phone",
          },
          receivedAt: "2026-11-13T09:00:00.000Z",
          at,
        }))
      );
      expect(scores).toHaveLength(1000);
    });
    let next = 0;
    const save = best(() => {
      sla.savePriorityRule({
        field: "channel",
        value: `kanal ${String(next)}`,
        points: 1,
      });
      next += 1;
    });
    expect(queue).toBeLessThan(50);
    expect(save).toBeLessThan(30);
    world.close();
  }, 60_000);
});
