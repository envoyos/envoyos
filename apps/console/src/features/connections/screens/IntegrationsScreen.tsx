/**
 * The operations connected accounts offer, signed tool releases, and a check of one call.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bindingsAtom } from "../atoms/bindings.ts"
import { operationsAtom } from "../atoms/tools.ts"
import { ConnectionHeader } from "../components/ConnectionHeader.tsx"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { OpenApiDialog } from "../components/OpenApiDialog.tsx"
import { OperationPreview } from "../components/OperationPreview.tsx"
import { ToolReleases } from "../components/ToolReleases.tsx"
import { operationList } from "../model/listings.ts"
import type { ToolOperation } from "../model/toolOperation.ts"

function Integrations({ operations }: { operations: ReadonlyArray<ToolOperation> }) {
  const screen = useScreen()

  const items = operations.map((item) => ({
    ...item,
    access: item.approval ? "Approval required" : "Runs without approval"
  }))
  const [binding, setBinding] = useState("")
  const bindings = useAtomValue(bindingsAtom)

  const slots = AsyncResult.isSuccess(bindings) ? bindings.value.filter((row) => row.active) : []
  const selected = slots.find((row) => row.id === binding)

  return (
    <>
      <ConnectionHeader title="Tools" label="Import OpenAPI">
        {(close) => <OpenApiDialog close={close} />}
      </ConnectionHeader>
      <section className="mx-3 my-4 grid min-w-0 gap-3 @min-[720px]:mx-[22px]">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-full max-w-md">
            <Choice
              label="Run a connected tool"
              options={slots.map((row) => ({ id: row.id, name: [row.slot, row.provider, row.target].join(" / ") }))}
              value={binding}
              change={setBinding}
            />
          </div>
          <a href={screen.href("bindings")} className="py-2 text-accent-700">Manage app access</a>
          <a href={screen.href("executions")} className="py-2 text-accent-700">History</a>
        </div>
        <ToolReleases />
        {selected && <OperationPreview key={selected.id + selected.revision} binding={selected} />}
      </section>
      <Collection listing={operationList} rows={items} />
    </>
  )
}

/**
 * List every operation the connected accounts offer.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function IntegrationsScreen() {
  return (
    <QueryState atom={operationsAtom} name="tools" pending={<ConnectionsSkeleton />}>
      {(operations) => <Integrations operations={operations} />}
    </QueryState>
  )
}
