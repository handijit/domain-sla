import {
  COMMON_COLUMNS_SQL,
  liveUniqueIndexSql,
  migrateModule,
  moduleSchemaVersion,
} from "@handijitcom/data/sqlite";
import type {
  ModuleStep,
  SqlConnection,
  Transaction,
} from "@handijitcom/data/sqlite";

import { SLA_TABLES } from "./tables";

/**
 * The module's tables, one schema step (declared in `SLA_TABLES`).
 *
 * - The rule carries the common columns: a UUIDv7 `id`, `version`, ISO 8601 `created_at` and
 *   `updated_at`, and `deleted_at`.
 * - A rule's condition is unique among live rules (`rule_key`: the field and the value folded),
 *   declared a business key, so two files that wrote the same condition keep both with the
 *   incoming one renamed on a merge.
 * - Points are whole numbers from -1000 to 1000.
 */
const SLA_SCHEMA_SQL = `
CREATE TABLE sla_priority_rule (
  ${COMMON_COLUMNS_SQL},
  field TEXT NOT NULL CHECK (length(field) BETWEEN 1 AND 64),
  value TEXT NOT NULL CHECK (length(value) BETWEEN 1 AND 200),
  rule_key TEXT NOT NULL,
  points INTEGER NOT NULL CHECK (points BETWEEN -1000 AND 1000),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 500),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);
${liveUniqueIndexSql("sla_priority_rule_key_idx", "sla_priority_rule", ["rule_key"])};
CREATE INDEX sla_priority_rule_order_idx ON sla_priority_rule (created_at, id)
  WHERE deleted_at IS NULL;
`;

/** The steps, in order: step `n` takes the tables from version `n - 1` to `n`. */
const SLA_SCHEMA_STEPS: readonly ModuleStep[] = Object.freeze([SLA_SCHEMA_SQL]);

/** The version this package's service expects. */
const SLA_SCHEMA_VERSION = SLA_SCHEMA_STEPS.length;

/** Options of `migrateSlaSchema`. */
type MigrateSlaOptions = {
  /** The host's transaction helper; default savepoints, which nest in the host's transaction. */
  transaction?: Transaction;
};

/**
 * Brings the module's tables to `SLA_SCHEMA_VERSION` with `@handijitcom/data`'s module migration
 * (`migrateModule`, version in `sla_schema`), inside one transaction. Idempotent. Call it after
 * `migrateDataTables`. A database newer than this package throws data's `SchemaTooNewError`
 * instead of being changed.
 */
const migrateSlaSchema = (
  db: SqlConnection,
  { transaction }: MigrateSlaOptions = {}
): { from: number; to: number } =>
  migrateModule(db, {
    name: "sla",
    steps: SLA_SCHEMA_STEPS,
    ...(transaction === undefined ? {} : { transaction }),
  });

/**
 * The module as an engine's migration chain takes it (`@handijitcom/engine-kit`'s
 * `defineEngineModule`): its name, layer, tables and steps. It references no other module's
 * table, so it comes after none. `sla_schema`, the version table, is among the tables.
 */
const SLA_MODULE = Object.freeze({
  name: "sla",
  layer: "domain",
  tables: Object.freeze(Object.values(SLA_TABLES)),
  steps: SLA_SCHEMA_STEPS,
  after: Object.freeze([]),
} as const);

/** The version of the module's tables in `db` (0: none). Reads only. */
const slaSchemaVersion = (db: SqlConnection): number =>
  moduleSchemaVersion(db, "sla");

export {
  migrateSlaSchema,
  SLA_MODULE,
  SLA_SCHEMA_SQL,
  SLA_SCHEMA_STEPS,
  SLA_SCHEMA_VERSION,
  slaSchemaVersion,
};
export type { MigrateSlaOptions };
