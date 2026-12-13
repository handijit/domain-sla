import { defineTable, schemaTable } from "@handijitcom/data";

const PREFIX = "sla_";

// The module's tables as `@handijitcom/data`'s table registry knows them (ORTAK §2): the class of
// each, its columns with their types. The store, the sync and the export archive read these
// declarations; `SLA_SCHEMA_SQL` makes the same tables. The score itself is never stored: the
// engine keeps it in its own derived table (`service_request_priority`), rebuilt from this
// package's score.

const priorityRule = defineTable({
  name: "sla_priority_rule",
  prefix: PREFIX,
  class: "main",
  columns: {
    field: { type: "text", specName: "kosul_alani" },
    value: { type: "text", specName: "kosul_degeri" },
    // `<field>:<uniqueKey(value)>`, unique among live rules: one rule per condition.
    rule_key: { type: "text", businessKey: true },
    points: { type: "integer", specName: "puan" },
    description: { type: "text", specName: "aciklama" },
    active: { type: "boolean", specName: "etkin" },
  },
  description:
    "A priority rule (öncelik kuralı): when a request's field has the value, its points are added to the score.",
});

/** Every table of the module, in sync order. */
const SLA_TABLES = Object.freeze({
  priorityRule,
  schema: schemaTable(PREFIX),
});

export { SLA_TABLES };
