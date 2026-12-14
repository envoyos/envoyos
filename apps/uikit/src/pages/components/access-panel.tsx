import { AccessPanel } from "@envoyos/react-host/AccessPanel"
import { Button } from "@envoyos/ui/button"
import { ThemeSwitch } from "@envoyos/ui/theme"

import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Access panel",
  group: "Layout",
  lead: "A single task with a brand header and appearance controls."
}

export default function AccessPage() {
  return (
    <>
      <Section title="Shared document">
        <Preview code={"<AccessPanel embedded title=\"Design review\">{children}</AccessPanel>"}>
          <AccessPanel embedded title="Design review">
            <section>
              <p className="text-fg-muted">Review the component library and its interaction states.</p>
              <Button render={<a href="/components/surfaces" />}>View controls</Button>
            </section>
          </AccessPanel>
        </Preview>
      </Section>
      <Section title="Appearance">
        <Preview code="<ThemeSwitch labels />">
          <ThemeSwitch labels />
        </Preview>
      </Section>
    </>
  )
}
