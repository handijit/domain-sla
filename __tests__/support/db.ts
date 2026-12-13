import { DatabaseSync } from "node:sqlite";

import { createDataContext, migrateDataTables } from "@handijitcom/data/sqlite";
import type { DataContext } from "@handijitcom/data/sqlite";

import { createSlaService, migrateSlaSchema } from "../../lib/sqlite";
import type { SlaService, SlaServiceOptions } from "../../lib/sqlite";

/** Friday 13 November 2026, 12:00 in Istanbul (09:00 UTC). */
const NOW = Date.UTC(2026, 10, 13, 9, 0, 0);
const HOUR = 3_600_000;

/** A fresh database with data's and the module's tables. */
const openDb = (path = ":memory:"): DatabaseSync => {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys = ON");
  migrateDataTables(db);
  migrateSlaSchema(db);
  return db;
};

type TestWorld = {
  db: DatabaseSync;
  data: DataContext;
  sla: SlaService;
  /** Moves the clock. */
  advance: (milliseconds: number) => void;
  close: () => void;
};

/** The module over a fresh database: the clock at `start`, a user `u1`. */
const openWorld = (
  options: SlaServiceOptions = {},
  { path, start = NOW }: { path?: string; start?: number } = {}
): TestWorld => {
  const db = openDb(path);
  let time = start;
  const data = createDataContext(db, {
    now: () => (time += 1),
    actor: () => "u1",
  });
  return {
    db,
    data,
    sla: createSlaService(data, options),
    advance: (milliseconds) => {
      time += milliseconds;
    },
    close: () => db.close(),
  };
};

export { HOUR, NOW, openDb, openWorld };
export type { TestWorld };
