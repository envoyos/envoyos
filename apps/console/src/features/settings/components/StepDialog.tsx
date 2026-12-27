/**
 * One step of the setup in a dialog. It asks for the same things Home's setup does, and saves what it tested itself.
 * @stability unstable
 * @since 0.0.1
 */
import type { StagedStep } from "@envoyos/protocol/Setup"
import { SaveProgress, type useSetup } from "@envoyos/react-host/setup/Save"
import { setupPages, stepOf } from "@envoyos/react-host/setup/SetupModel"
import { SetupStep } from "@envoyos/react-host/setup/SetupStep"
import { type StepPlace, StepPlaceProvider } from "@envoyos/react-host/setup/StepParts"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { type ReactNode, useEffect, useRef } from "react"

import type { StepTarget } from "../model/serviceRows.ts"

type Setup = ReturnType<typeof useSetup>
type Staged = typeof StagedStep.Type

const stagedSteps = (target: StepTarget, state: NonNullable<Setup["state"]>): ReadonlyArray<Staged> => {
  const steps = target.only ? [target.only] : setupPages.find((item) => item.id === target.page)?.steps ?? []

  return steps.flatMap((step) =>
    step !== "ai" && step !== "app" && stepOf(state, step).status === "staged" ? [step] : []
  )
}

/**
 * The step `target` names. `setup` is the caller's reading, so the page behind the dialog follows a save too.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function StepDialog({ setup, target, close }: { setup: Setup; target: StepTarget; close: () => void }) {
  const { state, saving, save, refusal } = setup
  const staged = state ? stagedSteps(target, state) : []
  const title = useRef<HTMLHeadingElement>(null)

  // The button that was pressed leaves with its view, so the focus moves to the heading of the next one.
  const view = saving ? "saving" : staged.length ? "ready" : "step"
  const shown = useRef(view)
  useEffect(() => {
    if (shown.current === view) return

    shown.current = view
    title.current?.focus()
  }, [view])

  if (!state) return null

  const frame = (body: ReactNode, footer: ReactNode) => (
    <>
      <DialogBody>{body}</DialogBody>
      <DialogFooter>{footer}</DialogFooter>
    </>
  )
  const place: StepPlace = {
    frame: (body, footer) =>
      frame(
        <div className="grid gap-4">
          {refusal && <Alert announce tone="danger">{refusal.text}</Alert>}
          {body}
        </div>,
        footer
      ),
    next: staged.length
      ? <Button type="button" size="lg" onClick={() => void save(staged)}>Save</Button>
      : <Button type="button" size="lg" onClick={close}>Done</Button>
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="whitespace-normal sm:w-[520px]">
        <DialogHeader>
          <DialogTitle ref={title} tabIndex={-1} className="outline-none">{target.title}</DialogTitle>
          <DialogDescription>{target.help}</DialogDescription>
        </DialogHeader>
        {saving && staged.length
          ? frame(
            <SaveProgress state={state} />,
            <Button type="button" variant="secondary" size="lg" onClick={close}>Close</Button>
          )
          : (
            <StepPlaceProvider value={place}>
              <SetupStep page={target.page} state={state} only={target.only} />
            </StepPlaceProvider>
          )}
      </DialogContent>
    </Dialog>
  )
}
