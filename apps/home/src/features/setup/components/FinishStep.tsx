/**
 * The last screen of the setup: one line per step, one save for everything that waits, then the owner's Telegram chat.
 * @stability unstable
 * @since 0.0.1
 */
import type { SetupState, StagedStep } from "@envoyos/protocol/Setup"
import { SaveProgress, type useSetup } from "@envoyos/react-host/setup/Save"
import { isSettled, pageStatus, type SetupPage, setupPages, stepOf } from "@envoyos/react-host/setup/SetupModel"
import { PageMark } from "@envoyos/react-host/setup/SetupStep"
import { stepList } from "@envoyos/react-host/setup/StepParts"
import { TelegramChat } from "@envoyos/react-host/setup/TelegramChat"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight, CircleCheckIcon, KeyRound } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import type { ReactNode } from "react"

import type { ScreenId } from "../model/steps.ts"
import { type RailStep, SetupFrame } from "./SetupFrame.tsx"

type State = typeof SetupState.Type
type Setup = Omit<ReturnType<typeof useSetup>, "state"> & { readonly state: State }

const waitingIn = (state: State) =>
  state.steps.flatMap(({ failure, status, step }) =>
    status === "staged" && !failure && step !== "ai" && step !== "app" ? [step as typeof StagedStep.Type] : []
  )

function SummaryRow({ page, state, onOpen }: {
  readonly page: SetupPage
  readonly state: State
  readonly onOpen: (() => void) | undefined
}) {
  const status = pageStatus(page, state)
  const settled = page.steps.map((step) => stepOf(state, step)).filter(isSettled)
  const summary = settled.flatMap((step) => step.summary ? [step.summary] : []).join(", ")
  const failure = page.steps.map((step) => stepOf(state, step).failure).find((text) => text !== undefined)
  const hint = failure ?? (status === "staged" ? "Will be saved" : status === "done" ? summary || "Done" : "Later")

  return (
    <SettingsRow
      icon={<PageMark page={page} />}
      title={page.name}
      hint={<span className={failure ? "text-danger-fg" : "wrap-anywhere"}>{hint}</span>}
    >
      {status === "done" || status === "staged"
        ? (
          <CircleCheckIcon
            role="img"
            aria-label={status === "done" ? "Done" : "Ready"}
            size={16}
            className={status === "done" ? "text-valid" : "text-icon"}
          />
        )
        : onOpen && (
          <Button type="button" variant="ghost" size="md" aria-label={"Set up " + page.name} onClick={onOpen}>
            {status === "failed" ? "Fix" : "Set up"}
          </Button>
        )}
    </SettingsRow>
  )
}

/**
 * The Finish screen.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FinishStep({ setup, steps, back, backups, leaving, refusal, onOpen, onDone }: {
  readonly setup: Setup
  readonly steps: ReadonlyArray<RailStep>
  readonly back: ReactNode
  readonly backups: string
  readonly leaving: boolean
  readonly refusal: string | undefined
  readonly onOpen: (screen: ScreenId) => void
  readonly onDone: () => void
}) {
  const { save, saving, state } = setup
  const waiting = waitingIn(state)
  const unsaved = waiting.length > 0
  const { telegram } = state
  const error = setup.refusal?.text ?? refusal
  const failed = state.steps.some((step) => step.failure)
  const title = saving ?
    "Saving your settings" :
    unsaved ?
    "Ready to save" :
    failed ?
    "Almost there" :
    "You’re all set"
  const help = saving || !unsaved ? undefined : "The server restarts once. This takes about a minute."

  return (
    <SetupFrame
      steps={steps}
      current="finish"
      title={title}
      help={help}
      footer={
        <div className="flex w-full items-center gap-2">
          {!saving && back}
          <Button
            type="button"
            size="lg"
            className="ms-auto"
            loading={saving || leaving}
            onClick={() => unsaved ? void save(waiting) : onDone()}
          >
            {unsaved || saving ? "Save and finish" : "Open Home"}
          </Button>
        </div>
      }
    >
      <div className="grid gap-5">
        {saving && <SaveProgress state={state} />}
        {error && !saving && <p role="alert" className="font-medium text-danger-fg">{error}</p>}
        {telegram.configured && !saving && !unsaved && (
          <SettingsList className={stepList}>
            <TelegramChat bot={telegram} />
          </SettingsList>
        )}
        <SettingsList className={stepList}>
          {setupPages.map((page) => (
            <SummaryRow key={page.id} page={page} state={state} onOpen={saving ? undefined : () => onOpen(page.id)} />
          ))}
        </SettingsList>
        {!saving && !unsaved && (
          <SettingsList className={stepList}>
            <SettingsRow
              icon={<KeyRound />}
              title="Recovery kit"
              hint="One file that brings everything back on a new server."
            >
              <Button
                variant="secondary"
                size="lg"
                render={<a href={backups} target="_blank" rel="noreferrer" />}
              >
                Save it in Console<ArrowUpRight aria-hidden="true" />
              </Button>
            </SettingsRow>
          </SettingsList>
        )}
      </div>
    </SetupFrame>
  )
}
