import { DatabaseSync } from "node:sqlite";

import {
  createTableRegistry,
  DATA_TABLES,
  SchemaTooNewError,
} from "@handijitcom/data";
import { migrateDataTables } from "@handijitcom/data/sqlite";
import { describe, expect, it } from "vitest";

import {
  migrateSlaSchema,
  SLA_MODULE,
  SLA_SCHEMA_SQL,
  SLA_SCHEMA_STEPS,
  SLA_SCHEMA_VERSION,
  SLA_TABLES,
  slaSchemaVersion,
} from "../../lib/sqlite";

const columnsOf = (db: DatabaseSync, table: string): string[] =>
  (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[])
    .map((c) => c.name)
    .sort();

const fresh = (): DatabaseSync => {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  migrateDataTables(db);
  return db;
};

describe("the module's tables", () => {
  it("migrates an empty database to the module's table in one step, once", () => {
    const db = fresh();
    expect(slaSchemaVersion(db)).toBe(0);
    expect(migrateSlaSchema(db)).toEqual({ from: 0, to: 1 });
    expect(migrateSlaSchema(db, { transaction: (work) => work() })).toEqual({
      from: SLA_SCHEMA_VERSION,
      to: SLA_SCHEMA_VERSION,
    });
    expect(slaSchemaVersion(db)).toBe(1);
    expect(SLA_SCHEMA_STEPS).toEqual([SLA_SCHEMA_SQL]);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    const tables = (
      db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'sla_%' ORDER BY name"
        )
        .all() as { name: string }[]
    ).map((row) => row.name);
    expect(tables).toEqual(["sla_priority_rule", "sla_schema"]);
  });

  it("is the module an engine's chain takes: name, layer, tables, steps, after none", () => {
    expect(SLA_MODULE.name).toBe("sla");
    expect(SLA_MODULE.layer).toBe("domain");
    expect(SLA_MODULE.after).toEqual([]);
    expect(SLA_MODULE.steps).toBe(SLA_SCHEMA_STEPS);
    expect(SLA_MODULE.tables.map((table) => table.name)).toEqual([
      "sla_priority_rule",
      "sla_schema",
    ]);
    expect(Object.isFrozen(SLA_MODULE)).toBe(true);
  });

  it("matches the declarations, column for column", () => {
    const db = fresh();
    migrateSlaSchema(db);
    const rule = SLA_TABLES.priorityRule;
    expect(columnsOf(db, rule.name)).toEqual(
      [
        ...Object.keys(rule.columns),
        "id",
        "version",
        "created_at",
        "updated_at",
        "deleted_at",
      ].sort()
    );
    const registry = createTableRegistry(
      ...Object.values(DATA_TABLES),
      ...Object.values(SLA_TABLES)
    );
    expect(registry.problems()).toEqual([]);
    expect(rule.syncable).toBe(true);
    expect(rule.behaviour).toBe("main");
  });

  it("holds one live rule per condition in the file too, and no folding by NOCASE", () => {
    expect(SLA_SCHEMA_SQL).toContain(
      "CREATE UNIQUE INDEX sla_priority_rule_key_idx ON sla_priority_rule (rule_key) WHERE deleted_at IS NULL"
    );
    expect(SLA_SCHEMA_SQL).not.toMatch(/NOCASE|REAL|sla_assignment|sla_clock/i);
  });

  it("refuses rows its CHECKs forbid", () => {
    const db = fresh();
    migrateSlaSchema(db);
    const now = "2026-11-13T09:00:00.000Z";
    const id = (n: number) =>
      `0193a3c4-7e21-7a3b-9c4d-${String(n).padStart(12, "0")}`;
    const insert = db.prepare(
      `INSERT INTO sla_priority_rule (id, created_at, updated_at, field, value, rule_key, points,
         description, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insert.run(id(1), now, now, "channel", "phone", "channel:PHONE", 5, "", 1);
    const bad: [string, string, number, string, number][] = [
      ["", "x", 1, "", 1],
      ["channel", "", 1, "", 1],
      ["channel", "x", 1001, "", 1],
      ["channel", "x", -1001, "", 1],
      ["channel", "x", 1, "a".repeat(501), 1],
      ["channel", "x", 1, "", 2],
    ];
    bad.forEach(([field, value, points, description, active], n) =>
      expect(() =>
        insert.run(
          id(10 + n),
          now,
          now,
          field,
          value,
          `k${String(n)}`,
          points,
          description,
          active
        )
      ).toThrow(/CHECK/)
    );
    expect(() =>
      insert.run(id(2), now, now, "channel", "Phone", "channel:PHONE", 1, "", 1)
    ).toThrow(/UNIQUE/);
  });

  it("leaves a file of a later version alone", () => {
    const db = fresh();
    migrateSlaSchema(db);
    db.exec(
      `UPDATE sla_schema SET version = ${String(SLA_SCHEMA_VERSION + 1)}`
    );
    expect(() => migrateSlaSchema(db)).toThrow(SchemaTooNewError);
  });
});
