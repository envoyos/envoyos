/**
 * The Console's startup reads and overview summary. They live apart from `Dashboard.ts` so Home, which imports the
 * dashboard group, does not download the application, installation and recovery schemas.
 * @stability unstable
 * @since 0.0.1
 */
import { Connection } from "@envoyos/protocol/ai/Connections"
import { Application } from "@envoyos/protocol/Application"
import { RecoverySummary } from "@envoyos/protocol/Recovery"
import { TimeWindow, Trends } from "@envoyos/protocol/Telemetry"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { SystemBootstrap } from "./Bootstrap.ts"
import { operationErrors } from "./Contract.ts"
import { HomeSummary } from "./Dashboard.ts"
import { Installed } from "./Installations.ts"
import { MemberSession, OwnerSession } from "./Security.ts"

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
  providers: Schema.Array(Connection),
  applications: Schema.Array(Application),
  installations: Schema.Array(Installed)
})) {}

/**
 * Startup state for Home and Console, with the first reads of the surface: the Console shell's, or the desktop's on
 * the owner's Home.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export class DashboardBootstrap extends Schema.Opaque<DashboardBootstrap>()(
  Schema.Struct({
    ...SystemBootstrap.fields,
    desktop: Schema.optionalKey(HomeSummary),
    shell: Schema.optionalKey(ConsoleShell)
  })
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
  backups: Schema.NullOr(RecoverySummary)
})

/**
 * Startup state for Home and Console. A guest may read the Home surface and only the owner the Console surface.
 * @stability unstable
 * @category groups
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
 * The Console overview's reads: AI spend with the backup readings, and the server's recent history.
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const overview = HttpApiGroup.make("overview").add(
  HttpApiEndpoint.get("summary", "/system/overview/summary", {
    success: OverviewSummary,
    error: operationErrors
  }).annotate(OpenApi.Summary, "Read the Console overview's AI spend and backup readings"),
  HttpApiEndpoint.get("trends", "/system/overview/trends", {
    query: { since: Schema.optionalKey(TimeWindow) },
    success: Trends,
    error: operationErrors
  }).annotate(OpenApi.Summary, "Read recent server readings for the Console overview")
).middleware(OwnerSession)
