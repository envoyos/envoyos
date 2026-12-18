import { useQuery } from "@envoyos/react/Requests"
import { useState } from "react"
import { Choice } from "../../../components/Choice.tsx"
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { OperationPreview } from "../components/OperationPreview.tsx"
import { ToolReleases } from "../components/ToolReleases.tsx"

/** @stability unstable */
export function IntegrationsScreen() {
  const screen = useScreen()
  const items = screen.rows.map((item) => ({ ...item, access: item.approval ? "Approval required" : "Read access" }))

  const [binding, setBinding] = useState("")
  const { result } = useQuery(screen.operator.list({ ...screen.view, page: "bindings", id: "", before: "" }))
  const slots = result._tag === "Success" ? result.value.filter((row) => row.active) : []
  const selected = slots.find((row) => row.id === binding)
  return (
    <>
      <section className="mx-4 my-3 grid gap-3">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-full max-w-md">
            <Choice
              label="Run a connected tool"
              options={slots.map((row) => ({
                id: String(row.id),
                name: [row.slot, row.provider, row.target].join(" / ")
              }))}
              value={binding}
              change={setBinding}
            />
          </div>
          <a href={screen.href("bindings")} className="py-2 text-accent-700">Manage app access</a>
          <a href={screen.href("executions")} className="py-2 text-accent-700">History</a>
        </div>
        <ToolReleases />
        {selected && <OperationPreview key={binding + String(selected.revision)} binding={selected} />}
      </section>
      <Collection {...screen} rows={items} />
    </>
  )
}
