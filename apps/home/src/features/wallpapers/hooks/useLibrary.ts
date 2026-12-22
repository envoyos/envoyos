/**
 * Reconcile explicitly synced packages with the device cache. Trust never travels in the archive.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { PreferenceContext } from "@envoyos/react/Preferences"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Cause, Effect, Exit, Schema } from "effect"
import { use, useEffect, useMemo, useState } from "react"

import { useWallpaperCloud } from "../atoms/cloud.ts"
import { libraryLoadAtom, libraryTaskAtom, quarantineAtom } from "../atoms/library.ts"
import { type Artwork, deviceStorage } from "../model/storage.ts"

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(
  Schema.String.check(Schema.isPattern(/^wall-[a-f0-9-]{36}$/)),
  Schema.String.check(Schema.isUUID())
)))

const packages = Effect.promise(() => import("../model/packages.ts"))

/** @internal */
export function useLibrary(scope: string) {
  const storage = useMemo(() => deviceStorage(scope), [scope])
  const cloud = useWallpaperCloud()
  const [index, updateIndex] = usePreference("home.wallpaperSync", "{}", "json")
  const preferences = use(PreferenceContext)
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<ReadonlyArray<Artwork>>([])
  const [error, report] = useState("")
  const [busy, setBusy] = useState(false)
  const [selected, select] = useState("")
  const [attempt, retry] = useState(0)
  const startLoad = useAtomSet(libraryLoadAtom(scope), { mode: "promiseExit" })
  const startTask = useAtomSet(libraryTaskAtom(scope), { mode: "promiseExit" })
  const saveQuarantined = useAtomSet(quarantineAtom(scope), { mode: "promiseExit" })
  const remote = useMemo(() => {
    const result = decode(index)

    return result._tag === "Some" ? result.value : {}
  }, [index])

  function replace(item: Artwork) {
    setItems((old) => [item, ...old.filter((other) => other.id !== item.id)])
  }

  useEffect(() => {
    const load = Effect.gen(function*() {
      const saved = yield* storage.list
      const current = saved.filter((item) => !item.remote || remote[item.id] === item.remote)

      setItems(current)
      if (!cloud) return

      for (const [id, object] of Object.entries(remote)) {
        if (current.some((item) => item.id === id && item.remote === object)) continue

        yield* Effect.gen(function*() {
          const blob = yield* cloud.download(object)
          const { restore } = yield* packages
          const item = { ...yield* restore(blob, "Wallpaper", id), remote: object }

          yield* storage.save(item)
          replace(item)
        }).pipe(
          Effect.catch(() =>
            Effect.sync(() => report("Couldn’t download a synced wallpaper. Check your connection and retry."))
          )
        )
      }
    })

    void startLoad(load.pipe(
      Effect.catch((message) => Effect.sync(() => report(message))),
      Effect.tap(() => Effect.sync(() => setLoading(false)))
    ))
  }, [storage, cloud, remote, attempt, startLoad])

  function run(job: Effect.Effect<unknown, unknown>) {
    if (busy) return

    setBusy(true)
    report("")
    void startTask(job).then((exit) => {
      setBusy(false)

      if (Exit.isSuccess(exit) || Cause.hasInterruptsOnly(exit.cause)) return

      const failure = exit.cause.reasons.find((reason) => reason._tag === "Fail")

      report(
        typeof failure?.error === "string"
          ? failure.error
          : "Couldn’t finish. Check the file, connection and available storage."
      )
    })
  }

  const store = Effect.fnUntraced(function*(item: Artwork) {
    yield* storage.save(item)

    replace(item)
    select(item.id)
  })

  // Runs outside `run`, so a busy library still turns a navigating package off.
  function quarantine(item: Artwork) {
    const next = { ...item, trusted: false, quarantined: true }

    replace(next)
    void saveQuarantined(next).then((exit) => {
      if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) report(String(Cause.squash(exit.cause)))
    })
  }

  const sync = Effect.fnUntraced(function*(item: Artwork) {
    if (!cloud) return

    if (item.remote) {
      yield* cloud.remove(item.remote)
      const index = { ...remote }
      delete index[item.id]
      updateIndex(JSON.stringify(index))

      const local = { ...item }
      delete local.remote
      yield* store(local)
      return
    }

    const { archive } = yield* packages
    const file = yield* archive(item)
    const object = yield* cloud.upload(file)

    yield* store({ ...item, remote: object }).pipe(Effect.tapError(() => cloud.remove(object)))
    updateIndex(JSON.stringify({ ...remote, [item.id]: object }))
  })

  const remove = Effect.fnUntraced(function*(item: Artwork) {
    if (item.remote) {
      if (!cloud) return yield* Effect.fail("Sign in to remove a synced wallpaper.")

      yield* cloud.remove(item.remote)
      const index = { ...remote }
      delete index[item.id]
      updateIndex(JSON.stringify(index))
    }
    yield* storage.remove(item.id)
    // The preference document merges patches, so a null value is how a key is forgotten.
    preferences?.set("home.controls." + item.id, null)

    setItems((old) => old.filter((other) => other.id !== item.id))
    select("")
  })

  function importFiles(files: FileList) {
    const inputs = Array.from(files)

    run(Effect.gen(function*() {
      const { install } = yield* packages

      for (const file of inputs) {
        const item = yield* install(file)
        yield* store(item)
      }
    }))
  }

  return {
    loading,
    items,
    error,
    report,
    busy,
    selected,
    select,
    run,
    store,
    quarantine,
    remove,
    sync,
    importFiles,
    canSync: !!cloud,
    retry: () => {
      report("")
      retry((value) => value + 1)
    }
  }
}
