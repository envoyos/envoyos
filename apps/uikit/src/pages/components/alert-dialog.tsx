/**
 * The Alert dialog page of the UI kit catalog. Asks before something you can't take back.
 * @stability unstable
 * @since 0.0.1
 */
import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import AsyncAction, { source as asyncActionSource } from "../../examples/alert-dialog/AsyncAction.tsx?example"
import ConfirmFromCode, {
  source as confirmFromCodeSource
} from "../../examples/alert-dialog/ConfirmFromCode.tsx?example"
import DestructiveConfirm, {
  source as destructiveConfirmSource
} from "../../examples/alert-dialog/DestructiveConfirm.tsx?example"
import HoldToConfirm, { source as holdToConfirmSource } from "../../examples/alert-dialog/HoldToConfirm.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Alert dialog",
  group: "Overlays",
  order: 2,
  lead: "Asks before something you can't take back.",
  uses: ["@ui-sdk/react/alert-dialog", "web-haptics"]
}

const PROPS = [
  {
    name: "AlertDialogHeader.icon",
    type: "ReactNode",
    description: "Shown in a tinted circle that pops in."
  },
  {
    name: "AlertDialogHeader.tone",
    type: "\"danger\" | \"warning\" | \"neutral\"",
    default: "\"danger\"",
    description: "Tint behind the icon."
  },
  {
    name: "AlertDialogAction.value",
    type: "string",
    default: "\"confirm\"",
    description: "What createConfirm() resolves true for."
  },
  {
    name: "AlertDialogAction.action",
    type: "(event, details) => unknown",
    description: "Runs first; a Promise keeps it open."
  },
  {
    name: "AlertDialogHoldAction.onConfirm",
    type: "() => void",
    description: "Runs once the 1.5s hold completes, then the dialog closes."
  },
  {
    name: "AlertDialogHoldAction.label",
    type: "string",
    default: "\"Hold to confirm\"",
    description: "Morphs to holdingLabel and doneLabel."
  },
  {
    name: "dismissible",
    type: "boolean",
    default: "true",
    description: "Escape closes it. An outside press never does."
  }
] as const

/**
 * Renders the Alert dialog page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function AlertDialogPage() {
  return (
    <>
      <Section title="Destructive confirm">
        <Preview code={destructiveConfirmSource}>
          <DestructiveConfirm />
        </Preview>
      </Section>

      <Section
        title="Hold to confirm"
        lead="For answers that can't be undone. Hold to confirm."
      >
        <Preview code={holdToConfirmSource}>
          <HoldToConfirm />
        </Preview>
      </Section>

      <Section
        title="Async action"
        lead="A Promise keeps the dialog open while pending."
      >
        <Preview height="lg" code={asyncActionSource}>
          <AsyncAction />
        </Preview>
      </Section>

      <Section title="Confirm from code">
        <Preview height="lg" code={confirmFromCodeSource}>
          <ConfirmFromCode />
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
