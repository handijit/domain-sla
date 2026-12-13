import type { PriorityRuleId } from "./ids";
import type { GradeOverride, PriorityFacts } from "./model";

/** A priority rule to add (`id` absent) or to change (`id` and the `version` the user saw). */
type PriorityRuleInput = {
  id?: PriorityRuleId | null;
  version?: number;
  field: string;
  value: string;
  points: number;
  description?: string;
  /** Default true. */
  active?: boolean;
};

/** A rule a sector package installs (`installPriorityRules`). */
type PriorityRuleSeed = Omit<PriorityRuleInput, "id" | "version">;

/** A request to score. */
type PriorityInput = {
  facts: PriorityFacts;
  /** When the request came in (an instant). */
  receivedAt: string;
  /** The user's grade with its reason, or none. */
  override?: GradeOverride | null;
  /** The moment to score at; default now. */
  at?: string;
};

/** One of many requests to score, with the key the answer is returned under. */
type PriorityBatchInput = PriorityInput & { key: string };

export type {
  PriorityBatchInput,
  PriorityInput,
  PriorityRuleInput,
  PriorityRuleSeed,
};
