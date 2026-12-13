import type { DataContext } from "@handijitcom/data/sqlite";

import type {
  PriorityBatchInput,
  PriorityInput,
  PriorityRule,
  PriorityRuleId,
  PriorityRuleInput,
  PriorityRuleSeed,
  PriorityScore,
} from "@handijitcom/domain-sla";

import { makeInternals } from "./context";
import type { SlaServiceOptions } from "./context";
import {
  installPriorityRules,
  listPriorityRules,
  removePriorityRule,
  savePriorityRule,
  scoreRequest,
  scoreRequests,
} from "./priority";

/** The module's service face over one company file (`SLA_METHODS` lists it for the bridge). */
type SlaService = {
  /** Adds or changes a priority rule; one live rule per condition (`CONFLICT`). */
  savePriorityRule: (input: PriorityRuleInput) => PriorityRule;
  /** Removes a priority rule (soft delete: it comes back with the journal's undo). */
  removePriorityRule: (id: PriorityRuleId, version: number) => void;
  /** The live priority rules in the order they were added; the inactive ones with `includeInactive`. */
  listPriorityRules: (options?: {
    includeInactive?: boolean;
  }) => PriorityRule[];
  /** A sector package's rules, each added once (the conditions not yet ruled). */
  installPriorityRules: (seeds: readonly PriorityRuleSeed[]) => PriorityRule[];
  /** A request's priority, grade and breakdown on the live rules (`request.priority.explain`). */
  scorePriority: (input: PriorityInput) => PriorityScore;
  /**
   * Many requests' priorities, the rules read once, in the order given: the engine's hourly
   * refresh of its derived `service_request_priority`.
   */
  scorePriorities: (
    inputs: readonly PriorityBatchInput[]
  ) => { key: string; priority: PriorityScore }[];
};

/**
 * The module's service over the host's data context: every write in one transaction of the file
 * (the host's, or data's savepoints), journaled through `@handijitcom/data`'s stores. Needs
 * `migrateDataTables` and `migrateSlaSchema` done.
 */
const createSlaService = (
  data: DataContext,
  options: SlaServiceOptions = {}
): SlaService => {
  const internals = makeInternals(data, options);
  return {
    savePriorityRule: (input) => savePriorityRule(internals, input),
    removePriorityRule: (id, version) =>
      removePriorityRule(internals, id, version),
    listPriorityRules: (query) => listPriorityRules(internals, query),
    installPriorityRules: (seeds) => installPriorityRules(internals, seeds),
    scorePriority: (input) => scoreRequest(internals, input),
    scorePriorities: (inputs) => scoreRequests(internals, inputs),
  };
};

export { createSlaService };
export type { SlaService };
