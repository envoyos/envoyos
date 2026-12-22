/**
 * Evaluate trusted facts at the execution boundary. A preview never conveys authority.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Kinds of principal an execution may run as.
 * @internal
 */
export const Subject = Schema.Literals(["owner", "guest", "installation", "device", "worker", "agent"])

/**
 * Authority a non-owner principal holds for one operation on one resource until it expires.
 * @internal
 */
export const Delegation = Schema.Struct({
  installation: Schema.NonEmptyString,
  subject: Subject,
  principal: Schema.NonEmptyString,
  operation: Schema.NonEmptyString,
  resource: Schema.NonEmptyString,
  destination: Schema.optionalKey(Schema.NonEmptyString),
  expires: Schema.Int,
  revoked: Schema.Boolean
})

/**
 * Trusted facts gathered at the execution boundary for one requested action.
 * @internal
 */
export interface Facts {
  readonly now: number
  readonly installation: string
  readonly active: boolean
  readonly subject: typeof Subject.Type
  readonly principal: string
  readonly operation: string
  readonly resource: string
  readonly destination?: string
  readonly declared: ReadonlyArray<string>
  readonly granted: ReadonlyArray<string>
  readonly denied?: ReadonlyArray<string>
  readonly accessible: boolean
  readonly delegation?: typeof Delegation.Type
  readonly approvalRequired?: boolean
  readonly approved?: boolean
  readonly remaining?: number
}

/**
 * Decides one action from its facts: the first failing check denies, then quota limits and approval apply.
 * @internal
 */
export function evaluate(facts: Facts) {
  const { installation, subject, principal, operation, resource, destination, delegation } = facts
  const deny = (source: string, reason: string) => ({ decision: "deny" as const, source, reason })

  if (!facts.active) return deny("installation", "Installation is inactive")
  if (
    !installation || !principal || !resource.trim() || !Schema.is(Subject)(subject) || !Number.isSafeInteger(facts.now)
  ) return deny("identity", "Incomplete execution context")
  if (facts.denied?.includes(operation)) return deny("policy", "Explicit denial")
  if (!facts.declared.includes(operation)) return deny("manifest", "Operation was not declared")
  if (!facts.granted.includes(operation)) return deny("owner", "Permission has not been granted")
  if (!facts.accessible) return deny("resource", "Resource is unavailable to this principal")
  if (subject !== "owner" || delegation) {
    if (!Schema.is(Delegation)(delegation) || delegation.revoked) {
      return deny("delegation", "Missing or revoked delegation")
    }
    if (delegation.expires <= facts.now) return deny("delegation", "Delegation expired")
    if (
      delegation.installation !== installation || delegation.subject !== subject ||
      delegation.principal !== principal ||
      delegation.operation !== operation || delegation.resource !== resource || delegation.destination !== destination
    ) {
      return deny("delegation", "Delegation does not cover this action")
    }
  }

  if (facts.remaining !== undefined && !(Number.isFinite(facts.remaining) && facts.remaining > 0)) {
    return { decision: "limit" as const, source: "quota", reason: "No remaining allowance" }
  }
  if (facts.approvalRequired && !facts.approved) {
    return { decision: "approval" as const, source: "policy", reason: "Approval required" }
  }

  return { decision: "allow" as const, source: "policy", reason: "Current grants cover this action" }
}
