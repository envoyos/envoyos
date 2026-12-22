/**
 * The Toast page of the UI kit catalog. Short messages that fade on their own.
 * @stability unstable
 * @since 0.0.1
 */
import { Note, Preview, PropsTable, Section } from "../../docs/kit.tsx"
import Action, { source as actionSource } from "../../examples/toast/Action.tsx?example"
import PromiseToasts, { source as promiseToastsSource } from "../../examples/toast/PromiseToasts.tsx?example"
import Stacking, { source as stackingSource } from "../../examples/toast/Stacking.tsx?example"
import Types, { source as typesSource } from "../../examples/toast/Types.tsx?example"
import type { PageMeta } from "../../registry.ts"

/**
 * The page's catalog entry: its title, sidebar group, order and lead.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const meta: PageMeta = {
  title: "Toast",
  group: "Overlays",
  order: 8,
  lead: "Short messages that fade on their own.",
  uses: ["@ui-sdk/react/toast", "motion", "web-haptics"]
}

const PROPS = [
  {
    name: "toast(title, options)",
    type: "→ id",
    description: "Also toast.success / info / warning / error / loading."
  },
  {
    name: "toast.promise(fn, { loading, success, error })",
    type: "→ id",
    description: "One toast that updates as the promise settles."
  },
  { name: "description", type: "ReactNode", description: "A second, quieter line." },
  {
    name: "action",
    type: "{ label, onAction }",
    description: "A button on the toast."
  },
  {
    name: "duration",
    type: "number",
    default: "4000",
    description: "Infinity keeps it until dismissed."
  },
  {
    name: "side / align",
    type: "\"bottom\" | \"top\" / \"start\" | \"center\" | \"end\"",
    default: "\"bottom\" / \"end\"",
    description: "On Toaster."
  },
  {
    name: "maxVisible",
    type: "number",
    default: "3",
    description: "On Toaster: the rest wait, timers paused."
  }
] as const

/**
 * Renders the Toast page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export default function ToastPage() {
  return (
    <>
      <Section title="Types">
        <Preview code={typesSource}>
          <Types />
        </Preview>
      </Section>

      <Section title="Promise">
        <Preview code={promiseToastsSource}>
          <PromiseToasts />
        </Preview>
      </Section>

      <Section title="Action">
        <Preview height="lg" code={actionSource}>
          <Action />
        </Preview>
      </Section>

      <Section title="Stacking">
        <Preview code={stackingSource}>
          <Stacking />
        </Preview>
        <Note>Short messages fit their text. On narrow screens the action wraps below the message.</Note>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
