/**
 * Everything a new owner sets up once: storage, AI, Telegram, telemetry and a first app, each of which can wait.
 * @stability unstable
 * @since 0.0.1
 */
import { ConfirmIdentity } from "@envoyos/react-host/ConfirmIdentity"
import { useSetup } from "@envoyos/react-host/setup/Save"
import { openSetup, skipStep } from "@envoyos/react-host/setup/SetupAtoms"
import { type PageId, pageStatus, setupPages, stepOf } from "@envoyos/react-host/setup/SetupModel"
import { useSetupWrite } from "@envoyos/react-host/setup/SetupRequests"
import { PageMark, SetupStep } from "@envoyos/react-host/setup/SetupStep"
import { type StepPlace, StepPlaceProvider } from "@envoyos/react-host/setup/StepParts"
import { origins } from "@envoyos/react/Branding"
import { useAtomMount, useAtomSet } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Spinner } from "@envoyos/ui/spinner"
import { Exit } from "effect"
import { useEffect, useRef } from "react"

import { homeConfirm } from "../../account/atoms/confirm.ts"
import { FinishStep } from "../components/FinishStep.tsx"
import { type RailStep, SetupFrame } from "../components/SetupFrame.tsx"
import { useScreen } from "../hooks/useScreen.ts"
import { pageOf, type ScreenId, screens } from "../model/steps.ts"

type State = NonNullable<ReturnType<typeof useSetup>["state"]>

const account: ReadonlyArray<RailStep> = [
  { id: "details", name: "Details", status: "done" },
  { id: "recovery", name: "Recovery", status: "done" }
]

const railOf = (state: State | undefined, open: (screen: ScreenId) => void): ReadonlyArray<RailStep> => [
  ...account,
  ...setupPages.map((page): RailStep => ({
    id: page.id,
    name: page.name,
    status: state ? pageStatus(page, state) : "open",
    onOpen: () => open(page.id)
  })),
  { id: "finish", name: "Finish", status: "open", onOpen: () => open("finish") }
]

// Coming back lands on the first thing still to decide.
const nextOpen = (state: State): ScreenId =>
  setupPages.find((page) => ["open", "failed"].includes(pageStatus(page, state)))?.id ?? "finish"

function Loading({ failed, retry }: { readonly failed: boolean; readonly retry: () => void }) {
  return failed
    ? (
      <div className="grid justify-items-start gap-3">
        <p role="alert" className="text-fg-muted">Check your connection. The server may still be starting.</p>
        <Button type="button" variant="secondary" size="lg" onClick={retry}>Try again</Button>
      </div>
    )
    : <Spinner data-setup-loading aria-label="Loading" className="text-fg-muted" />
}

/**
 * The setup after the owner's account. `onDone` runs once the owner opens Home, after the server knows.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupWizard({ onDone }: { readonly onDone: () => void }) {
  const setup = useSetup()
  const { state } = setup
  const { screen: asked, open } = useScreen()
  const screen = asked ?? (state && nextOpen(state))
  const page = screen && pageOf(screen)

  const leave = useSetupWrite(openSetup)
  // Skipping goes on at once, so its write has to outlive the step that started it.
  useAtomMount(skipStep)
  const skip = useAtomSet(skipStep)

  // From here on Home comes back to the setup until the owner is done with it. Only the first state counts: leaving saves
  // a closed setup, and this page sees that before Home has loaded.
  const opened = useRef(false)
  useEffect(() => {
    if (!state || opened.current) return

    opened.current = true
    if (!state.open) void leave.submit(true)
  }, [leave, state])

  // A save that could not keep a setting goes back to the step that can fix it.
  const { settled } = setup
  const failed = state && setupPages.find((item) => pageStatus(item, state) === "failed")?.id
  const returned = useRef(false)
  useEffect(() => {
    if (!settled) returned.current = false
    else if (failed && !returned.current) {
      returned.current = true
      open(failed)
    }
  }, [failed, open, settled])

  const steps = railOf(state, open)

  if (!state || !screen) {
    return (
      <SetupFrame steps={steps} current={screen ?? "files"} title={setup.failed ? "Couldn’t reach the server" : ""}>
        <Loading failed={setup.failed} retry={setup.refresh} />
      </SetupFrame>
    )
  }

  const move = (by: 1 | -1) => screens[screens.indexOf(screen) + by] ?? screen
  const back = screen !== screens[0] && (
    <Button type="button" variant="ghost" size="lg" className="-ms-3" onClick={() => open(move(-1))}>Back</Button>
  )

  if (!page) {
    return (
      <>
        <FinishStep
          setup={{ ...setup, state }}
          steps={steps}
          back={back}
          backups={origins("home").console + "/backups"}
          leaving={leave.pending}
          onOpen={open}
          onDone={() =>
            void leave.submit(false).then((exit) => {
              if (Exit.isSuccess(exit)) onDone()
            })}
          refusal={leave.refusal?.text}
        />
        <ConfirmIdentity atoms={homeConfirm} />
      </>
    )
  }

  const later = (id: PageId) => {
    for (const step of setupPages.find((item) => item.id === id)?.steps ?? []) {
      const { failure, status } = stepOf(state, step)
      if (status === "notStarted" || failure) skip({ step, skipped: true })
    }
    open(move(1))
  }

  const place: StepPlace = {
    frame: (body, footer) => (
      <SetupFrame
        steps={steps}
        current={screen}
        title={page.title}
        help={page.help}
        mark={<PageMark page={page} />}
        footer={footer}
      >
        {body}
      </SetupFrame>
    ),
    start: back,
    later: <Button type="button" variant="ghost" size="lg" onClick={() => later(page.id)}>Maybe later</Button>,
    next: <Button type="button" size="lg" onClick={() => open(move(1))}>Next</Button>
  }

  return (
    <>
      <StepPlaceProvider value={place}>
        <SetupStep key={page.id} page={page.id} state={state} />
      </StepPlaceProvider>
      <ConfirmIdentity atoms={homeConfirm} />
    </>
  )
}
