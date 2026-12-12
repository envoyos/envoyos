import { RegistryContext } from "@effect/atom-react/RegistryContext"
import type { WaitingPerson } from "@envoyos/tide-domain/people/Person"
import { useHaptics } from "@envoyos/tide-ui/haptics"
import { toast } from "@envoyos/tide-ui/toast"
import * as Effect from "effect/Effect"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { use, useCallback } from "react"
import { leavingWaitingAtom, markDoneAtom, waitingKey } from "../atoms/waiting.ts"

// The server can't take a Done back, so it is told only once Undo is no longer offered: the toast's time, and a little.
const UNDO_MS = 6_000

// Module-wide, so leaving the screen during the Undo still tells the server.
const timers = new Map<string, ReturnType<typeof setTimeout>>()

/**
 * Marks a person done for an account: they leave every waiting list at once, with Undo in the toast. The server is
 * told after Undo's time; if it refuses, they come back with a line saying so.
 */
export function useWaitingDone(): (waiting: WaitingPerson) => void {
  const registry = use(RegistryContext)
  const haptic = useHaptics()
  return useCallback((waiting: WaitingPerson) => {
    const key = waitingKey(waiting)
    const hide = (hidden: boolean) =>
      registry.update(leavingWaitingAtom, (keys): Readonly<Record<string, true>> => {
        const { [key]: _, ...others } = keys
        return hidden ? { ...others, [key]: true as const } : others
      })
    const tell = () => {
      timers.delete(key)
      const atom = markDoneAtom(key)
      const release = registry.mount(atom)
      registry.set(atom, { accountId: waiting.accountId, xUserId: waiting.person.id })
      void Effect.runPromise(AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true })).catch(() => {
        hide(false)
        haptic("error")
        toast.error({
          title: "Couldn't mark it done",
          description: `@${waiting.person.handle} is back on the list. Try again in a moment.`
        })
      }).finally(release)
    }
    const undo = () => {
      // Too late once the server was told: it has no way back.
      if (!timers.has(key)) return
      clearTimeout(timers.get(key))
      timers.delete(key)
      hide(false)
    }

    hide(true)
    haptic("light")
    timers.set(key, setTimeout(tell, UNDO_MS))
    toast.success({
      title: `Done with @${waiting.person.handle}`,
      description: "They show again if they write to you again.",
      action: { label: "Undo", onAction: undo }
    })
  }, [haptic, registry])
}
