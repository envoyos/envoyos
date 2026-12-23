/**
 * The `dashboard` group: the home widgets, the overview summary, run origins, storage and access lists. Reads answer from the world through `dashboardFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import { accessPageSize } from "@envoyos/api/Access"
import type { dashboard } from "@envoyos/api/Dashboard"
import type { overview } from "@envoyos/api/Overview"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Invalid, Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { thirtyDayUsage } from "../../features/intelligence/model/spend.ts"
import { changeAccess } from "../actions/access.ts"
import { moveStorage } from "../actions/data.ts"
import { listedUploads } from "../world/data.ts"
import type { World } from "../world/World.ts"
import { cursorPage } from "./cursorPage.ts"

const world = Store.read<World>()

const byId = (record: { readonly id: string }) => record.id

const accessPage = <A extends { readonly id: string }>(items: ReadonlyArray<A>, before?: string) =>
  cursorPage(items, before, accessPageSize, byId)

// As the server does, a cursor that names no row fails `Invalid` rather than restarting the list.
const accessRead = <A extends { readonly id: string }>(items: ReadonlyArray<A>, before: string | undefined) =>
  before !== undefined && !items.some((item) => item.id === before)
    ? Effect.fail(new Invalid({ field: "before" }))
    : Effect.succeed(accessPage(items, before))

// Upload activity pages on `<time>.<id>`: a transfer's creation or a job's last attempt.
const uploadCursor = (upload: World["data"]["uploads"][number]) =>
  (upload.section === "Transfer" ? upload.created : upload.updated) + "." + upload.id

/**
 * What each simulated read of `dashboard` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const dashboardFixtures = {
  dashboard: {
    // Domain A: platform, settings and overview
    // Inbox, runs and approvals belong to domain B's slices, which fill them in.
    home: (world) => ({
      apps: world.platform.installed.filter((app) => app.web && app.status === "active").map((app) => ({
        id: app.slug,
        name: app.name,
        host: new URL(app.origin).host,
        installation: app.id,
        revision: app.revision,
        origin: app.origin
      })),
      inbox: [],
      runs: [],
      approvals: [],
      machines: world.platform.machines.filter((machine) => !machine.revoked).map((machine) => ({
        id: machine.id,
        name: machine.label,
        heartbeat: machine.heartbeat,
        draining: machine.draining
      }))
    }),
    // Domain B: execution, activity, access and data
    storage: (world) => cursorPage(world.data.allocations, undefined, 100, byId),
    uploads: (world) => cursorPage(listedUploads(world.data), undefined, 100, uploadCursor),
    storagePlacement: (world) => world.data.placement,
    accessSessions: (world) => accessPage(world.access.sessions),
    accessDevices: (world) => accessPage(world.access.devices),
    accessGuests: (world) => accessPage(world.access.guests),
    accessCredentials: (world) => accessPage(world.access.credentials),
    accessShares: (world) => accessPage(world.access.shares),
    accessAudit: (world) => accessPage(world.access.audit)
  },
  overview: {
    summary: (world) => ({
      spend: thirtyDayUsage(world.intelligence.costs).spend,
      backups: world.data.recovery
    })
  }
} satisfies Testing.Fixtures<typeof dashboard | typeof overview, World>

/**
 * The `dashboard` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const dashboardGroup = HttpApiBuilder.group(EnvoyosApi, "dashboard", (handlers) =>
  handlers.handleAll({
    // Domain A: platform, settings and overview
    // Console renders no Home widgets. Home's preview answers this with its own snapshots.
    widget: () => Effect.succeed(null),
    home: () => Effect.map(world, dashboardFixtures.dashboard.home),

    // Domain B: execution, activity, access and data
    // The trace that started a run is the one its id spells, as the event stream records it.
    runOrigin: Effect.fnUntraced(function*({ params }) {
      const run = (yield* world).execution.runs.find((candidate) => candidate.id === params.id)
      if (!run) return yield* new Missing({})

      return [{ id: run.id, trace: run.id.replaceAll("-", "") }]
    }),
    storage: Effect.fnUntraced(function*({ query }) {
      return cursorPage((yield* world).data.allocations, query.before, 100, byId)
    }),
    uploads: Effect.fnUntraced(function*({ query }) {
      return cursorPage(listedUploads((yield* world).data), query.before, 100, uploadCursor)
    }),
    storagePlacement: () => Effect.map(world, dashboardFixtures.dashboard.storagePlacement),
    moveStorage: Effect.fnUntraced(function*({ payload }) {
      yield* Store.act(moveStorage, payload.destination, payload.revision)

      return { ok: true }
    }),
    changeAccess: Effect.fnUntraced(function*({ params, payload }) {
      yield* Store.act(changeAccess, params.id, payload)

      return { id: params.id }
    }),
    accessSessions: Effect.fnUntraced(function*({ query }) {
      return yield* accessRead((yield* world).access.sessions, query.before)
    }),
    accessDevices: Effect.fnUntraced(function*({ query }) {
      return yield* accessRead((yield* world).access.devices, query.before)
    }),
    accessGuests: Effect.fnUntraced(function*({ query }) {
      return yield* accessRead((yield* world).access.guests, query.before)
    }),
    accessCredentials: Effect.fnUntraced(function*({ query }) {
      return yield* accessRead((yield* world).access.credentials, query.before)
    }),
    accessShares: Effect.fnUntraced(function*({ query }) {
      return yield* accessRead((yield* world).access.shares, query.before)
    }),
    accessAudit: Effect.fnUntraced(function*({ query }) {
      return yield* accessRead((yield* world).access.audit, query.before)
    })
  }))

/**
 * The `overview` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const overviewGroup = HttpApiBuilder.group(
  EnvoyosApi,
  "overview",
  (handlers) => handlers.handle("summary", () => Effect.map(world, dashboardFixtures.overview.summary))
)
