/**
 * One step of the setup by the ID of its screen.
 * @stability unstable
 * @since 0.0.1
 */
import type { SetupState } from "@envoyos/protocol/Setup"
import { Alert } from "@envoyos/ui/alert"
import { LayoutGridIcon, SparklesIcon } from "@envoyos/ui/icons"
import { ProviderMark } from "@envoyos/ui/provider-mark"

import { AiStep } from "./AiStep.tsx"
import { AppsStep } from "./AppsStep.tsx"
import { AxiomStep } from "./AxiomStep.tsx"
import { FilesStep } from "./FilesStep.tsx"
import { type PageId, type SetupPage, setupPages, stepOf } from "./SetupModel.ts"
import { StepBody, StepFailureProvider } from "./StepParts.tsx"
import type { Storage } from "./StorageKeys.tsx"
import { TelegramStep } from "./TelegramStep.tsx"

/**
 * The mark of a screen: its provider's, or an icon of the same size.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PageMark({ page }: { readonly page: SetupPage }) {
  if (page.mark) return <ProviderMark provider={page.mark} />

  const Icon = page.id === "ai" ? SparklesIcon : LayoutGridIcon

  // A list row shrinks a bare icon, which would then look smaller than the brands beside it.
  return (
    <span className="grid place-items-center text-fg">
      <Icon aria-hidden="true" size={20} />
    </span>
  )
}

interface StepProps {
  readonly page: PageId
  readonly state: typeof SetupState.Type
  readonly only?: Storage | undefined
}

/**
 * A step's form or result. `only` limits the storage step to files or backups. Without a host agent the server takes
 * its services from the environment, so those steps explain that instead of asking.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SetupStep({ page, state, only }: StepProps) {
  const steps = only ? [only] : setupPages.find((item) => item.id === page)?.steps ?? []
  const failure = steps.map((step) => stepOf(state, step).failure).find((item) => item !== undefined)
  const waiting = steps.some((step) => stepOf(state, step).status !== "done")

  if (state.host === "absent" && page !== "ai" && page !== "apps" && waiting) {
    return (
      <StepBody>
        <Alert>
          This server runs without its host agent, so this comes from its environment variables.
        </Alert>
      </StepBody>
    )
  }

  return (
    <StepFailureProvider value={failure}>
      <Step page={page} state={state} only={only} />
    </StepFailureProvider>
  )
}

function Step({ page, state, only }: StepProps) {
  switch (page) {
    case "files":
      return <FilesStep state={state} only={only} />
    case "ai":
      return <AiStep state={state} />
    case "telegram":
      return <TelegramStep state={state} />
    case "axiom":
      return <AxiomStep state={state} />
    case "apps":
      return <AppsStep state={state} />
  }
}
