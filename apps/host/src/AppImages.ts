/**
 * Keep the previous approved image available until another version replaces it.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem } from "effect"

import { type Deployment, workload } from "./AppCompose.ts"
import { readSigned } from "./AppRelease.ts"
import { docker } from "./Docker.ts"
import { HostStateInvalid, HostUsage, RemoteUnavailable, ReviewChanged } from "./HostError.ts"
import { write } from "./Installation.ts"

const inspect = (image: string) => docker(["image", "inspect", "--format", "{{.Size}}", image])

/**
 * Pull an app image unless it is present locally, and refuse an image over 2 GiB.
 * @internal
 */
export const fetchImage = Effect.fnUntraced(function*(image: string) {
  // Digest references are immutable. A locally retained version must work during a registry outage.
  const size = Number(
    yield* inspect(image).pipe(Effect.catch(() =>
      docker(["pull", image], { timeout: "10 minutes" }).pipe(
        Effect.andThen(inspect(image)),
        Effect.mapError(() =>
          new RemoteUnavailable({ message: "Image download failed. Verify registry access.", url: image })
        )
      )
    ))
  )
  if (!Number.isSafeInteger(size) || size <= 0 || size > 2 * 1024 ** 3) {
    return yield* new HostUsage({ message: "Choose an application image of at most 2 GiB." })
  }
})

const tag = (app: Deployment, digest: string) => "envoyos-rollback/" + workload(app) + ":" + digest

/**
 * Keep the previous release's image and signed record so the app can roll back.
 * @internal
 */
export const retainVersion = Effect.fnUntraced(
  function*(dir: string, previous: { app: Deployment; dir: string }, next: string) {
    const { signed, release, digest } = yield* readSigned(previous.dir + "/release.json")
    const { app } = previous
    if (release.image !== app.image || release.manifest.id !== app.slug || release.version !== app.version) {
      return yield* new HostStateInvalid({
        message: "The previous release does not match the installation.",
        file: previous.dir + "/release.json"
      })
    }

    // A settings or permissions change must not displace the last distinct version.
    if (digest === next) {
      const prior = yield* previousVersion(previous.dir, app)
      if (prior) yield* write(dir + "/rollback.json", prior.signed)
      return
    }
    yield* fetchImage(app.image)
    const name = tag(app, digest)
    const id = yield* docker(["image", "ls", "--no-trunc", "--quiet", name])
    if (!id) yield* docker(["image", "tag", app.image, name])
    else if (id !== (yield* docker(["image", "inspect", "--format", "{{.Id}}", app.image]))) {
      return yield* new ReviewChanged({ message: "The rollback image tag has changed." })
    }
    yield* write(dir + "/rollback.json", signed)
  }
)

/**
 * The retained previous release of an app, if any.
 * @internal
 */
export const previousVersion = Effect.fnUntraced(function*(dir: string, app: Deployment) {
  const fs = yield* FileSystem.FileSystem
  const file = dir + "/rollback.json"
  const exists = yield* fs.exists(file).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the rollback release.", file }))
  )
  if (!exists) return

  const prior = yield* readSigned(file)
  if (prior.release.manifest.id !== app.slug) {
    return yield* new HostStateInvalid({ message: "The rollback release belongs to another application.", file })
  }

  return prior
})

/**
 * Drop the retained previous release unless it is the one to keep.
 * @internal
 */
export const forgetVersion = Effect.fnUntraced(function*(dir: string, app: Deployment, keep?: string) {
  const previous = yield* previousVersion(dir, app)
  if (!previous || previous.digest === keep) return

  const name = tag(app, previous.digest)
  const id = yield* docker(["image", "ls", "--no-trunc", "--quiet", name])
  if (!id) return
  const source = yield* docker(["image", "inspect", "--format", "{{.Id}}", previous.release.image])
  if (id !== source) return yield* new ReviewChanged({ message: "The rollback image tag has changed." })

  yield* docker(["image", "rm", name])
})
