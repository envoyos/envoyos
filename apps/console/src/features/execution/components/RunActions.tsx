/**
 * Retry and cancel controls for one run.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useRouter } from "@tanstack/react-router"
import { Option } from "effect"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { recordName } from "../../../lib/displayRecord.ts"
import { cancelRun, retryRun } from "../atoms/runs.ts"
import type { Run } from "../model/run.ts"
import { runActions } from "../model/runActions.ts"
import { ActionConfirm } from "./ActionConfirm.tsx"

/**
 * The run's available actions as buttons. Each run has its own writes, so only this run's button shows pending.
 * A retry that starts a new run opens it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunActions({ run, size }: { run: Run; size?: "sm" }) {
  const { href, notify } = useScreen()
  const router = useRouter()
  const retry = useWrite(retryRun(run.id))
  const cancel = useWrite(cancelRun(run.id))
  const [confirming, confirm] = useState<"retry" | "cancel">()
  const pending = { retry: retry.pending, cancel: cancel.pending }
  const available = (["retry", "cancel"] as const).filter((name) => runActions[name].available(run))
  const close = () => confirm(undefined)
  const body = (
    <p>
      {recordName("runs", run)} <small className="ml-2 text-fg-muted">{run.id}</small>
    </p>
  )

  return (
    <>
      {available.map((name) => (
        <Button
          key={name}
          variant="secondary"
          size={size}
          loading={pending[name]}
          disabled={pending[name]}
          aria-label={size ? runActions[name].label + " " + recordName("runs", run) : undefined}
          onClick={() => {
            if (name === "retry") retry.reset()
            else cancel.reset()
            confirm(name)
          }}
        >
          {runActions[name].label}
        </Button>
      ))}
      {confirming === "retry" && (
        <ActionConfirm
          action={runActions.retry}
          write={retry}
          input={{ generation: run.generation }}
          cancel={close}
          done={(started) => {
            close()
            notify(runActions.retry.receipt)
            if (Option.isSome(started) && started.value !== run.id) router.history.push(href("runs", started.value))
          }}
        >
          {body}
        </ActionConfirm>
      )}
      {confirming === "cancel" && (
        <ActionConfirm
          action={runActions.cancel}
          write={cancel}
          input={undefined}
          cancel={close}
          done={() => {
            close()
            notify(runActions.cancel.receipt)
          }}
        >
          {body}
        </ActionConfirm>
      )}
    </>
  )
}
