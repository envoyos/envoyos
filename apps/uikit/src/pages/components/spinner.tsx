import { Button } from "@envoyos/ui/button"
import { SaveIcon } from "@envoyos/ui/icons"
import { Spinner } from "@envoyos/ui/spinner"
import { toast } from "@envoyos/ui/toast"
import { Effect } from "effect"

import { Preview, PropsTable, Section, Specimen } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Spinner",
  group: "Feedback",
  order: 7,
  lead: "Shows that something is loading."
}

const SIZES = [12, 16, 22, 32] as const

const save = async () => {
  await Effect.runPromise(Effect.sleep(1500))
  toast.success("Changes saved")
}

const PROPS = [
  { name: "size", type: "number", default: "16", description: "Width and height in px." },
  {
    name: "label",
    type: "string",
    description: "Accessible name. Leave unset inside a control that already says it's busy."
  }
] as const

export default function SpinnerPage() {
  return (
    <>
      <Section title="Sizes">
        <Preview code={`<Spinner size={22} />`}>
          {SIZES.map((size) => (
            <Specimen key={size} label={`${size}px`}>
              <Spinner size={size} />
            </Specimen>
          ))}
        </Preview>
      </Section>

      <Section title="In context">
        <Preview
          code={`<span className="text-info-fg"><Spinner size={14} /> Syncing changes</span>\n\n<Button onClick={save}><SaveIcon /> Save changes</Button>`}
        >
          <span className="inline-flex h-8 items-center gap-2 rounded-md text-[13px] bg-info-tint px-3 font-medium text-info-fg">
            <Spinner size={14} />
            Syncing changes
          </span>
          <span className="inline-flex h-8 items-center gap-2 rounded-md text-[13px] bg-ink px-3 font-medium text-on-ink">
            <Spinner size={14} />
            Importing files, 2 of 3
          </span>
          <span className="inline-flex h-8 items-center gap-2 rounded-md text-[13px] bg-accent-solid px-3 font-medium text-white">
            <Spinner size={14} />
            Deploying
          </span>
          <span className="inline-flex items-center gap-2 text-sm text-fg-muted">
            <Spinner size={14} label="Loading projects" />
            Loading
          </span>
          <Button onClick={save}>
            <SaveIcon aria-hidden="true" />
            Save changes
          </Button>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
