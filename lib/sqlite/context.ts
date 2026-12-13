import type { JsonValue } from "@handijitcom/data";
import { createStore } from "@handijitcom/data/sqlite";
import type {
  DataContext,
  SqlStatement,
  SqlValue,
  Store,
} from "@handijitcom/data/sqlite";

import {
  DEFAULT_GRADE_THRESHOLDS,
  fillText,
  isGradeThresholds,
  mergeSlaTexts,
  slaError,
} from "@handijitcom/domain-sla";
import type {
  GradeThresholds,
  SlaRefusal,
  SlaTextOverrides,
  SlaTexts,
} from "@handijitcom/domain-sla";

import { SLA_TABLES } from "./tables";

/** Options of `createSlaService`. */
type SlaServiceOptions = {
  /** The grade thresholds; default 80, 50 and 20 (a program may give its own). */
  thresholds?: GradeThresholds;
  /** The program's words over `SLA_TEXTS`. */
  texts?: SlaTextOverrides;
};

/** What every part of the service shares. */
type Internals = {
  readonly data: DataContext;
  readonly texts: SlaTexts;
  readonly thresholds: GradeThresholds;
  readonly stores: { readonly priorityRule: Store };
  readonly get: <T>(sql: string, ...params: SqlValue[]) => T | undefined;
  readonly all: <T>(sql: string, ...params: SqlValue[]) => T[];
  /** A refusal with its sentence, the field it belongs to and its details. */
  readonly fail: (
    reason: SlaRefusal,
    message: string,
    field: string,
    details?: Readonly<Record<string, JsonValue>>
  ) => never;
  /** A text no longer than `max`, trimmed; refused on `field` with `message` otherwise. */
  readonly text: (
    value: unknown,
    max: number,
    field: string,
    message: string
  ) => string;
};

const makeInternals = (
  data: DataContext,
  options: SlaServiceOptions
): Internals => {
  const texts = mergeSlaTexts(options.texts);
  const thresholds = options.thresholds ?? DEFAULT_GRADE_THRESHOLDS;
  if (!isGradeThresholds(thresholds))
    throw new TypeError(
      "createSlaService: thresholds must be whole numbers with urgent > high > normal"
    );
  // Prepared once per SQL text: the service's statements are a fixed set.
  const statements = new Map<string, SqlStatement>();
  const prepare = (sql: string): SqlStatement => {
    let statement = statements.get(sql);
    if (statement === undefined) {
      statement = data.db.prepare(sql);
      statements.set(sql, statement);
    }
    return statement;
  };
  const fail: Internals["fail"] = (reason, message, field, details) => {
    throw slaError(reason, message, field, details);
  };
  return {
    data,
    texts,
    thresholds,
    stores: { priorityRule: createStore(data, SLA_TABLES.priorityRule) },
    get: <T>(sql: string, ...params: SqlValue[]) =>
      prepare(sql).get(...params) as T | undefined,
    all: <T>(sql: string, ...params: SqlValue[]) =>
      prepare(sql).all(...params) as T[],
    fail,
    text: (value, max, field, message) => {
      const text = typeof value === "string" ? value.trim() : "";
      if (text.length > max) fail("invalid", fillText(message, { max }), field);
      return text;
    },
  };
};

export { makeInternals };
export type { Internals, SlaServiceOptions };
