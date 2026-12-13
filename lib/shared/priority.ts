import { isInstant, uniqueKey } from "@handijitcom/data";

import type {
  FactValue,
  GradeOverride,
  GradeThresholds,
  PriorityFacts,
  PriorityGrade,
  PriorityRuleHit,
  PriorityRuleLike,
  PriorityScore,
} from "../types/model";
import {
  DEFAULT_GRADE_THRESHOLDS,
  LIMITS,
  PRIORITY_GRADES,
  WAITING,
} from "./constants";
import { slaError } from "./errors";
import { fillText, mergeSlaTexts } from "./texts";
import type { SlaTextOverrides } from "./texts";

const HOUR_MS = 3_600_000;

/** A fact's name: lower-case words joined by dots (`channel`, `triage.heating_out`). */
const isFactField = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= LIMITS.field &&
  /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/.test(value);

/** Whether a value is one of the grades. */
const isPriorityGrade = (value: unknown): value is PriorityGrade =>
  (PRIORITY_GRADES as readonly unknown[]).includes(value);

// The words a yes-or-no fact matches, so a rule written "evet" or "true" matches a checked box.
const TRUE_KEYS = ["TRUE", "1", "EVET"];
const FALSE_KEYS = ["FALSE", "0", "HAYIR"];

/**
 * The keys one fact offers: a boolean its words, a finite number its digits, a text itself,
 * folded, a list its items' keys. Anything else (an object a triage form should not hold) offers
 * none.
 */
const keysOf = (fact: unknown): string[] => {
  if (typeof fact === "boolean") return fact ? TRUE_KEYS : FALSE_KEYS;
  if (typeof fact === "number")
    return Number.isFinite(fact) ? [String(fact)] : [];
  if (typeof fact === "string") return [uniqueKey(fact)];
  return Array.isArray(fact)
    ? fact.flatMap((item: unknown) => keysOf(item))
    : [];
};

/** Whether a value is one a fact may hold: a text, a number, a yes or no, a list of those, none. */
const isFactValue = (value: unknown): value is FactValue =>
  value === null ||
  value === undefined ||
  typeof value === "string" ||
  (typeof value === "number" && Number.isFinite(value)) ||
  typeof value === "boolean" ||
  (Array.isArray(value) &&
    value.every(
      (item: unknown) =>
        typeof item === "string" ||
        (typeof item === "number" && Number.isFinite(item)) ||
        typeof item === "boolean"
    ));

/** Whether a value is a request's facts: a plain object of fact values by field name. */
const isPriorityFacts = (value: unknown): value is PriorityFacts =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(isFactValue);

// A rule's folded value, kept per rule object while its value stays the same: the queue's refresh
// scores a thousand requests on the same rules.
const ruleKeys = new WeakMap<object, { value: string; key: string }>();
const ruleKeyOf = (rule: PriorityRuleLike): string => {
  const known = ruleKeys.get(rule);
  if (known !== undefined && known.value === rule.value) return known.key;
  const key = uniqueKey(rule.value);
  ruleKeys.set(rule, { value: rule.value, key });
  return key;
};

/**
 * The rules a request's facts match, in rule order: an active rule whose field the facts give
 * with the rule's value, compared without regard to case, Turkish letters or runs of space
 * (`"Isınma yok"` matches `"ISINMA YOK"`); a list matches when any item does.
 */
const matchPriorityRules = (
  rules: readonly PriorityRuleLike[],
  facts: PriorityFacts
): PriorityRuleHit[] => {
  const factKeys = new Map<string, ReadonlySet<string>>();
  const keysFor = (field: string): ReadonlySet<string> => {
    let keys = factKeys.get(field);
    if (keys === undefined) {
      keys = new Set(keysOf(facts[field]));
      factKeys.set(field, keys);
    }
    return keys;
  };
  return rules
    .filter(
      (rule) =>
        rule.active &&
        Object.hasOwn(facts, rule.field) &&
        keysFor(rule.field).has(ruleKeyOf(rule))
    )
    .map((rule) => ({
      ruleId: rule.id,
      field: rule.field,
      value: rule.value,
      points: rule.points,
      description: rule.description,
    }));
};

/**
 * Waiting's share of the score: one point per whole hour from `receivedAt` to `at` (instants),
 * at most 48; nothing before an hour has passed, nor for a request dated ahead.
 */
const waitingPoints = (
  receivedAt: string,
  at: string
): { hours: number; points: number } => {
  const hours = Math.max(
    0,
    Math.floor((Date.parse(at) - Date.parse(receivedAt)) / HOUR_MS)
  );
  return {
    hours,
    points: Math.min(hours * WAITING.pointsPerHour, WAITING.maxPoints),
  };
};

/** Whether thresholds are whole numbers that fall: urgent above high above normal. */
const isGradeThresholds = (value: unknown): value is GradeThresholds => {
  if (typeof value !== "object" || value === null) return false;
  const { urgent, high, normal } = value as Record<string, unknown>;
  return (
    Number.isSafeInteger(urgent) &&
    Number.isSafeInteger(high) &&
    Number.isSafeInteger(normal) &&
    (urgent as number) > (high as number) &&
    (high as number) > (normal as number)
  );
};

/** The grade a score gives: at or above a grade's threshold is that grade; below normal is low. */
const gradeOf = (
  score: number,
  thresholds: GradeThresholds = DEFAULT_GRADE_THRESHOLDS
): PriorityGrade =>
  score >= thresholds.urgent
    ? "urgent"
    : score >= thresholds.high
      ? "high"
      : score >= thresholds.normal
        ? "normal"
        : "low";

/**
 * Refuses a grade override the queue may not keep: an unknown grade, or one without a reason
 * (the engine's `CHECK (priority_grade_override IS NULL OR priority_override_reason <> '')`).
 * Returns the override with its reason trimmed.
 */
const checkGradeOverride = (
  override: GradeOverride,
  texts?: SlaTextOverrides
): GradeOverride => {
  const t = mergeSlaTexts(texts).priority;
  const fail = (message: string, field: string): never => {
    throw slaError("invalid", message, field);
  };
  if (!isPriorityGrade(override.grade)) fail(t.gradeUnknown, "grade");
  const reason =
    typeof override.reason === "string" ? override.reason.trim() : "";
  if (reason === "") fail(t.reasonRequired, "reason");
  if (reason.length > LIMITS.reason)
    fail(fillText(t.reasonLong, { max: LIMITS.reason }), "reason");
  return { grade: override.grade, reason };
};

/** What `scorePriority` reads. */
type ScoreOptions = {
  rules: readonly PriorityRuleLike[];
  facts: PriorityFacts;
  /** When the request came in. */
  receivedAt: string;
  /** The moment to score at. */
  at: string;
  thresholds?: GradeThresholds;
  /** The user's grade; it replaces the computed one in `grade`, the score stays. */
  override?: GradeOverride | null;
};

/**
 * A request's priority (öncelik puanı): the points of the rules its facts match plus one per
 * whole hour waited, at most 48; the grade from the thresholds, or the user's override; and the
 * breakdown that explains it. A programmer's mistake (an instant that is not one, thresholds
 * that do not fall) is a `TypeError`.
 */
const scorePriority = ({
  rules,
  facts,
  receivedAt,
  at,
  thresholds = DEFAULT_GRADE_THRESHOLDS,
  override = null,
}: ScoreOptions): PriorityScore => {
  if (!isInstant(receivedAt) || !isInstant(at))
    throw new TypeError(
      "scorePriority: receivedAt and at must be ISO 8601 UTC instants"
    );
  if (!isGradeThresholds(thresholds))
    throw new TypeError(
      "scorePriority: thresholds must be whole numbers with urgent > high > normal"
    );
  if (override !== null && !isPriorityGrade(override.grade))
    throw new TypeError(
      `scorePriority: unknown grade override "${String(override.grade)}"`
    );
  const hits = matchPriorityRules(rules, facts);
  const rulePoints = hits.reduce((sum, hit) => sum + hit.points, 0);
  const waiting = waitingPoints(receivedAt, at);
  const score = rulePoints + waiting.points;
  const computedGrade = gradeOf(score, thresholds);
  return {
    score,
    grade: override?.grade ?? computedGrade,
    computedGrade,
    overridden: override !== null,
    overrideReason: override?.reason ?? "",
    breakdown: {
      rules: hits,
      rulePoints,
      waitingHours: waiting.hours,
      waitingPoints: waiting.points,
    },
    computedAt: at,
  };
};

/** What the queue's order reads of a request. */
type QueueEntry = {
  readonly grade: PriorityGrade;
  readonly score: number;
  readonly receivedAt: string;
};

/**
 * The queue's order: the more urgent grade first, then the higher score, then the one that came
 * in first. For `Array.prototype.sort`.
 */
const comparePriority = (a: QueueEntry, b: QueueEntry): number =>
  PRIORITY_GRADES.indexOf(a.grade) - PRIORITY_GRADES.indexOf(b.grade) ||
  b.score - a.score ||
  (a.receivedAt < b.receivedAt ? -1 : a.receivedAt > b.receivedAt ? 1 : 0);

export {
  checkGradeOverride,
  isPriorityFacts,
  comparePriority,
  gradeOf,
  isFactField,
  isGradeThresholds,
  isPriorityGrade,
  matchPriorityRules,
  scorePriority,
  waitingPoints,
};
export type { QueueEntry, ScoreOptions };
