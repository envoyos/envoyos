/**
 * The apps step: what is installed, what the host's catalogue offers, and the one-step install.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { listActive, visible } from "@envoyos/applications/Registry"
import type { InstallApp, SetupApp } from "@envoyos/protocol/Setup"
import { Conflict, Unavailable } from "@envoyos/sdk/Errors"
import { Effect } from "effect"

import { queue, readHostStatus } from "../system/Agent.ts"

/**
 * Installed apps first, then every catalog release this host does not have. An app the host knows but that does not
 * run yet has no `digest`, because installing it again needs the full review.
 *
 * @internal
 */
export const readApps = Effect.gen(function*() {
  const status = yield* readHostStatus
  const installed = (yield* listActive()).map(visible)

  const progress = (slug: string) => {
    const receipt = status?.history.find((item) => item.action === "install " + slug)

    return receipt ? { id: receipt.id, phase: receipt.phase, message: receipt.message } : null
  }
  const running = installed.map(({ slug, name, origin }): typeof SetupApp.Type => ({
    slug,
    name,
    description: status?.catalog.find((item) => item.slug === slug)?.description ?? "",
    origin,
    permissions: [],
    install: progress(slug)
  }))
  const offers = (status?.catalog ?? []).filter((app) => !installed.some((item) => item.slug === app.slug)).map(
    ({ slug, name, description, install }): typeof SetupApp.Type => ({
      slug,
      name,
      description,
      origin: null,
      ...install && !status?.managed.some((item) => item.slug === slug) && { digest: install.digest },
      permissions: install ? [...install.required, ...install.optional] : [],
      install: progress(slug)
    })
  )

  return [...running, ...offers]
})

/**
 * Asks the host to install one catalog release. The host picks it up within a few seconds and reports the progress in
 * {@link readApps}.
 *
 * @internal
 */
export const installApp = Effect.fnUntraced(function*({ slug, digest }: typeof InstallApp.Type) {
  const status = yield* readHostStatus
  if (!status || status.offline) {
    return yield* new Unavailable({ detail: "The host agent does not answer. Check that its container runs." })
  }
  if (status.history.some((item) => item.phase === "running")) return yield* new Conflict()

  return yield* queue({ action: "install", slug, digest, label: "" })
})
