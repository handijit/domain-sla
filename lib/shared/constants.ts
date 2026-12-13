// The module's closed lists, defaults and limits. Values are stored as they are written here
// (code identifiers in English); a program shows them through its own words.

/**
 * A request's priority grade, most urgent first: the engine's `service_request` holds the same
 * four in its CHECK (`priority_grade_override`), and the queue sorts by this order.
 */
const PRIORITY_GRADES = Object.freeze([
  "urgent",
  "high",
  "normal",
  "low",
] as const);

/**
 * The lowest score of each grade above `low` (the engine document's priority rule: 80 and above
 * urgent, 50 to 79 high, 20 to 49 normal, below 20 low). A program may pass its own.
 */
const DEFAULT_GRADE_THRESHOLDS = Object.freeze({
  urgent: 80,
  high: 50,
  normal: 20,
});

/** Waiting adds one point per whole hour since the request came in, at most 48 points. */
const WAITING = Object.freeze({ pointsPerHour: 1, maxPoints: 48 });

/** Lengths and ranges the module holds every write to. */
const LIMITS = Object.freeze({
  /** A fact's name (`channel`, `triage.heating_out`). */
  field: 64,
  /** A rule's value. */
  value: 200,
  /** A rule's description. */
  description: 500,
  /** A rule's points, either way. */
  points: 1000,
  /** An override's reason. */
  reason: 500,
  /** Rules installed at once. */
  install: 1000,
  /** Requests scored at once. */
  requests: 1000,
} as const);

export { DEFAULT_GRADE_THRESHOLDS, LIMITS, PRIORITY_GRADES, WAITING };
