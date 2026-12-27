/**
 * What apps can do in connected services, one row for each tool.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { Alert } from "@envoyos/ui/alert"
import { Button } from "@envoyos/ui/button"
import { DropdownMenuItem } from "@envoyos/ui/dropdown-menu"
import { PlusIcon } from "@envoyos/ui/icons"
import { AsyncResult } from "effect/reactivity"
import { useMemo, useState } from "react"

import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { RowMenu } from "../../../components/RowMenu.tsx"
import { accountsAtom } from "../atoms/accounts.ts"
import { operationsAtom, toolPackagesAtom } from "../atoms/tools.ts"
import { ConnectDialog } from "../components/ConnectDialog.tsx"
import { ConnectionsSkeleton } from "../components/ConnectionsSkeleton.tsx"
import { ToolDialog } from "../components/ToolDialog.tsx"
import { ToolReleases } from "../components/ToolReleases.tsx"
import { operationList, type OperationRow } from "../model/listings.tsx"
import { operationRow, type ToolOperation } from "../model/toolOperation.ts"

function Integrations({ operations, providers }: {
  operations: ReadonlyArray<ToolOperation>
  /** The services with an account. The others' tools would bury these. */
  providers: ReadonlySet<string>
}) {
  const [open, setOpen] = useState<"api" | "try" | "releases" | OperationRow>()
  const packages = useAtomValue(toolPackagesAtom)
  const rows = useMemo(
    () => {
      const offered = operations.filter((operation) => providers.has(operation.provider))
      const own = offered.filter((operation) => operation.provider === "openapi")

      // The APIs the owner added come first. One service can fill the first page by itself.
      return [...own, ...offered.filter((operation) => operation.provider !== "openapi")].map(operationRow)
    },
    [operations, providers]
  )
  const listing = useMemo(() => ({
    ...operationList,
    Label: ({ row }: { row: OperationRow }) => (
      <button
        type="button"
        className="focus-ring block max-w-[28rem] cursor-pointer truncate rounded-sm text-left text-[13px] font-medium after:absolute after:inset-0"
        onClick={() => setOpen(row)}
      >
        {row.description || row.name}
      </button>
    )
  }), [])

  const waiting = AsyncResult.isSuccess(packages) ? packages.value.filter((row) => row.state === "draft").length : 0
  const close = () => setOpen(undefined)

  return (
    <>
      {waiting > 0 && (
        <div className="px-3 pt-3 @min-[720px]:px-[22px]">
          <Alert
            action={<Button size="sm" variant="secondary" onClick={() => setOpen("releases")}>Review</Button>}
          >
            {waiting === 1 ? "A signed tool release needs your OK." : waiting + " signed tool releases need your OK."}
          </Alert>
        </div>
      )}
      <Collection
        listing={listing}
        rows={rows}
        action={
          <>
            <RowMenu label="tools">
              <DropdownMenuItem onSelect={() => setOpen("try")}>Try a tool</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setOpen("releases")}>Signed tools</DropdownMenuItem>
            </RowMenu>
            <Button size="sm" onClick={() => setOpen("api")}>
              <PlusIcon size={14} />
              Add an API
            </Button>
          </>
        }
      />
      {open === "api" && <ConnectDialog provider="openapi" close={close} />}
      {open === "try" && <ToolDialog close={close} />}
      {open === "releases" && <ToolReleases close={close} />}
      {typeof open === "object" && <ToolDialog operation={open} close={close} />}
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
      {(operations) => (
        <QueryState atom={accountsAtom} name="tools" pending={<ConnectionsSkeleton />}>
          {(accounts) => (
            <Integrations
              operations={operations}
              providers={new Set(accounts.map((account) => account.provider))}
            />
          )}
        </QueryState>
      )}
    </QueryState>
  )
}
