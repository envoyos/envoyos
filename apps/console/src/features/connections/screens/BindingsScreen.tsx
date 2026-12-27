/**
 * Which app uses which account, and what it may do there.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { PlusIcon } from "@envoyos/ui/icons"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { accountsAtom } from "../atoms/accounts.ts"
import { serviceAppsAtom } from "../atoms/apps.ts"
import { bindingsAtom } from "../atoms/bindings.ts"
import { operationsAtom } from "../atoms/tools.ts"
import { BindingDialog } from "../components/BindingDialog.tsx"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { type Binding, bindingRow } from "../model/binding.ts"
import { bindingList, bindingRecord } from "../model/listings.tsx"

function Bindings({ bindings }: { bindings: ReadonlyArray<Binding> }) {
  const { bindingId } = useParams({ strict: false })
  const accounts = Option.getOrElse(AsyncResult.value(useAtomValue(accountsAtom)), () => [])
  const apps = Option.getOrElse(AsyncResult.value(useAtomValue(serviceAppsAtom)), () => [])
  const operations = Option.getOrElse(AsyncResult.value(useAtomValue(operationsAtom)), () => [])
  const [adding, add] = useState(false)

  const now = Date.now()
  const rows = bindings.map((binding) =>
    bindingRow(binding, {
      app: apps.find(({ id }) => id === binding.app)?.name ?? binding.app,
      account: accounts.find(({ id }) => id === binding.connection),
      operations,
      now
    })
  )

  return (
    <>
      <ResourceList
        listing={bindingList}
        record={bindingRecord}
        rows={rows}
        selected={rows.find(({ id }) => id === bindingId)}
        action={
          <Button size="sm" onClick={() => add(true)}>
            <PlusIcon size={14} />
            Give access
          </Button>
        }
      />
      {adding && <BindingDialog close={() => add(false)} />}
    </>
  )
}

/**
 * List the owner's app access. The open one's route renders its page.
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
