// The service's methods as `@handijitcom/data`'s service bridge lists them: one list gives the
// page's client (`createServiceClient`) and main's dispatcher (`createServiceDispatcher`), and
// `SLA_WRITES` are the ones a read-only installation refuses.

/** Every method a screen may call across the bridge. */
const SLA_METHODS = Object.freeze([
  "savePriorityRule",
  "removePriorityRule",
  "listPriorityRules",
  "installPriorityRules",
  "scorePriority",
  "scorePriorities",
] as const);

/** The methods that write. */
const SLA_WRITES = Object.freeze([
  "savePriorityRule",
  "removePriorityRule",
  "installPriorityRules",
] as const satisfies readonly (typeof SLA_METHODS)[number][]);

/** A method's name. */
type SlaMethod = (typeof SLA_METHODS)[number];

export { SLA_METHODS, SLA_WRITES };
export type { SlaMethod };
