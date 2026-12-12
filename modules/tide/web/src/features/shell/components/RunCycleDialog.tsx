import { useAtomValue } from "@effect/atom-react/Hooks"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@envoyos/tide-ui/dialog"
import { CopyField } from "@envoyos/tide-ui/tide/settings/copy-field"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { settingsAtom } from "../../../atoms/settings.ts"
import { useNow } from "../../../hooks/useNow.ts"
import { nextCycleTime } from "../model/cycles.ts"

const COMMAND = "/tide-cycle"

/**
 * How to run a cycle: the server can't start the owner's T3 Code, so this says where to type the command and when
 * the next automation runs.
 */
export function RunCycleDialog(
  { open, onOpenChange }: { readonly open: boolean; readonly onOpenChange: (open: boolean) => void }
) {
  const settings = useAtomValue(settingsAtom)
  const now = useNow(60_000)
  const next = AsyncResult.isSuccess(settings)
    ? nextCycleTime(settings.value.agent.cycleTimes, new Date(now), settings.value.timeZone)
    : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(440px,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle>Run a cycle</DialogTitle>
          <DialogDescription>
            Cycles run in T3 Code. Run <code className="font-mono text-[13px]">{COMMAND}</code> there
            {next === null ? "." : `, or wait for the next automation at ${next}.`}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <CopyField value={COMMAND} label="the command" />
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
