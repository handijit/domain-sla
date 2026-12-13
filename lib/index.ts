// The pure entry: the closed lists, the sentences and the error, and the priority score itself
// (rule match, waiting points, grade, override check, queue order). It loads in Electron's main
// process, the data process, a renderer and Node alike; `@handijitcom/data` folds the texts the
// rules match and gives the error class.
export {
  DEFAULT_GRADE_THRESHOLDS,
  LIMITS,
  PRIORITY_GRADES,
  WAITING,
} from "./shared/constants";
export {
  isSlaError,
  reviveSlaError,
  SLA_REFUSAL_CODES,
  SlaError,
  slaError,
} from "./shared/errors";
export type { SlaErrorCode, SlaRefusal } from "./shared/errors";
export { SLA_METHODS, SLA_WRITES } from "./shared/methods";
export type { SlaMethod } from "./shared/methods";
export {
  checkGradeOverride,
  comparePriority,
  gradeOf,
  isFactField,
  isGradeThresholds,
  isPriorityFacts,
  isPriorityGrade,
  matchPriorityRules,
  scorePriority,
  waitingPoints,
} from "./shared/priority";
export type { QueueEntry, ScoreOptions } from "./shared/priority";
export { fillText, mergeSlaTexts, SLA_TEXTS } from "./shared/texts";
export type { SlaTextOverrides, SlaTexts } from "./shared/texts";
export type { PriorityRuleId } from "./types/ids";
export type * from "./types/inputs";
export type * from "./types/model";
