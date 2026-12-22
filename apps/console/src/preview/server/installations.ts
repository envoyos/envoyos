/**
 * The `installations` group: installations and the application host. Reads answer from the world through
 * `installationsFixtures`, so the encode test checks what is served. Writes run the platform actions, so they replay
 * after a reload. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { installations } from "@envoyos/api/Installations"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { pendingDomain } from "@envoyos/protocol/Domains"
import { configurationPlan } from "@envoyos/protocol/HostProviders"
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"
import { Conflict, FreshSignInRequired, Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApiBuilder } from "effect/http-api"

import { nextReceipt } from "../actions/installations.ts"
import { changeApp, changeAppLink, submitHostRequest } from "../actions/platform.ts"
import { previewId } from "../ids.ts"
import { shownLink, withDeliveries } from "../world/links.ts"
import type { World } from "../world/World.ts"
import { written } from "./written.ts"

const world = Store.read<World>()

const freshSignIn = Effect.gen(function*() {
  if ((yield* world).platform.faults.freshSignIn) return yield* new FreshSignInRequired({})
})

const auditFor = (world: World, id: string | undefined) =>
  (id && world.platform.audits[id]) || { retentionDays: 90, events: [] }

const exported = (name: string) =>
  HttpServerResponse.uint8Array(new TextEncoder().encode("EnvoyOS preview export of " + name + "\n"), {
    contentType: "application/octet-stream"
  })

/**
 * What each simulated read of `installations` serves, built from the world. `audit` shows the first app's.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const installationsFixtures = {
  installations: {
    // Domain A: platform, settings and overview
    list: (world) => world.platform.installed,
    agent: (world) => world.platform.host,
    audit: (world) => auditFor(world, world.platform.installed[0]?.id)
  }
} satisfies Testing.Fixtures<typeof installations, World>

/**
 * The `installations` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const installationsGroup = HttpApiBuilder.group(EnvoyosApi, "installations", (handlers) =>
  handlers.handleAll({
    // Domain A: platform, settings and overview
    kitDownload: Effect.fnUntraced(function*() {
      yield* freshSignIn
      if (!(yield* world).platform.host?.kit) return yield* new Conflict({})

      return exported("the recovery kit")
    }),
    download: Effect.fnUntraced(function*({ params }) {
      yield* freshSignIn
      const app = (yield* world).platform.host?.managed.find((item) => item.id === params.id)
      if (!app || app.exportUntil <= (yield* world).now) return yield* new Conflict({})

      return exported(app.slug)
    }),
    agent: () => Effect.map(world, installationsFixtures.installations.agent),
    domainLink: Effect.fnUntraced(function*({ payload }) {
      const status = pendingDomain((yield* world).platform.host?.domainChange)
      if (!status || status.operation !== payload.operation) return yield* new Conflict({})

      return { host: "home." + status.address.domain, proof: previewId("operation", 500).replaceAll("-", "") }
    }),
    planConfiguration: Effect.fnUntraced(function*({ payload }) {
      const host = (yield* world).platform.host
      const plan = host?.providers && !host.offline ? configurationPlan(host.providers, payload) : undefined

      if (!plan) return yield* new Conflict({})

      return plan
    }),
    submit: Effect.fnUntraced(function*({ payload }) {
      yield* freshSignIn
      const host = (yield* world).platform.host
      if (!host) return yield* new Conflict({})

      const id = payload.action === "configuration" || (payload.action === "domain" && payload.step === "stage")
        ? payload.operation
        : previewId("receipt", nextReceipt(host))
      yield* Store.act(submitHostRequest, id, payload)

      return { id }
    }),
    invite: Effect.fnUntraced(function*({ params, payload }) {
      const { platform, now } = yield* world
      const app = platform.installed.find((item) => item.id === params.id)

      if (!app) return yield* new Missing({})
      if (app.revision !== payload.revision) return yield* new Conflict({})

      // Guest rows belong to the access domain's world. The invitation itself is all this endpoint answers.
      return {
        id: previewId("operation", 600 + app.revision),
        invitation: "preview-invitation-" + app.slug,
        redeemUntil: now + 86_400_000,
        expires: payload.days ? now + payload.days * 86_400_000 : ongoingAccess
      }
    }),
    list: () => Effect.map(world, installationsFixtures.installations.list),
    change: Effect.fnUntraced(function*({ params, payload }) {
      if (payload.action !== "disable" && payload.action !== "reset" && payload.action !== "rename") yield* freshSignIn
      const next = yield* Store.act(changeApp, params.id, payload)

      return yield* written(next.platform.installed.find((app) => app.id === params.id))
    }),
    audit: Effect.fnUntraced(function*({ params }) {
      const current = yield* world
      if (!current.platform.installed.some((app) => app.id === params.id)) return yield* new Missing({})

      return auditFor(current, params.id)
    }),
    appLinks: Effect.fnUntraced(function*({ params }) {
      const { platform, execution } = yield* world
      const app = platform.installed.find((item) => item.id === params.id)
      if (!app) return yield* new Missing({})

      const shown = platform.links.map((link) => shownLink(link, platform.installed))

      return {
        uses: shown.filter((link) => link.caller.id === app.id).map((link) => withDeliveries(link, execution.runs)),
        provides: shown.filter((link) => link.provider.slug === app.slug)
      }
    }),
    changeAppLink: Effect.fnUntraced(function*({ params, payload }) {
      // Confirming and switching to allow widen access, so they need a recent sign-in.
      if (payload.action === "confirm" || (payload.action === "mode" && payload.mode === "allow")) yield* freshSignIn
      const next = yield* Store.act(changeAppLink, params.id, params.link, payload)
      const link = next.platform.links.find((row) => row.id === params.link)

      return yield* written(link && shownLink(link, next.platform.installed))
    }),
    simulate: Effect.fnUntraced(function*({ params, payload }) {
      const app = (yield* world).platform.installed.find((item) => item.id === params.id)
      if (!app) return yield* new Missing({})

      const allowed = app.status === "active" && app.grants.includes(payload.operation)

      return {
        decision: allowed ? "allow" as const : "deny" as const,
        source: "Installation policy",
        reason: app.status !== "active"
          ? "The installation is disabled."
          : allowed
          ? "The owner granted this operation."
          : "This operation is outside the current grants."
      }
    })
  }))
