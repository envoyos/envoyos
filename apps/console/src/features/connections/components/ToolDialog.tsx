/**
 * One tool: what it does, which apps can use it, and a place to try it.
 * @stability unstable
 * @since 0.0.1
 */
import { AppMark } from "@envoyos/react-host/AppLabel"
import { useAtomValue } from "@envoyos/react/Runtime"
import { buttonVariants } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Identifier } from "@envoyos/ui/identifier"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { accountsAtom } from "../atoms/accounts.ts"
import { serviceAppsAtom } from "../atoms/apps.ts"
import { bindingsAtom } from "../atoms/bindings.ts"
import type { OperationRow } from "../model/listings.tsx"
import { AccountMark } from "./AccountMark.tsx"
import { ToolTry } from "./ToolTry.tsx"

/**
 * Try `operation`, or any tool an app may use when it is absent.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ToolDialog({ operation, close }: { operation?: OperationRow | undefined; close: () => void }) {
  const { href } = useScreen()
  const bindings = Option.getOrElse(AsyncResult.value(useAtomValue(bindingsAtom)), () => [])
  const apps = Option.getOrElse(AsyncResult.value(useAtomValue(serviceAppsAtom)), () => [])
  const accounts = Option.getOrElse(AsyncResult.value(useAtomValue(accountsAtom)), () => [])
  const usable = bindings.filter((row) => row.active && (!operation || row.operations.includes(operation.name)))
  const [picked, pick] = useState("")

  const binding = usable.find((row) => row.id === picked) ?? usable[0]

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent className="sm:w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5">
            {operation && <AccountMark provider={operation.provider} large />}
            {operation ? operation.description || operation.name : "Try a tool"}
          </DialogTitle>
          {operation && <DialogDescription>{operation.effect}. {operation.access}.</DialogDescription>}
        </DialogHeader>
        <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
          {binding
            ? (
              <>
                <Choice
                  label="Run as"
                  value={binding.id}
                  options={usable.map((row) => {
                    const app = apps.find((item) => item.id === row.app)
                    const account = accounts.find((item) => item.id === row.connection)

                    return {
                      id: row.id,
                      name: [app?.name ?? row.app, account?.label, row.kind === "account" ? "" : row.targetLabel]
                        .filter(Boolean).join(", "),
                      icon: <AppMark app={app?.slug ?? row.app} />
                    }
                  })}
                  change={pick}
                />
                <ToolTry
                  key={binding.id + binding.revision + (operation?.name ?? "")}
                  binding={binding}
                  operation={operation?.name}
                />
              </>
            )
            : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-fg-muted">No app can use {operation ? "this" : "a tool"} yet.</span>
                <a className={buttonVariants({ size: "sm", variant: "secondary" })} href={href("bindings")}>
                  Give access
                </a>
              </div>
            )}
          {operation && (
            <span className="flex items-center gap-2 text-xs text-fg-muted">
              Name <Identifier value={operation.name} />
            </span>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}
