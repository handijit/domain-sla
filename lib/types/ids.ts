import type { Id } from "@handijitcom/data";

// The ids of the module's records: UUIDv7 text, branded with the record type
// (`<short name>.<entity>`) so one cannot be passed for another. The brand lives only in the type
// checker.

/** A priority rule: a condition and its points (`sla_priority_rule`). */
type PriorityRuleId = Id<"sla.priority_rule">;

export type { PriorityRuleId };
