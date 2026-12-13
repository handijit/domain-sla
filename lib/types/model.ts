import type { PRIORITY_GRADES } from "../shared/constants";
import type { PriorityRuleId } from "./ids";

/** A priority grade, most urgent first. */
type PriorityGrade = (typeof PRIORITY_GRADES)[number];

/** The lowest score of `urgent`, `high` and `normal`; below `normal` is `low`. */
type GradeThresholds = {
  readonly urgent: number;
  readonly high: number;
  readonly normal: number;
};

/** A value a request offers the priority rules: a field, a triage answer, a flag. */
type FactValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly (string | number | boolean)[];

/**
 * What a request offers the priority rules, by field name (`channel`, `work_type`,
 * `triage.heating_out`, `contracted`): the engine flattens its request and its triage answers
 * into it.
 */
type PriorityFacts = Readonly<Record<string, FactValue>>;

/** A priority rule (öncelik kuralı): when `field` is `value`, add `points`. */
type PriorityRule = {
  readonly id: PriorityRuleId;
  readonly version: number;
  /** The condition's field (koşul alanı). */
  readonly field: string;
  /** The condition's value (koşul değeri), compared without regard to case or Turkish letters. */
  readonly value: string;
  /** The points it adds (puan), negative to lower a request. */
  readonly points: number;
  /** What the rule is for (açıklama), shown in the breakdown. */
  readonly description: string;
  /** Whether it counts; an inactive rule stays listed. */
  readonly active: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
};

/** A rule as the score reads it: the stored rule or a program's own list. */
type PriorityRuleLike = Pick<
  PriorityRule,
  "id" | "field" | "value" | "points" | "description" | "active"
>;

/** One matched rule in a score's breakdown. */
type PriorityRuleHit = {
  readonly ruleId: string;
  readonly field: string;
  readonly value: string;
  readonly points: number;
  readonly description: string;
};

/** Where a score comes from (puan dökümü): what `breakdown_json` holds. */
type PriorityBreakdown = {
  /** The matched rules, in rule order. */
  readonly rules: readonly PriorityRuleHit[];
  /** Their points together. */
  readonly rulePoints: number;
  /** Whole hours since the request came in. */
  readonly waitingHours: number;
  /** One per hour, at most 48 (bekleme puanı). */
  readonly waitingPoints: number;
};

/** A request's priority: its score, its grade and where both come from. */
type PriorityScore = {
  /** Rule points plus waiting points. */
  readonly score: number;
  /** The grade the queue shows: the override when there is one, else the computed one. */
  readonly grade: PriorityGrade;
  /** The grade the score gives. */
  readonly computedGrade: PriorityGrade;
  /** Whether a user set the grade (with a reason). */
  readonly overridden: boolean;
  /** The user's reason, `""` without an override. */
  readonly overrideReason: string;
  readonly breakdown: PriorityBreakdown;
  /** The instant it was computed for. */
  readonly computedAt: string;
};

/** A user's grade over the computed one: the grade and the reason it needs. */
type GradeOverride = { readonly grade: PriorityGrade; readonly reason: string };

export type {
  FactValue,
  GradeOverride,
  GradeThresholds,
  PriorityBreakdown,
  PriorityFacts,
  PriorityGrade,
  PriorityRule,
  PriorityRuleHit,
  PriorityRuleLike,
  PriorityScore,
};
