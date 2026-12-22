/**
 * Device-scoped package library. Import only reads a ZIP. Installation requires consent.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { useAtomSet } from "@envoyos/react/Runtime"
import { Cause, Exit } from "effect"
import { useEffect, useState } from "react"

import {
  inspectWebWidgetAtom,
  installWebWidgetAtom,
  listWebWidgetsAtom,
  type LocalWidget,
  quarantineWebWidgetAtom,
  removeWebWidgetAtom
} from "../atoms/webWidgets.ts"

// Device storage and the package reader fail with the message to show. An interruption shows nothing.
function failure(cause: Cause.Cause<string>) {
  if (Cause.hasInterruptsOnly(cause)) return undefined

  const reason = Cause.squash(cause)

  return typeof reason === "string" ? reason : "Couldn’t finish. Reload Home and try again."
}

/** @internal */
export function useWebWidgets(onRemove?: (id: string) => void) {
  const scope = useHomeScope()
  const [catalog, update] = useState<{ scope: string; items: ReadonlyArray<LocalWidget> }>()
  const [error, report] = useState("")
  const [busy, working] = useState(false)
  const items = catalog?.scope === scope ? catalog.items : []
  const list = useAtomSet(listWebWidgetsAtom(scope), { mode: "promiseExit" })
  const save = useAtomSet(installWebWidgetAtom(scope), { mode: "promiseExit" })
  const uninstall = useAtomSet(removeWebWidgetAtom(scope), { mode: "promiseExit" })
  const keepQuarantined = useAtomSet(quarantineWebWidgetAtom(scope), { mode: "promiseExit" })
  const read = useAtomSet(inspectWebWidgetAtom, { mode: "promiseExit" })

  useEffect(() => {
    report("")

    void list().then((exit) => {
      if (Exit.isSuccess(exit)) update({ scope, items: exit.value })
      else report(failure(exit.cause) ?? "")
    })
  }, [scope, list])

  function run<A>(job: Promise<Exit.Exit<A, string>>, done: (value: A) => void) {
    working(true)
    report("")

    void job.then((exit) => {
      working(false)

      if (Exit.isSuccess(exit)) done(exit.value)
      else report(failure(exit.cause) ?? "")
    })
  }

  function install(item: LocalWidget, add: (id: string) => void) {
    if (busy) return

    run(save(item), () => {
      update({ scope, items: [item, ...items] })
      add(item.id)
    })
  }

  function remove(id: string) {
    if (busy) return

    run(uninstall(id), () => {
      update({ scope, items: items.filter((item) => item.id !== id) })
      onRemove?.(id)
    })
  }

  function quarantine(id: string) {
    const item = items.find((widget) => widget.id === id)
    if (!item || item.quarantined) return

    const next = { ...item, quarantined: true }

    update({ scope, items: items.map((widget) => widget.id === id ? next : widget) })
    void keepQuarantined(next).then((exit) => {
      if (Exit.isFailure(exit)) report(failure(exit.cause) ?? "")
    })
  }

  function inspectFile(file: File, review: (item: LocalWidget) => void) {
    if (busy) return

    run(read(file), review)
  }

  return { items, busy, error, ready: catalog?.scope === scope, install, remove, quarantine, inspectFile }
}
