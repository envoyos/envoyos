import { providers } from "@envoyos/protocol/AI"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@envoyos/ui/dropdown-menu"
import { EllipsisIcon, KeyRound, PlusIcon, ShieldCheck } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Redacted } from "effect"
import { Atom } from "effect/reactivity"
import { type ReactNode, useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, title } from "../../../lib/records.ts"
import { ProviderPicker } from "./ModelPicker.tsx"

import { providerName } from "../model/providerName.ts"

const actions = {
  add: "Add provider",
  rotate: "Rotate key",
  test: "Test connection",
  enable: "Enable connection",
  disable: "Disable connection"
}
type Action = keyof typeof actions

/** @stability unstable */
export function SetupMenu({ row, children }: { row: Entry; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        bare
        aria-label={"Actions for " + title(row)}
        className="focus-ring inline-grid size-6 place-items-center rounded-md text-fg-muted hover:bg-selected hover:text-fg"
      >
        <EllipsisIcon size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}

/** @stability unstable */
export function ProviderSetup({ row }: { row?: Entry }) {
  const [action, setAction] = useState<Action>()
  return (
    <>
      {row ?
        (
          <SetupMenu row={row}>
            {row.enabled === true && (
              <DropdownMenuItem onSelect={() => setAction("test")}>Test connection</DropdownMenuItem>
            )}
            {row.enabled === true && (
              <DropdownMenuItem onSelect={() => setAction("rotate")}>Rotate key</DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setAction(row.enabled ? "disable" : "enable")}>
              {row.enabled ? "Disable" : "Enable"} connection
            </DropdownMenuItem>
          </SetupMenu>
        ) :
        (
          <Button size="sm" onClick={() => setAction("add")}>
            <PlusIcon size={14} />Add provider
          </Button>
        )}
      {action && <ProviderDialog action={action} row={row ?? {}} close={() => setAction(undefined)} />}
    </>
  )
}

function ProviderDialog({ action, row, close }: { action: Action; row: Entry; close: () => void }) {
  const { operator, view } = useScreen()
  const command = operator.command(
    action === "add" ? "addConnection" : action === "test" ? "testConnection" : "updateConnection"
  )
  const { result, submit } = useMutation(command)
  const needsKey = action === "add" || action === "rotate"
  const success = result._tag === "Success"
  const [selection, setSelection] = useState<string>("anthropic")
  const [invalid, setInvalid] = useState(false)
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (next || result.waiting) return
        if (success && action !== "test") operator.list(view).invalidate()
        command.registry.set(command.atom, Atom.Reset)
        close()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound size={16} className="text-icon" />
            {actions[action]}
          </DialogTitle>
          <DialogDescription>
            {action === "add"
              ? "Choose a provider and name this connection."
              : title(row) + " · " + providerName(String(row.provider))}
          </DialogDescription>
        </DialogHeader>
        {success ?
          (
            <>
              <DialogBody>
                {action === "test" && Array.isArray(result.value) ?
                  (
                    <>
                      <p role="status">
                        {operator.preview ? "Preview inventory" : "Connection verified"} · {result.value.length}{" "}
                        models returned
                      </p>
                      <ul className="mt-3 max-h-60 overflow-auto overscroll-contain divide-y divide-hairline rounded-lg border border-hairline break-all font-mono text-xs text-fg-muted [&_li]:px-3 [&_li]:py-2">
                        {result.value.map((model) => <li key={model}>{model}</li>)}
                      </ul>
                    </>
                  ) :
                  <p role="status">Connection saved.</p>}
              </DialogBody>
              <DialogFooter>
                <DialogClose>Done</DialogClose>
              </DialogFooter>
            </>
          ) :
          (
            <form
              className="flex min-h-0 flex-col"
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                const provider = row.provider ?? selection
                const name = String(form.get("name") ?? "").trim()
                const secret = operator.preview ? "preview" : String(form.get("secret") ?? "").trim()
                if ((needsKey && !secret) || (action === "add" && !name)) return setInvalid(true)
                const payload = action === "add"
                  ? { name, provider, key: Redacted.make(secret) }
                  : action === "rotate"
                  ? { id: row.id, provider, key: Redacted.make(secret) }
                  : action === "test"
                  ? { id: row.id, provider }
                  : { id: row.id, provider, enabled: action === "enable" }
                const input = event.currentTarget.elements.namedItem("secret")
                if (input instanceof HTMLInputElement) input.value = ""
                setInvalid(false)
                submit({ key: crypto.randomUUID(), value: "", row: payload })
              }}
            >
              <DialogBody className="grid gap-4">
                {action === "add" && (
                  <>
                    <ProviderPicker
                      label="Provider"
                      value={selection}
                      change={setSelection}
                      options={providers.literals.filter((id) => id !== "ollama").map((id) => ({
                        id,
                        name: providerName(id),
                        provider: id,
                        enabled: true
                      }))}
                    />
                    <label className="grid min-w-0 gap-1.5">
                      Connection name<Input name="name" required maxLength={80} placeholder="Production" />
                    </label>
                  </>
                )}
                {needsKey && (
                  <label className="grid min-w-0 gap-1.5">
                    {action === "rotate" ? "New API key" : "API key"}
                    <Input
                      name="secret"
                      type="password"
                      required={!operator.preview}
                      disabled={operator.preview}
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={4096}
                      placeholder={operator.preview ? "Preview uses a simulated key" : "Paste an API key"}
                    />
                  </label>
                )}
                {needsKey && (
                  <div className="flex items-center gap-2 rounded-md bg-field px-3 py-2.5 text-xs text-fg-muted">
                    <ShieldCheck size={16} className="shrink-0" />Keys stay encrypted in the vault. Apps only receive
                    model access.
                  </div>
                )}
                {action === "rotate" && <p>All linked profiles will use this key for future requests.</p>}
                {action === "test" && <p>Request the model inventory without sending a prompt.</p>}
                {action === "disable" && <p>Linked profiles will stop accepting new requests.</p>}
                {action === "enable" && <p>Linked profiles will be able to use this connection again.</p>}
                {invalid && <p role="alert">Enter a name and a valid key.</p>}
                {result._tag === "Failure" && (
                  <p role="alert">
                    {action === "test"
                      ? "Couldn’t list models. Check the key and model permissions."
                      : "Couldn’t save. Check the connection name and refresh your owner session."}
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                <DialogClose>Cancel</DialogClose>
                <Button type="submit" disabled={result.waiting}>{result.waiting ? "Working…" : actions[action]}</Button>
              </DialogFooter>
            </form>
          )}
      </DialogContent>
    </Dialog>
  )
}
