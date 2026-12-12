import { useAtomSet } from "@effect/atom-react/Hooks"
import { useHaptics } from "@envoyos/tide-ui/haptics"
import { toast } from "@envoyos/tide-ui/toast"
import * as Exit from "effect/Exit"
import { useCallback } from "react"
import { type MemoryMove, moveMemoryAtom } from "../atoms/memory.ts"

/**
 * Makes a memory move: a light buzz when it lands; a buzz and a toast saying what failed (memory left as it was)
 * when it doesn't. Answers whether it landed.
 */
export function useMemoryMove(): (move: MemoryMove, failed: string) => Promise<boolean> {
  const move = useAtomSet(moveMemoryAtom, { mode: "promiseExit" })
  const haptic = useHaptics()
  return useCallback(async (next: MemoryMove, failed: string) => {
    const exit = await move(next)
    if (Exit.isSuccess(exit)) {
      haptic("light")
      return true
    }
    haptic("error")
    toast.error({ title: failed, description: "Memory is as it was. Try again in a moment." })
    return false
  }, [haptic, move])
}
