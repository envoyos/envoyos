/**
 * Public art belongs to this browser. Previews use their own cache and local fixtures.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomSet } from "@envoyos/react/Runtime"
import { Cause, Effect, Exit } from "effect"
import { Atom } from "effect/reactivity"
import { useEffect, useMemo, useRef, useState } from "react"

import { installedPacksAtom, packTaskAtom } from "../atoms/packs.ts"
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
  const running = useRef(false)
  const [attempt, reload] = useState(0)
  const list = useAtomSet(installedPacksAtom(preview), { mode: "promiseExit" })
  const runTask = useAtomSet(packTaskAtom(preview))

  useEffect(() => {
    void list().then((exit) => {
      if (Exit.isFailure(exit) && Cause.hasInterruptsOnly(exit.cause)) return

      if (Exit.isSuccess(exit)) {
        setInstalled(new Map(exit.value.map((item) => [item.id, item])))
        setOffers((current) => mergeOffers(current, exit.value))
      } else {
        report(String(Cause.squash(exit.cause)))
      }
      setLoading(false)
    })
  }, [list, attempt])

  function start(action: Action) {
    if (running.current || loading) return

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

    running.current = true
    runTask(job.pipe(
      Effect.catch((error) =>
        Effect.sync(() =>
          report(typeof error === "string" ? error : "The download stalled. Check your connection and try again.")
        )
      ),
      Effect.ensuring(Effect.sync(() => {
        progress(undefined)
        setChecking(false)
        running.current = false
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
      if (running.current) runTask(Atom.Interrupt)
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
