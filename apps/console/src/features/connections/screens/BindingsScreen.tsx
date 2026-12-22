/**
 * App grants to connected accounts, with the open grant beside the list.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { bindingsAtom } from "../atoms/bindings.ts"
import { BindingDialog } from "../components/BindingDialog.tsx"
import { ConnectionHeader } from "../components/ConnectionHeader.tsx"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { type Binding, bindingRow } from "../model/binding.ts"
import { bindingList } from "../model/listings.ts"

function Bindings({ bindings }: { bindings: ReadonlyArray<Binding> }) {
  const { bindingId } = useParams({ strict: false })
  const rows = bindings.map(bindingRow)

  return (
    <ResourceList
      listing={bindingList}
      header={
        <ConnectionHeader title="Application grants" label="Grant access">
          {(close) => <BindingDialog close={close} />}
        </ConnectionHeader>
      }
      rows={rows}
      selected={rows.find(({ id }) => id === bindingId)}
    />
  )
}

/**
 * List the owner's app grants. The open grant's route renders its controls.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BindingsScreen() {
  return (
    <QueryState atom={bindingsAtom} name="app access" pending={<ConnectionsSkeleton />}>
      {(bindings) => <Bindings bindings={bindings} />}
    </QueryState>
  )
}
