/**
 * One request: what it sends, and the owner's answer.
 * @stability unstable
 * @since 0.0.1
 */
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Exit, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { decideOperation, resumeTool, reviewAtom } from "../atoms/approvals.ts"
import { bindingsAtom } from "../atoms/bindings.ts"
import { targetName } from "../model/access.ts"
import type { ExecutionRow } from "../model/listings.tsx"
import type { Execution } from "../model/toolOperation.ts"
import { AccountName } from "./RecordCells.tsx"
import { RecordDetails } from "./RecordDetails.tsx"
import { RequestInput } from "./RequestInput.tsx"

type Decision = "approve" | "reject" | "confirmed" | "absent"

function Decide({ execution, digest, actions }: {
  execution: Execution
  digest: string
  actions: ReadonlyArray<readonly [Decision, string]>
}) {
  const { notify } = useScreen()
  const decision = useWrite(decideOperation(execution.id))
  const [chosen, choose] = useState<Decision>()

  return (
    <>
      {actions.map(([action, label], index) => (
        <Button
          key={action}
          size="sm"
          variant={index === actions.length - 1 ? "primary" : "secondary"}
          loading={decision.pending && chosen === action}
          disabled={decision.pending}
          onClick={() => {
            choose(action)
            void decision.submit({ digest, action }).then((exit) => {
              if (Exit.isSuccess(exit)) notify(action === "reject" ? "Request rejected" : "Answer saved")
            })
          }}
        >
          {label}
        </Button>
      ))}
      {decision.message() && <p role="alert" className="w-full text-xs text-danger-fg">{decision.message()}</p>}
    </>
  )
}

// The owner approves the exact input on screen, so the buttons wait for it.
function Pending({ execution }: { execution: Execution }) {
  const result = useAtomValue(reviewAtom(execution.id))
  const refresh = useAtomRefresh(reviewAtom(execution.id))

  if (AsyncResult.isFailure(result)) {
    return (
      <Alert
        tone="danger"
        action={<Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>}
      >
        Couldn’t load what this request sends.
      </Alert>
    )
  }

  const review = AsyncResult.isSuccess(result) ? result.value : undefined

  return (
    <SettingsList title="What it sends" level={3}>
      <div className="px-4 py-3">
        {review
          ? <RequestInput input={review.request.input} />
          : (
            <div role="status" className="grid gap-2 py-1">
              <span className="sr-only">Loading the request</span>
              <SkeletonBox width="60%" height={12} />
              <SkeletonBox width="40%" height={12} />
            </div>
          )}
      </div>
      {review && (
        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3">
          <Decide
            execution={execution}
            digest={review.receipt.digest}
            actions={[["reject", "Reject"], ["approve", "Approve"]]}
          />
        </div>
      )}
    </SettingsList>
  )
}

function Unknown({ execution }: { execution: Execution }) {
  return (
    <SettingsList title="Did it happen?" level={3}>
      <SettingsRow
        title="The service never answered"
        hint="Check there first. Running it again could do it twice."
      >
        {execution.digest && (
          <Decide
            execution={execution}
            digest={execution.digest}
            actions={[["absent", "No, allow it again"], ["confirmed", "Yes, it happened"]]}
          />
        )}
      </SettingsRow>
    </SettingsList>
  )
}

function Resume({ execution }: { execution: Execution }) {
  const { notify } = useScreen()
  const resume = useWrite(resumeTool(execution.id))

  return (
    <Alert
      tone={resume.message() ? "danger" : "success"}
      action={
        <Button
          size="sm"
          loading={resume.pending}
          disabled={resume.pending}
          onClick={() =>
            void resume.submit({ app: execution.app, binding: execution.binding }).then((exit) => {
              if (Exit.isSuccess(exit)) notify("Done")
            })}
        >
          Run it
        </Button>
      }
    >
      {resume.message() ?? "You approved this. It’s ready to run."}
    </Alert>
  )
}

/**
 * The review of a request that waits for the owner, then what it was.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ExecutionDetails({ execution }: { execution: ExecutionRow }) {
  const { href } = useScreen()
  const format = useFormat()
  const accounts = Option.getOrElse(AsyncResult.value(useAtomValue(accountsAtom)), () => [])
  const bindings = Option.getOrElse(AsyncResult.value(useAtomValue(bindingsAtom)), () => [])

  const account = accounts.find(({ id }) => id === execution.connection)
  const binding = bindings.find(({ id }) => id === execution.binding)

  return (
    <div className="grid gap-6">
      {execution.source === "You" && execution.state === "approved" && <Resume execution={execution} />}
      {execution.state === "pending" && <Pending execution={execution} />}
      {execution.state === "unknown" && <Unknown execution={execution} />}
      <SettingsList>
        <SettingsRow title="App">
          <AppLabel app={execution.app} />
        </SettingsRow>
        <SettingsRow title="Account">
          {account
            ? (
              <a className="inline-flex min-w-0 underline-offset-2 hover:underline" href={href("accounts", account.id)}>
                <AccountName provider={account.provider}>{account.label}</AccountName>
              </a>
            )
            : execution.connectedTo}
        </SettingsRow>
        {binding && binding.kind !== "account" && (
          <SettingsRow title={targetName(binding.kind)}>
            <span className="wrap-anywhere">{binding.targetLabel ?? binding.target}</span>
          </SettingsRow>
        )}
        <SettingsRow title="Asked by">{execution.source}</SettingsRow>
        <SettingsRow title="Asked">
          <span className="tabular-nums">{format.dateTime(execution.started)}</span>
        </SettingsRow>
      </SettingsList>
      <RecordDetails
        rows={[
          ["Tool", execution.operation],
          ["Target", execution.target],
          ["ID", <Identifier key="id" value={execution.id} />]
        ]}
      />
    </div>
  )
}
