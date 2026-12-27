/**
 * What is left of the setup, in one card the owner can put away for good.
 * @stability unstable
 * @since 0.0.1
 */
import { useSetup } from "@envoyos/react-host/setup/Save"
import { dismissSetup } from "@envoyos/react-host/setup/SetupAtoms"
import { type PageStatus, pageStatus, type SetupPage, setupPages, stepOf } from "@envoyos/react-host/setup/SetupModel"
import { useSetupWrite } from "@envoyos/react-host/setup/SetupRequests"
import { PageMark } from "@envoyos/react-host/setup/SetupStep"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { useState } from "react"

import { StepDialog } from "../../settings/components/StepDialog.tsx"

type RowStatus = Exclude<PageStatus, "done"> | "saving"

const actions: Record<RowStatus, string> = {
  open: "Set up",
  later: "Set up",
  staged: "Finish",
  failed: "Fix",
  saving: "Show"
}

/**
 * The open steps, one row each. It draws nothing once every step is done or the owner put the card away. A step the
 * owner left for later in Home comes back here, which is where "later" is.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupCard() {
  const setup = useSetup()
  const dismiss = useSetupWrite(dismissSetup)
  const [opened, open] = useState<SetupPage>()
  const { state } = setup
  if (!state) return null

  const rows = state.dismissed ? [] : setupPages.flatMap((page) => {
    const status = pageStatus(page, state)
    // Without a host agent these services come from the server's environment, so there is nothing to set up here.
    const blocked = state.host === "absent" && page.id !== "ai" && page.id !== "apps"

    if (status === "done" || blocked) return []

    return [{ page, status: status === "staged" && setup.saving ? "saving" as const : status }]
  })
  const hint = ({ help, steps }: SetupPage, status: RowStatus) =>
    status === "failed"
      ? steps.map((step) => stepOf(state, step).failure).find((reason) => reason !== undefined)
      : status === "saving"
      ? "Saving. The server restarts once."
      : status === "staged"
      ? "Tested. Save it to start using it."
      : help

  return (
    <>
      {rows.length > 0 && (
        <SettingsList
          className="px-3 pt-3 @min-[720px]:px-[22px] @min-[720px]:pt-5"
          aria-label="Finish setting up"
          title="Finish setting up"
          actions={
            <Button size="sm" variant="ghost" loading={dismiss.pending} onClick={() => void dismiss.submit(true)}>
              Not now
            </Button>
          }
        >
          {dismiss.refusal && <Alert announce tone="danger">{dismiss.refusal.text}</Alert>}
          {rows.map(({ page, status }) => (
            <SettingsRow
              key={page.id}
              className="flex-nowrap gap-x-3"
              icon={<PageMark page={page} />}
              title={page.name}
              hint={hint(page, status)}
            >
              <Button
                variant="secondary"
                aria-label={actions[status] + " " + page.name}
                onClick={() => open(page)}
              >
                {actions[status]}
              </Button>
            </SettingsRow>
          ))}
        </SettingsList>
      )}
      {opened && (
        <StepDialog
          key={opened.id}
          setup={setup}
          target={{ page: opened.id, title: opened.title, help: opened.help }}
          close={() => open(undefined)}
        />
      )}
    </>
  )
}
