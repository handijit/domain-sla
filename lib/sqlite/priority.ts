import { isInstant, uniqueKey } from "@handijitcom/data";

import {
  checkGradeOverride,
  fillText,
  isFactField,
  isPriorityFacts,
  LIMITS,
  scorePriority,
} from "@handijitcom/domain-sla";
import type {
  PriorityBatchInput,
  PriorityInput,
  PriorityRule,
  PriorityRuleId,
  PriorityRuleInput,
  PriorityRuleSeed,
  PriorityScore,
} from "@handijitcom/domain-sla";

import type { Internals } from "./context";

type PriorityRuleRow = {
  id: string;
  version: number;
  created_at: string;
  updated_at: string;
  field: string;
  value: string;
  points: number;
  description: string;
  active: number;
};

const RULE_SELECT = `SELECT id, version, created_at, updated_at, field, value, points, description,
    active FROM sla_priority_rule WHERE deleted_at IS NULL`;

const toRule = (row: PriorityRuleRow): PriorityRule => ({
  id: row.id as PriorityRuleId,
  version: row.version,
  field: row.field,
  value: row.value,
  points: row.points,
  description: row.description,
  active: row.active === 1,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const findRule = (
  internals: Internals,
  id: string
): PriorityRule | undefined => {
  const row = internals.get<PriorityRuleRow>(`${RULE_SELECT} AND id = ?`, id);
  return row === undefined ? undefined : toRule(row);
};

/** A rule's columns, checked; `except` is the rule being changed. */
const valuesOf = (
  internals: Internals,
  input: PriorityRuleSeed,
  except: string | null
): Record<string, string | number> => {
  const t = internals.texts.priorityRules;
  if (!isFactField(input.field))
    internals.fail(
      "invalid",
      fillText(t.fieldInvalid, { max: LIMITS.field }),
      "field"
    );
  const value = internals.text(input.value, LIMITS.value, "value", t.valueLong);
  if (value === "") internals.fail("invalid", t.valueRequired, "value");
  const { points } = input;
  if (!Number.isSafeInteger(points) || Math.abs(points) > LIMITS.points)
    internals.fail(
      "invalid",
      fillText(t.points, { max: LIMITS.points }),
      "points"
    );
  const description = internals.text(
    input.description,
    LIMITS.description,
    "description",
    t.descriptionLong
  );
  const active = input.active ?? true;
  if (typeof active !== "boolean")
    internals.fail("invalid", t.active, "active");
  const ruleKey = `${input.field}:${uniqueKey(value)}`;
  const other = internals.get<{ id: string }>(
    "SELECT id FROM sla_priority_rule WHERE rule_key = ? AND deleted_at IS NULL AND id <> ?",
    ruleKey,
    except ?? ""
  );
  if (other !== undefined)
    internals.fail(
      "duplicate",
      fillText(t.duplicate, { field: input.field, value }),
      "value",
      { ruleId: other.id }
    );
  return {
    field: input.field,
    value,
    rule_key: ruleKey,
    points,
    description,
    active: active ? 1 : 0,
  };
};

/** Adds a rule (no `id`) or changes one (its `id` and the `version` the user saw). */
const savePriorityRule = (
  internals: Internals,
  input: PriorityRuleInput
): PriorityRule =>
  internals.data.transaction(() => {
    const t = internals.texts.priorityRules;
    const id = input.id ?? null;
    if (id === null) {
      const row = internals.stores.priorityRule.insert(
        valuesOf(internals, input, null)
      );
      return findRule(internals, row.id as string) as PriorityRule;
    }
    if (findRule(internals, id) === undefined)
      internals.fail("notFound", t.notFound, "id");
    if (!Number.isSafeInteger(input.version))
      internals.fail("invalid", t.versionMissing, "version");
    internals.stores.priorityRule.update(
      id,
      input.version as number,
      valuesOf(internals, input, id)
    );
    return findRule(internals, id) as PriorityRule;
  });

/** Removes a rule (soft delete: it comes back with the journal's undo). */
const removePriorityRule = (
  internals: Internals,
  id: PriorityRuleId,
  version: number
): void =>
  internals.data.transaction(() => {
    if (findRule(internals, id) === undefined)
      internals.fail("notFound", internals.texts.priorityRules.notFound, "id");
    internals.stores.priorityRule.remove(id, version);
  });

/** The live rules in the order they were added; the inactive ones with `includeInactive`. */
const listPriorityRules = (
  internals: Internals,
  options: { includeInactive?: boolean } = {}
): PriorityRule[] =>
  internals
    .all<PriorityRuleRow>(
      `${RULE_SELECT}${options.includeInactive === true ? "" : " AND active = 1"}
       ORDER BY created_at, id`
    )
    .map(toRule);

/**
 * A sector package's rules (`priorityRules`): each one whose condition has no live rule yet is
 * added, the others are left as the user has them, so installing twice adds nothing. Returns the
 * rules added.
 */
const installPriorityRules = (
  internals: Internals,
  seeds: readonly PriorityRuleSeed[]
): PriorityRule[] =>
  internals.data.transaction(() => {
    if (!Array.isArray(seeds))
      internals.fail(
        "invalid",
        internals.texts.priorityRules.installInvalid,
        "rules"
      );
    if (seeds.length > LIMITS.install)
      internals.fail(
        "invalid",
        fillText(internals.texts.priorityRules.installTooMany, {
          max: LIMITS.install,
        }),
        "rules"
      );
    const added: PriorityRule[] = [];
    for (const seed of seeds) {
      const value = typeof seed.value === "string" ? seed.value.trim() : "";
      const exists = internals.get(
        "SELECT 1 FROM sla_priority_rule WHERE rule_key = ? AND deleted_at IS NULL",
        `${String(seed.field)}:${uniqueKey(value)}`
      );
      if (exists !== undefined) continue;
      const row = internals.stores.priorityRule.insert(
        valuesOf(internals, seed, null)
      );
      added.push(findRule(internals, row.id as string) as PriorityRule);
    }
    return added;
  });

/** One request's priority over the given rules, its input checked. */
const scoreOne = (
  internals: Internals,
  rules: readonly PriorityRule[],
  input: PriorityInput
): PriorityScore => {
  const t = internals.texts.priority;
  const { facts } = input;
  if (!isPriorityFacts(facts))
    internals.fail("invalid", t.factsInvalid, "facts");
  if (!isInstant(input.receivedAt))
    internals.fail("invalid", t.receivedInvalid, "receivedAt");
  const at = input.at ?? internals.data.now();
  if (!isInstant(at)) internals.fail("invalid", t.atInvalid, "at");
  const override =
    input.override === undefined || input.override === null
      ? null
      : checkGradeOverride(input.override, internals.texts);
  return scorePriority({
    rules,
    facts,
    receivedAt: input.receivedAt,
    at,
    thresholds: internals.thresholds,
    override,
  });
};

/** A request's priority on the live rules: score, grade and breakdown (`request.priority.explain`). */
const scoreRequest = (
  internals: Internals,
  input: PriorityInput
): PriorityScore => scoreOne(internals, listPriorityRules(internals), input);

/**
 * Many requests' priorities on the live rules read once (the queue's refresh: at opening and
 * every hour, into the engine's derived `service_request_priority`), in the order given.
 */
const scoreRequests = (
  internals: Internals,
  inputs: readonly PriorityBatchInput[]
): { key: string; priority: PriorityScore }[] => {
  const t = internals.texts.priority;
  if (!Array.isArray(inputs))
    internals.fail("invalid", t.batchInvalid, "inputs");
  if (inputs.length > LIMITS.requests)
    internals.fail(
      "invalid",
      fillText(t.batchTooMany, { max: LIMITS.requests }),
      "inputs"
    );
  const seen = new Set<string>();
  for (const input of inputs) {
    if (typeof input?.key !== "string" || input.key === "")
      internals.fail("invalid", t.keyInvalid, "inputs");
    if (seen.has(input.key))
      internals.fail(
        "invalid",
        fillText(t.keyDuplicate, { key: input.key }),
        "inputs"
      );
    seen.add(input.key);
  }
  const rules = listPriorityRules(internals);
  return inputs.map((input) => ({
    key: input.key,
    priority: scoreOne(internals, rules, input),
  }));
};

export {
  installPriorityRules,
  listPriorityRules,
  removePriorityRule,
  savePriorityRule,
  scoreRequest,
  scoreRequests,
};
