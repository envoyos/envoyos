/**
 * Saving the steps that wait, with one restart of the server.
 * @stability unstable
 * @since 0.0.1
 */
import type { SetupState, StagedStep } from "@envoyos/protocol/Setup"
import { Progress } from "@envoyos/ui/progress"
import { Exit } from "effect"
import { useState } from "react"

import { applySetup, setupAtom } from "./SetupAtoms.ts"
import { useRepeatedRead, useSetupWrite } from "./SetupRequests.ts"

type State = typeof SetupState.Type
type Staged = typeof StagedStep.Type

/**
 * Reads the setup and saves what waits. While a save runs it keeps asking, because the server that runs it restarts.
 *
 * - `saving` is true from the press until the host reports the end.
 * - `settled` is true once a save started here ended, whether or not every setting was kept.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSetup() {
  const apply = useSetupWrite(applySetup)
  const [operation, setOperation] = useState<string>()

  const isSaving = (state: State | undefined) => {
    if (state?.apply?.phase === "running") return true

    // The host reports the save under its ID once it picks it up.
    return operation !== undefined && state?.apply?.id !== operation
  }
  const { value: state, failed, refresh } = useRepeatedRead(setupAtom, isSaving)

  const save = (only?: ReadonlyArray<Staged>) =>
    apply.submit({ operation: crypto.randomUUID(), ...only && { steps: only } }).then((exit) => {
      if (Exit.isSuccess(exit)) setOperation(exit.value.id)
    })

  const saving = apply.pending || isSaving(state)

  return {
    state,
    failed,
    refresh,
    save,
    saving,
    settled: operation !== undefined && !saving,
    refusal: apply.refusal
  }
}

/**
 * The progress of a save.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SaveProgress({ state }: { readonly state: State }) {
  const { apply, host } = state
  const message = host === "offline" ?
    "Waiting for the host to answer" :
    apply?.phase === "running" ?
    apply.message :
    "Starting"

  return (
    <div role="status" className="grid gap-2.5 rounded-xl bg-bg-2 p-4 text-[13px] leading-5 dark:bg-field">
      <Progress aria-label="Saving" value={null} />
      <div>
        <p className="font-medium text-fg">{message}</p>
        <p className="text-fg-muted">The server restarts once. This takes about a minute.</p>
      </div>
    </div>
  )
}
