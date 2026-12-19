/**
 * Public art belongs to this browser. Previews use their own cache and local fixtures.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Fiber } from "effect"
import { useEffect, useMemo, useRef, useState } from "react"

import { type Installed, mergeOffers, type Offer, packStorage, shipped } from "../model/packCatalog.ts"

type Action = { kind: "refresh" } | { kind: "download"; offer: Offer } | { kind: "remove"; id: string }
type Transfer = Pick<Offer, "id" | "quality"> & { received: number; total: number }

const load = Effect.tryPromise({
  try: () => import("../model/download.ts"),
  catch: () => "Couldn’t start the download. Reload Home and try again."
})

/** @internal */
export function usePacks(preview: boolean, removed: (id: string) => void) {
  const storage = useMemo(() => packStorage(preview), [preview])
  const [installed, setInstalled] = useState(new Map<string, Installed>())
  const [loading, setLoading] = useState(true)
  const [offers, setOffers] = useState(shipped)
  const [transfer, progress] = useState<Transfer>()
  const [checking, setChecking] = useState(false)
  const [checkedAt, checked] = useState<number>()
  const [error, report] = useState("")
  const last = useRef<Action | undefined>(undefined)
  const task = useRef<Fiber.Fiber<void> | undefined>(undefined)
  const [attempt, reload] = useState(0)

  useEffect(() => {
    const fiber = Effect.runFork(storage.list.pipe(Effect.match({
      onSuccess: (items) => {
        setInstalled(new Map(items.map((item) => [item.id, item])))
        setOffers((current) => mergeOffers(current, items))
        setLoading(false)
      },
      onFailure: (message) => {
        report(message)
        setLoading(false)
      }
    })))

    return () => {
      Effect.runFork(Fiber.interrupt(fiber))
      if (task.current) Effect.runFork(Fiber.interrupt(task.current))
    }
  }, [storage, attempt])

  function start(action: Action) {
    if (task.current || loading) return

    report("")
    last.current = action
    const job = Effect.gen(function*() {
      if (action.kind === "remove") {
        yield* storage.remove(action.id)
        setInstalled((current) => {
          const next = new Map(current)

          next.delete(action.id)
          return next
        })
        removed(action.id)
        return
      }

      if (action.kind === "refresh") {
        setChecking(true)
        const { refreshCatalog } = yield* load
        const entries = yield* refreshCatalog(preview)

        setOffers((current) => mergeOffers(current, entries))
        checked(Date.now())
        return
      }

      const { offer } = action
      const update = (received: number) =>
        progress({ id: offer.id, quality: offer.quality, total: offer.bytes, received })

      update(0)
      const { installPack } = yield* load
      const item = yield* installPack(offer, preview, update)

      yield* storage.save(item)
      setInstalled((current) => new Map(current).set(item.id, item))
    })

    task.current = Effect.runFork(job.pipe(
      Effect.timeout("2 minutes"),
      Effect.catch((error) =>
        Effect.sync(() => report(typeof error === "string" ? error : "The download timed out. Try again."))
      ),
      Effect.ensuring(Effect.sync(() => {
        progress(undefined)
        setChecking(false)
        task.current = undefined
      }))
    ))
  }

  return {
    installed,
    loading,
    offers,
    transfer,
    checking,
    checkedAt,
    error,
    download(id: string, quality: Offer["quality"]) {
      const offer = offers.find((entry) => entry.id === id && entry.quality === quality)
      if (offer) start({ kind: "download", offer })
    },
    refresh: () => start({ kind: "refresh" }),
    remove: (id: string) => start({ kind: "remove", id }),
    cancel() {
      if (task.current) Effect.runFork(Fiber.interrupt(task.current))
    },
    dismiss: () => report(""),
    retry() {
      if (last.current) start(last.current)
      else {
        report("")
        reload((value) => value + 1)
      }
    }
  }
}
