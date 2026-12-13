// The data process's entry: the module's table (one schema step) and the service over the host's
// data context. It loads where `node:sqlite` runs and reaches the pure entry by the package's
// published name.
export {
  migrateSlaSchema,
  SLA_MODULE,
  SLA_SCHEMA_SQL,
  SLA_SCHEMA_STEPS,
  SLA_SCHEMA_VERSION,
  slaSchemaVersion,
} from "./sqlite/schema";
export type { MigrateSlaOptions } from "./sqlite/schema";
export { createSlaService } from "./sqlite/service";
export type { SlaService } from "./sqlite/service";
export type { SlaServiceOptions } from "./sqlite/context";
export { SLA_TABLES } from "./sqlite/tables";
