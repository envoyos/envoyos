/**
 * A user's security log: what happened to their sign-in, sessions and devices, and from where.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { AuditEventId } from "../Ids.ts"

/**
 * What happened.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AuditEventKind = Schema.Literals([
  "signedUp",
  "signedIn",
  "signedOut",
  "signedOutEverywhere",
  "sessionEnded",
  "deviceCreated",
  "deviceRenamed",
  "deviceRevoked",
  "passkeyAdded",
  "passkeyRenamed",
  "passkeyRemoved",
  "accountVerified",
  "accountDeleted"
]).pipe(Schema.annotate({ identifier: "@envoyos/tide-domain/audit/AuditEvent/AuditEventKind" }))

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export type AuditEventKind = typeof AuditEventKind.Type

/**
 * An entry of the log: what happened in words ("Signed in on Chrome on Mac"), the browser or device it came from, and
 * when.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class AuditEvent extends Schema.Class<AuditEvent>("@envoyos/tide-domain/audit/AuditEvent/AuditEvent")({
  id: AuditEventId,
  kind: AuditEventKind,
  summary: Schema.String,
  from: Schema.String,
  at: Schema.DateTimeUtc
}) {}
