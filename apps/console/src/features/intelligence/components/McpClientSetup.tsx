/**
 * Request-specific OAuth consent. Grant only the choices still present at submission.
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { installation, origins } from "@envoyos/react/Branding"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRightIcon, KeyRoundIcon, MonitorIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { useRouteContext } from "@tanstack/react-router"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useMemo } from "react"

import { useWrite } from "../../../hooks/useWrite.ts"
import type { ConsoleContext } from "../../../routes/__root.tsx"
import { agentBindingsAtom } from "../atoms/agents.ts"
import { consentMcp, consentRequestAtom, mcpCatalogueAtom } from "../atoms/mcp.ts"
import { consentSelection, mcpClientForm } from "../model/mcpClientForm.ts"
import { applicationPermissions, connectedPermissions } from "../model/mcpPermissions.ts"
import { McpPermissions } from "./McpPermissions.tsx"

/**
 * Review the requesting client and delegate only the selected operations and content.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpClientSetup({ request, close }: { request: string; close: () => void }) {
  const { operator }: ConsoleContext = useRouteContext({ from: "__root__" })
  const pending = useAtomValue(consentRequestAtom(request))
  const catalogue = useAtomValue(mcpCatalogueAtom)
  const refreshTools = useAtomRefresh(mcpCatalogueAtom)
  const bindings = useAtomValue(agentBindingsAtom)
  const refreshBindings = useAtomRefresh(agentBindingsAtom)
  const unavailable = AsyncResult.isFailure(catalogue) || AsyncResult.isFailure(bindings)
  const loading = AsyncResult.isInitial(catalogue) || AsyncResult.isInitial(bindings)
  const catalogueItems = AsyncResult.isSuccess(catalogue) ? catalogue.value : undefined
  const bindingItems = AsyncResult.isSuccess(bindings) ? bindings.value : undefined
  const context = useMemo(() => ({
    native: applicationPermissions(catalogueItems ?? []),
    connected: connectedPermissions(bindingItems ?? [])
  }), [catalogueItems, bindingItems])
  const { native, connected: operations } = context
  const schema = useMemo(() => mcpClientForm(context), [context])
  const consent = useWrite(consentMcp)

  // Preview has no client to return to, so it goes back to the dashboard.
  const finish = (exit: Exit.Exit<{ readonly redirect: string }, unknown>) => {
    if (Exit.isFailure(exit)) return
    if (operator.preview) close()
    else location.replace(exit.value.redirect)
  }

  const form = useForm({
    defaultValues: { selected: [] as ReadonlyArray<string> },
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      consent.submit({ decision: "approve", registration: { request, ...Schema.decodeSync(schema)(value) } })
        .then(finish)
  })

  if (AsyncResult.isInitial(pending)) return <div role="status" className="p-5">Loading access request…</div>
  if (!AsyncResult.isSuccess(pending)) {
    return <p role="alert" className="p-5">This request is unavailable. Start a new connection from your client.</p>
  }

  const client = pending.value
  const login = origins("app").api + "/system/login?destination=console&authorize=" + request

  return (
    <form
      aria-label="Review MCP access"
      className="@container min-w-0"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Subscribe selector={(state) => state.values.selected}>
        {(keys) => {
          const { available, selected, items, limit } = consentSelection(context, keys)
          const writes = items.filter((item) => item.write).length

          return (
            <>
              {(!client.fresh || consent.failure) && (
                <p role="alert" className="px-4 pt-4 text-danger">
                  {client.fresh ? "Couldn’t complete the request. " : "Verify your identity to allow access. "}
                  <a href={login} className="underline">Sign in again</a>
                </p>
              )}
              <div className="grid min-w-0 gap-6 px-3 py-6 @min-[480px]:p-6">
                <section aria-label="Client" className="flex min-w-0 flex-col items-center gap-2 wrap-anywhere">
                  <div className="mb-2 flex items-center" aria-hidden="true">
                    <span className="grid size-14 place-items-center rounded-2xl border border-hairline bg-panel text-accent shadow-sm">
                      <MonitorIcon size={26} />
                    </span>
                    <span className="w-6 border-t border-dashed border-icon" />
                    <ShieldCheckIcon size={18} className="mx-1 text-fg-muted" />
                    <span className="w-6 border-t border-dashed border-icon" />
                    <span className="grid size-14 place-items-center rounded-2xl border border-hairline bg-panel shadow-sm">
                      <IdentityMark app="home" size={34} />
                    </span>
                  </div>
                  <h1 className="max-w-full text-center text-xl font-semibold tracking-tight">
                    <bdi>{client.name}</bdi>
                  </h1>
                  <p className="text-center text-fg-muted">
                    Requests MCP access to{" "}
                    <strong className="font-medium text-fg">{installation?.name ?? "your workspace"}</strong>
                  </p>
                  <dl className="mt-3 grid w-full min-w-0 gap-3 rounded-xl bg-panel px-4 py-3 text-xs">
                    <div className="flex flex-col gap-1.5 @min-[480px]:flex-row @min-[480px]:justify-between">
                      <dt className="flex shrink-0 items-center gap-2 text-fg-muted">
                        <KeyRoundIcon size={14} />Client ID
                      </dt>
                      <dd className="font-mono @min-[480px]:text-end">
                        <bdi dir="ltr">{client.clientId}</bdi>
                      </dd>
                    </div>
                    <div className="flex flex-col gap-1.5 @min-[480px]:flex-row @min-[480px]:justify-between">
                      <dt className="flex shrink-0 items-center gap-2 text-fg-muted">
                        <ArrowUpRightIcon size={14} />Return address
                      </dt>
                      <dd className="font-mono @min-[480px]:text-end">
                        <bdi dir="ltr">{client.redirect}</bdi>
                      </dd>
                    </div>
                  </dl>
                </section>
                {unavailable ?
                  (
                    <div role="alert" className="flex flex-wrap items-center gap-2 text-xs">
                      Couldn’t load all tools.
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          if (AsyncResult.isFailure(catalogue)) refreshTools()
                          if (AsyncResult.isFailure(bindings)) refreshBindings()
                        }}
                      >
                        Retry
                      </Button>
                    </div>
                  ) :
                  loading ?
                  (
                    <div role="status" className="grid gap-4">
                      <span className="sr-only">Loading tools</span>
                      <SkeletonBox width="50%" height={32} />
                      <SkeletonBox width="100%" height={220} />
                    </div>
                  ) :
                  !available.size ?
                  (
                    <div className="grid justify-items-center gap-2 rounded-xl border border-hairline px-4 py-10 text-center">
                      <KeyRoundIcon size={20} className="text-icon" />
                      <p className="font-medium">No permissions available</p>
                      <p className="text-xs text-fg-muted">
                        Enable MCP in an app or grant access to a connected account.
                      </p>
                    </div>
                  ) :
                  (
                    <McpPermissions
                      items={native}
                      connected={operations}
                      selected={selected}
                      change={(next) => form.setFieldValue("selected", next)}
                    />
                  )}
              </div>
              <header className="sticky bottom-0 z-10 rounded-b-2xl border-t border-hairline bg-panel px-3 py-3 @min-[480px]:px-6">
                <div className="flex w-full flex-wrap items-center justify-end gap-2">
                  <span role="status" className="mr-auto min-w-0 text-xs text-fg-muted tabular-nums">
                    <span>{selected.size} selected</span>{" "}
                    {writes > 0 && (
                      <span className="block text-warning-fg @min-[380px]:ml-2 @min-[380px]:inline">
                        {writes} write {writes === 1 ? "tool" : "tools"}
                      </span>
                    )}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={consent.pending}
                    onClick={() => void consent.submit({ decision: "deny", request }).then(finish)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    loading={consent.pending}
                    disabled={!client.fresh || consent.pending || unavailable || loading || !selected.size || !!limit}
                  >
                    Allow access
                  </Button>
                </div>
                {limit && <p role="alert" className="w-full text-xs text-warning-fg">{limit}</p>}
              </header>
            </>
          )
        }}
      </form.Subscribe>
    </form>
  )
}
