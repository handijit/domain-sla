import { isServiceError, ServiceError } from "@handijitcom/data";
import type {
  JsonValue,
  ServiceErrorOptions,
  ServiceFailure,
} from "@handijitcom/data";

/**
 * Why an operation was refused, in the refusal codes every package shares (ORTAK §10):
 *
 * - `INVALID`: an input to correct (`fields` names the field and what to do).
 * - `NOT_FOUND`: the priority rule does not exist (any more).
 * - `CONFLICT`: another live rule holds the same condition (`details.ruleId` names it).
 *
 * `details.reason` names the refusal (`SlaRefusal`). A stale `version` is data's
 * `VERSION_CONFLICT`, as the store raises it.
 */
type SlaErrorCode = "INVALID" | "NOT_FOUND" | "CONFLICT";

/** The code of each refusal (`details.reason`). */
const SLA_REFUSAL_CODES = Object.freeze({
  invalid: "INVALID",
  notFound: "NOT_FOUND",
  duplicate: "CONFLICT",
} as const satisfies Record<string, SlaErrorCode>);

/** The refusal behind an error, in its `details.reason`. */
type SlaRefusal = keyof typeof SLA_REFUSAL_CODES;

/**
 * A refusal with a sentence for the user (`message`, Turkish by default, from the program's
 * texts), a `code` (ORTAK §10), the field to correct (`fields`) and what the screen needs
 * (`details`, with `reason`): `@handijitcom/data`'s `ServiceError`, so the data process's bridge
 * carries it whole. A programmer's mistake (a wrong type of option, an instant that is not one in
 * the pure score) is a `TypeError` instead.
 */
class SlaError extends ServiceError<SlaErrorCode> {
  constructor(
    message: string,
    code: SlaErrorCode,
    options: ServiceErrorOptions = {}
  ) {
    super(message, code, options);
    this.name = "SlaError";
  }
}

/** True for an `SlaError`, also one from another copy of this package or process. */
const isSlaError = (value: unknown): value is SlaError =>
  isServiceError(value, "SlaError");

/** An `SlaError` rebuilt from a failure that crossed a process (data's client). */
const reviveSlaError = (failure: ServiceFailure): SlaError =>
  new SlaError(failure.message, failure.code as SlaErrorCode, {
    fields: failure.fields,
    details: failure.details,
  });

/** The error of a refusal: its sentence, its code, the field to correct and `details.reason`. */
const slaError = (
  reason: SlaRefusal,
  message: string,
  field: string,
  details: Readonly<Record<string, JsonValue>> = {}
): SlaError =>
  new SlaError(message, SLA_REFUSAL_CODES[reason], {
    fields: [{ field, message }],
    details: { reason, ...details },
  });

export { isSlaError, reviveSlaError, SLA_REFUSAL_CODES, SlaError, slaError };
export type { SlaErrorCode, SlaRefusal };
