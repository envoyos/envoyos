/**
 * What apps asked connected services to do, with the ones that wait for the owner first.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button, buttonVariants } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { PlusIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { executionsAtom } from "../atoms/approvals.ts"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { ExecutionDetails } from "../components/ExecutionDetails.tsx"
import { SavedRequests } from "../components/SavedRequests.tsx"
import { SaveRequestDialog } from "../components/SaveRequestDialog.tsx"
import { executionList, executionRecord, type ExecutionRow } from "../model/listings.tsx"
import { type Execution, executionRow } from "../model/toolOperation.ts"

function Waiting({ rows }: { rows: ReadonlyArray<ExecutionRow> }) {
  const { href } = useScreen()
  const format = useFormat()

  if (!rows.length) return null

  return (
    <SettingsList title="Needs your OK">
      {rows.map((row) => (
        <SettingsRow
          key={row.id}
          icon={<AppMark app={row.app} />}
          title={row.name}
          hint={row.connectedTo + ", " + format.ago(row.started, Date.now())}
        >
          <a
            className={buttonVariants({ size: "sm" })}
            aria-label={"Review " + row.name}
            href={href("executions", row.id)}
          >
            Review
          </a>
        </SettingsRow>
      ))}
    </SettingsList>
  )
}

function Executions({ executions }: { executions: ReadonlyArray<Execution> }) {
  const { view } = useScreen()
  const accounts = Option.getOrElse(AsyncResult.value(useAtomValue(accountsAtom)), () => [])
  const [saving, save] = useState(false)

  const rows = executions.map((execution) =>
    executionRow(execution, accounts.find(({ id }) => id === execution.connection)?.label ?? "Removed account")
  )
  const selected = view.id ? rows.find(({ id }) => id === view.id) : undefined

  return (
    <>
      <ResourceList
        listing={executionList}
        record={executionRecord}
        header={
          <PageColumn kind="list" className="grid gap-6 pb-3 empty:hidden">
            <Waiting rows={rows.filter((row) => row.state === "pending" || row.state === "unknown")} />
            <SavedRequests />
          </PageColumn>
        }
        rows={rows}
        selected={selected}
        action={rows.length > 0 && (
          <Button size="sm" variant="secondary" onClick={() => save(true)}>
            <PlusIcon size={14} />
            New saved request
          </Button>
        )}
        inspector={selected && <ExecutionDetails key={selected.id} execution={selected} />}
      />
      {saving && <SaveRequestDialog close={() => save(false)} />}
    </>
  )
}

/**
 * List requests, newest first. The open request renders its review.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ExecutionsScreen() {
  return (
    <QueryState atom={executionsAtom} name="requests" pending={<ConnectionsSkeleton />}>
      {(executions) => <Executions executions={executions} />}
    </QueryState>
  )
}
