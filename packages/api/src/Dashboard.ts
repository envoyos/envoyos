/**
 * The personal summary excludes operator records and session proofs.
 * @stability unstable
 * @since 0.0.1
 */
import { connection } from "@envoyos/protocol/ai/Connections"
import { Application } from "@envoyos/protocol/Application"
import { recoverySummary } from "@envoyos/protocol/Recovery"
import { capability } from "@envoyos/sdk/Capability"
import { Desktop } from "@envoyos/sdk/Desktop"
import { GuestId, InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { Snapshot, WidgetInput } from "@envoyos/sdk/Widgets"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import {
  AccessAudit,
  AccessCredential,
  AccessDevice,
  AccessGuest,
  AccessPage,
  AccessSession,
  AccessShare
} from "./Access.ts"
import { SystemBootstrap } from "./Bootstrap.ts"
import { operationErrors, uuid } from "./Contract.ts"
import { Installed } from "./Installations.ts"
import { FreshSignIn, MemberSession, OwnerSession } from "./Security.ts"

/**
 * An owner change to a share or guest access, checked against the current revision where it narrows access.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccessChange = Schema.Union([
  Schema.Struct({ action: Schema.Literals(["reset", "cancel", "revoke", "unpublish"]) }),
  Schema.Struct({ action: Schema.Literals(["confirm", "disable"]), guestId: GuestId }),
  Schema.Struct({ action: Schema.Literal("narrow"), revision: Schema.Int, actions: Schema.Array(capability) })
])

const text = Schema.String
const link = Schema.Struct({
  id: text,
  name: text,
  host: text,
  icon: Schema.optionalKey(text),
  desktop: Schema.optionalKey(Desktop),
  installation: Schema.optionalKey(InstallationId),
  revision: Schema.optionalKey(Schema.Int),
  origin: Schema.optionalKey(text)
})
const item = Schema.Struct({ id: text, app: text, title: text, updated: Schema.Int, status: text })
const accessCursor = { before: Schema.optionalKey(uuid) }

/**
 * One application's storage use for the owner. Bytes are byte counts: `bytes` is stored, `reserved` is held for
 * pending uploads, `limit` is the quota and `retained` is deleted content not yet reclaimed. `principals` splits
 * stored and reserved bytes between the owner and each anonymous uploader.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const StorageAllocation = Schema.Struct({
  id: text,
  app: text,
  objects: Schema.Int,
  bytes: Schema.Int,
  reserved: Schema.Int,
  limit: Schema.Int,
  retained: Schema.Int,
  principals: Schema.Array(Schema.Struct({ principal: text, used: Schema.Int, reserved: Schema.Int }))
})

/**
 * A pending upload reservation (`Transfer`) or the last attempt of a processing job (`Processing`). `app` is the
 * application's slug and `scope` its installation ID. Times are Unix milliseconds. A job's `bytes` are its units.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const UploadActivity = Schema.Union([
  Schema.Struct({
    section: Schema.Literal("Transfer"),
    id: text,
    app: text,
    scope: text,
    bytes: Schema.Int,
    state: text,
    name: text,
    created: Schema.Int,
    expires: Schema.Int
  }),
  Schema.Struct({
    section: Schema.Literal("Processing"),
    id: text,
    app: text,
    scope: text,
    bytes: Schema.Int,
    state: text,
    kind: text,
    name: text,
    implementation: text,
    attempts: Schema.Int,
    version: Schema.Int,
    consent: Schema.Boolean,
    updated: Schema.Int
  })
])

// Cursors are opaque to clients. The server checks their shape so a malformed one is a 400.
const storageCursor = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9._:-]{1,128}$/))
const uploadsCursor = Schema.String.check(Schema.isPattern(/^[0-9]{1,16}\.[0-9a-f-]{36}$/))
const page = <S extends Schema.Top>(item: S) => Schema.Struct({ items: Schema.Array(item), next: Schema.NullOr(text) })

/**
 * The reads the Console shell makes on every page, answered with the Console bootstrap so the shell starts without
 * requests of its own. Each field is what its endpoint returns: the unread inbox count, the owner's AI provider keys
 * without their secrets, the registered applications and the installations.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class ConsoleShell extends Schema.Opaque<ConsoleShell>()(Schema.Struct({
  unread: Schema.Int,
  providers: Schema.Array(connection),
  applications: Schema.Array(Application),
  installations: Schema.Array(Installed)
})) {}

/**
 * Startup state for Home and Console, with the Console shell's first reads on the Console surface.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class DashboardBootstrap extends Schema.Opaque<DashboardBootstrap>()(
  Schema.Struct({ ...SystemBootstrap.fields, shell: Schema.optionalKey(ConsoleShell) })
) {}

/**
 * The overview's workspace summary in one read. `spend` is the AI spend of the last 30 UTC days in microdollars and
 * `backups` the backup service's readings. A source the server could not read is `null`, so it fails only its own
 * card.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const OverviewSummary = Schema.Struct({
  spend: Schema.NullOr(Schema.Number),
  backups: Schema.NullOr(recoverySummary)
})

/**
 * Startup state for Home and Console. A guest may read the Home surface and only the owner the Console surface.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const dashboardBootstrap = HttpApiGroup.make("dashboardBootstrap").add(
  HttpApiEndpoint.get("bootstrap", "/system/bootstrap/:surface", {
    params: { surface: Schema.Literals(["home", "console"]) },
    success: DashboardBootstrap,
    error: operationErrors
  }).annotate(OpenApi.Summary, "Read startup state for Home or Console")
).middleware(MemberSession)

/**
 * Fixed projections only. Each inventory field is selected explicitly by the server.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const dashboard = HttpApiGroup.make("dashboard").add(
  HttpApiEndpoint.post("widget", "/system/home/widget", {
    payload: Schema.Struct({ installation: InstallationId, revision: Schema.Int, key: uuid, input: WidgetInput }),
    success: Schema.NullOr(Snapshot),
    error: operationErrors
  }).annotate(OpenApi.Summary, "Render a Home widget snapshot"),
  HttpApiEndpoint.get("home", "/system/home", {
    error: operationErrors,
    success: Schema.Struct({
      apps: Schema.Array(link),
      inbox: Schema.Array(item),
      runs: Schema.Array(item),
      approvals: Schema.Array(item),
      machines: Schema.Array(
        Schema.Struct({ id: text, name: text, heartbeat: Schema.NullOr(Schema.Int), draining: Schema.Boolean })
      )
    })
  }).annotate(OpenApi.Summary, "Read the owner's Home summary"),
  HttpApiEndpoint.get("overviewSummary", "/system/overview/summary", {
    success: OverviewSummary,
    error: operationErrors
  }).annotate(OpenApi.Summary, "Read the Console overview's AI spend and backup readings"),
  HttpApiEndpoint.get("runOrigin", "/system/runs/:id/origin", {
    params: { id: RunId },
    success: Schema.Array(Schema.Struct({ id: RunId, trace: Schema.NullOr(text) })),
    error: operationErrors
  }).annotate(OpenApi.Summary, "Read the trace that started a run"),
  HttpApiEndpoint.get("storage", "/system/storage/allocations", {
    query: { before: Schema.optionalKey(storageCursor) },
    error: operationErrors,
    success: page(StorageAllocation)
  }).annotate(OpenApi.Summary, "List storage use by application, 100 per page"),
  HttpApiEndpoint.get("uploads", "/system/storage/uploads", {
    query: { before: Schema.optionalKey(uploadsCursor) },
    error: operationErrors,
    success: page(UploadActivity)
  }).annotate(OpenApi.Summary, "List pending uploads and processing jobs, newest first, 100 per page"),
  HttpApiEndpoint.get("storagePlacement", "/system/storage/placement", {
    error: operationErrors,
    success: Schema.Struct({
      enabled: Schema.Boolean,
      attached: Schema.Boolean,
      destination: text,
      state: Schema.Literals(["ready", "moving", "failed"]),
      revision: uuid,
      reason: Schema.NullOr(text),
      pending: Schema.Int,
      retained: Schema.Int,
      until: Schema.NullOr(Schema.Int),
      files: Schema.Array(Schema.Struct({ location: text, files: Schema.Int, bytes: Schema.Int }))
    })
  }).annotate(OpenApi.Summary, "Read where files are stored"),
  HttpApiEndpoint.post("moveStorage", "/system/storage/placement", {
    error: operationErrors,
    payload: Schema.Struct({
      destination: Schema.Literals(["local", "primary", "release"]),
      revision: uuid
    }),
    success: Schema.Struct({ ok: Schema.Boolean })
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Move file storage to another destination"),
  HttpApiEndpoint.post("changeAccess", "/system/access/:id", {
    params: { id: uuid },
    error: operationErrors,
    payload: AccessChange,
    success: Schema.Struct({ id: uuid })
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Change a share or guest access"),
  HttpApiEndpoint.get("accessSessions", "/system/access/sessions", {
    query: accessCursor,
    success: AccessPage(AccessSession),
    error: operationErrors
  }).annotate(OpenApi.Summary, "List the owner's signed-in sessions"),
  HttpApiEndpoint.get("accessDevices", "/system/access/devices", {
    query: accessCursor,
    success: AccessPage(AccessDevice),
    error: operationErrors
  }).annotate(OpenApi.Summary, "List the owner's paired devices"),
  HttpApiEndpoint.get("accessGuests", "/system/access/guests", {
    query: accessCursor,
    success: AccessPage(AccessGuest),
    error: operationErrors
  }).annotate(OpenApi.Summary, "List guest invitations"),
  HttpApiEndpoint.get("accessCredentials", "/system/access/credentials", {
    query: accessCursor,
    success: AccessPage(AccessCredential),
    error: operationErrors
  }).annotate(OpenApi.Summary, "List saved credentials without their values"),
  HttpApiEndpoint.get("accessShares", "/system/access/shares", {
    query: accessCursor,
    success: AccessPage(AccessShare),
    error: operationErrors
  }).annotate(OpenApi.Summary, "List share grants"),
  HttpApiEndpoint.get("accessAudit", "/system/access/audit", {
    query: accessCursor,
    success: AccessPage(AccessAudit),
    error: operationErrors
  }).annotate(OpenApi.Summary, "List identity audit records")
).middleware(OwnerSession)
