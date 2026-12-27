/**
 * Request-specific OAuth consent. Grant only the choices still present at submission.
 * @stability unstable
 * @since 0.0.1
 */
import type { ConsentRequest } from "@envoyos/api/Mcp"
import { Changes, systemApp } from "@envoyos/protocol/Mcp"
import { AppIdentities, appName } from "@envoyos/react-host/AppLabel"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { installation, origins } from "@envoyos/react/Branding"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRightIcon, KeyRoundIcon, MonitorIcon, ShieldCheckIcon } from "@envoyos/ui/icons"
import { RadioCard, RadioGroup } from "@envoyos/ui/radio-group"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { useForm } from "@tanstack/react-form"
import { Exit, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ReactNode, use, useMemo } from "react"

import { useWrite } from "../../../hooks/useWrite.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { bindingsAtom } from "../../connections/atoms/bindings.ts"
import { operationsAtom } from "../../connections/atoms/tools.ts"
import { consentMcp, consentRequestAtom, mcpCatalogueAtom } from "../atoms/mcp.ts"
import { consentSelection, initialConsent, type McpClientContext, mcpClientForm } from "../model/mcpClientForm.ts"
import {
  applicationPermissions,
  connectedPermissions,
  type PermissionGroup,
  permissionGroups,
  reachSentence
} from "../model/mcpPermissions.ts"
import { McpPermissions } from "./McpPermissions.tsx"

type Request = typeof ConsentRequest.Type

function Client({ client }: { client: Request }) {
  return (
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
        Requests MCP access to <strong className="font-medium text-fg">{installation?.name ?? "your workspace"}</strong>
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
  )
}

/**
 * Review the requesting client and delegate only the selected operations and content.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function McpClientSetup({ request }: { request: string }) {
  const pending = useAtomValue(consentRequestAtom(request))
  const catalogue = useAtomValue(mcpCatalogueAtom)
  const refreshTools = useAtomRefresh(mcpCatalogueAtom)
  const bindings = useAtomValue(bindingsAtom)
  const refreshBindings = useAtomRefresh(bindingsAtom)
  const operations = useAtomValue(operationsAtom)
  const refreshOperations = useAtomRefresh(operationsAtom)

  const failed = AsyncResult.isFailure(catalogue) || AsyncResult.isFailure(bindings) ||
    AsyncResult.isFailure(operations)
  const catalogueItems = AsyncResult.isSuccess(catalogue) ? catalogue.value : undefined
  const bindingItems = AsyncResult.isSuccess(bindings) ? bindings.value : undefined
  const operationItems = AsyncResult.isSuccess(operations) ? operations.value : undefined
  const context = useMemo((): McpClientContext | undefined =>
    catalogueItems && bindingItems && operationItems && {
      native: applicationPermissions(catalogueItems),
      connected: connectedPermissions(bindingItems, operationItems)
    }, [catalogueItems, bindingItems, operationItems])

  if (AsyncResult.isInitial(pending)) return <div role="status" className="p-5">Loading access request…</div>
  if (!AsyncResult.isSuccess(pending)) {
    return <p role="alert" className="p-5">This request is unavailable. Start a new connection from your client.</p>
  }

  const client = pending.value
  if (context) return <Consent request={request} client={client} context={context} />

  return (
    <div className="@container min-w-0">
      <div className="grid min-w-0 gap-6 px-3 py-6 @min-[480px]:p-6">
        <Client client={client} />
        {failed ?
          (
            <div role="alert" className="flex flex-wrap items-center gap-2 text-xs">
              Couldn’t load all tools.
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  if (AsyncResult.isFailure(catalogue)) refreshTools()
                  if (AsyncResult.isFailure(bindings)) refreshBindings()
                  if (AsyncResult.isFailure(operations)) refreshOperations()
                }}
              >
                Retry
              </Button>
            </div>
          ) :
          (
            <div role="status" className="grid gap-4">
              <span className="sr-only">Loading tools</span>
              <SkeletonBox width="60%" height={20} />
              <SkeletonBox width="100%" height={132} />
            </div>
          )}
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid min-w-0 gap-2">
      <h2 className="font-medium">{title}</h2>
      {children}
    </section>
  )
}

const isChanges = Schema.is(Changes)

// The form mounts once every list has loaded, so it opens with its whole selection in place.
function Consent({ request, client, context }: { request: string; client: Request; context: McpClientContext }) {
  const identities = use(AppIdentities)
  const consent = useWrite(consentMcp)
  const schema = useMemo(() => mcpClientForm(context), [context])
  const groups = useMemo(() => permissionGroups(context.native, context.connected), [context])

  const finish = (exit: Exit.Exit<{ readonly redirect: string }, unknown>) => {
    if (Exit.isSuccess(exit)) location.replace(exit.value.redirect)
  }

  const form = useForm({
    defaultValues: initialConsent(context),
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      consent.submit({ decision: "approve", registration: { request, ...Schema.decodeSync(schema)(value) } })
        .then(finish)
  })

  const appLabel = (app: string) => identities.get(app)?.name ?? appName(app)
  const name = (group: PermissionGroup) =>
    "account" in group
      ? providerLabel("account", group.account.provider) + " for " + appLabel(group.account.app)
      : group.app === systemApp
      ? "EnvoyOS"
      : appLabel(group.app)
  const login = origins("app").api + "/system/login?destination=console&authorize=" + request

  return (
    <form
      noValidate
      aria-label="Review MCP access"
      className="@container min-w-0"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Subscribe selector={(state) => state.values}>
        {({ selected: keys, changes }) => {
          const { selected, writes, limit } = consentSelection(context, keys)
          const reached = groups.filter((group) => group.items.some((item) => selected.has(item.key)))
          const changed = reached.filter((group) => group.items.some((item) => item.write && selected.has(item.key)))
          const reach = reachSentence(client.name, {
            changes: changed.map(name),
            reads: reached.filter((group) => !changed.includes(group)).map(name)
          })

          return (
            <>
              {(!client.fresh || consent.message()) && (
                <p role="alert" className="px-4 pt-4 text-danger">
                  {client.fresh ? "Couldn’t complete the request. " : "Verify your identity to allow access. "}
                  <a href={login} className="underline">Sign in again</a>
                </p>
              )}
              <div className="grid min-w-0 gap-6 px-3 py-6 @min-[480px]:p-6">
                <Client client={client} />
                <Section title="Access">
                  <p role="status" className="text-fg-muted wrap-anywhere">{reach}</p>
                  <McpPermissions
                    groups={groups}
                    name={name}
                    selected={selected}
                    change={(next) => form.setFieldValue("selected", next)}
                  />
                </Section>
                {writes && (
                  <Section title="Changes">
                    <RadioGroup
                      aria-label="Changes"
                      className="grid gap-2 @min-[600px]:grid-cols-2"
                      value={changes}
                      onValueChange={(next) => {
                        if (isChanges(next)) form.setFieldValue("changes", next)
                      }}
                    >
                      <RadioCard
                        value="allow"
                        title="Allow changes"
                        description="They run at once. Deleting or publishing in a connected account still asks."
                      />
                      <RadioCard value="ask" title="Ask first" description="You approve each change in Console." />
                    </RadioGroup>
                  </Section>
                )}
              </div>
              <footer className="sticky bottom-0 z-10 rounded-b-2xl border-t border-hairline bg-panel px-3 py-3 @min-[480px]:px-6">
                <div className="flex w-full flex-wrap items-center justify-end gap-2">
                  {limit && <p role="alert" className="mr-auto text-xs text-warning-fg">{limit}</p>}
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
                    disabled={!client.fresh || consent.pending || !selected.size || !!limit}
                  >
                    Allow access
                  </Button>
                </div>
              </footer>
            </>
          )
        }}
      </form.Subscribe>
    </form>
  )
}
