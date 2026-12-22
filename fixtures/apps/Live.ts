/**
 * Live views for exercising protected reads over both fixture routes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { workspaceClient } from "@envoyos/client/Client"
import { makeClient } from "@envoyos/fixture-contract/Client"
import { subscribe } from "@envoyos/react/Live"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"

/**
 * Mounts a guest demo or the owner's current timezone until the page scope closes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const mountLive = Effect.fnUntraced(function*(baseUrl: URL, app: string, demo: boolean) {
  const view = document.createElement("output")
  view.id = "live"
  document.querySelector("article")!.append(view)

  const client = yield* makeClient(baseUrl)
  const workspace = yield* workspaceClient(baseUrl)
  const changes = subscribe({
    baseUrl,
    app,
    ...demo ? { resource: "demo" } : { resource: "settings", id: "timezone" },
    onStatus: (status) => {
      view.dataset.status = status
      if (status === "revoked" || status === "closed") view.textContent = "Access ended"
    }
  })

  let revision = -1
  const read = Effect.gen(function*() {
    if (demo) {
      const { items } = yield* client.demo()
      return items.map((item) => item.message).join(", ") || "Empty demo"
    }

    const setting = yield* workspace.read({ params: { key: "timezone" } })
    if (setting.revision < revision) return
    revision = setting.revision
    view.dataset.revision = String(revision)
    return String(setting.value)
  })

  yield* changes.pipe(
    Stream.runForEach((change) => {
      if ("revoked" in change) return Effect.void
      if ("revision" in change && change.revision <= revision) return Effect.void

      return read.pipe(Effect.match({
        onSuccess: (value) => {
          if (value !== undefined && view.dataset.status === "connected") view.textContent = value
        },
        onFailure: () => {
          if (view.dataset.status === "connected") view.textContent = "Refresh failed"
        }
      }))
    }),
    // A defect in the subscription must not leave the last value on screen as if it were current.
    Effect.catchCauseIf((cause) => !Cause.hasInterruptsOnly(cause), () =>
      Effect.sync(() => {
        view.dataset.status = "failed"
        view.textContent = "Live updates stopped. Refresh the page."
      })),
    Effect.forkScoped
  )
})
