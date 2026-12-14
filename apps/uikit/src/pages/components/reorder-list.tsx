import { AppLabel, appName, appNames } from "@envoyos/react-host/AppLabel"
import { ReorderList } from "@envoyos/ui/reorder-list"
import { useState } from "react"
import { Preview, Section } from "../../docs/kit.tsx"
import type { PageMeta } from "../../registry.ts"
export const meta: PageMeta = {
  title: "Reorder list",
  group: "Layout",
  lead: "Drag a handle or focus it and use the up and down arrows."
}
export default function ReorderPage() {
  const [values, change] = useState([...appNames])
  return (
    <Section title="Arrange applications">
      <Preview
        code={"<ReorderList label=\"Applications\" values={values} change={change} name={appName}>\n  {(app, handle) => <div>{handle}<AppLabel app={app} /></div>}\n</ReorderList>"}
      >
        <div className="w-full max-w-xs rounded-xl bg-popover p-2 shadow-popover">
          <ReorderList label="Applications" values={values} change={change} name={appName}>
            {(app, handle) => (
              <div className="flex items-center gap-2 rounded-md p-1 hover:bg-hover">
                {handle}
                <AppLabel app={app} />
              </div>
            )}
          </ReorderList>
        </div>
      </Preview>
    </Section>
  )
}
