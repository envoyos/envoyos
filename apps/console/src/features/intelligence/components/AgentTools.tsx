/**
 * Choose what an agent may do with the owner's accounts and other apps.
 * @stability unstable
 * @since 0.0.1
 */
import type { Grant } from "@envoyos/protocol/Agents"
import { AppMark } from "@envoyos/react-host/AppLabel"
import { Checkbox } from "@envoyos/ui/checkbox"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import type { ReactNode } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import {
  type Application,
  grantKey,
  grantName,
  type operationsFor,
  sameGrant,
  type toolsFor
} from "../model/agentAccess.ts"

type Encoded = typeof Grant.Encoded

interface Tool {
  readonly grant: Encoded
  readonly icon: ReactNode
  readonly name: string
  readonly hint: string
  readonly note: string
}

/**
 * One list of everything the agent could use, the template's suggestions first. Nothing is chosen for the owner.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentTools({ app, tools, provided, suggested, grants, stale, change }: {
  app: Application
  tools: ReturnType<typeof toolsFor>
  provided: ReturnType<typeof operationsFor>
  suggested: ReadonlyArray<string>
  grants: ReadonlyArray<Encoded>
  /** Grants whose account or app access changed since the agent was saved. */
  stale: ReadonlyArray<Encoded>
  change: (grants: ReadonlyArray<Encoded>) => void
}) {
  const { href } = useScreen()

  const missing = suggested.filter((name) => !tools.some(({ grant }) => grant.operation === name))
  const isSuggested = ({ grant }: Tool) => grant._tag === "connection" && suggested.includes(grant.operation)
  const items: ReadonlyArray<Tool> = [
    ...tools.map(({ grant, slot, provider }) => ({
      grant,
      icon: <ProviderMark provider={provider} />,
      name: humanize(grant.operation),
      hint: humanize(slot),
      note: suggested.includes(grant.operation) ? "Suggested" : ""
    })),
    ...provided.map(({ grant, title, description, risk }) => ({
      grant,
      icon: <AppMark app={grant.app} />,
      name: title,
      hint: description,
      note: risk === "write" ? "Asks first" : ""
    }))
  ]
  const ordered = [...items].sort((left, right) => Number(isSuggested(right)) - Number(isSuggested(left)))

  return (
    <fieldset className="grid min-w-0 gap-1.5">
      <legend className="mb-1.5 text-[13px] text-fg-muted">What may it do?</legend>
      {ordered.length > 0
        ? (
          <div className="max-h-56 divide-y divide-divider overflow-y-auto overscroll-contain rounded-xl bg-field">
            {ordered.map(({ grant, icon, name, hint, note }) => (
              <label
                key={grantKey(grant)}
                className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-hover"
                title={grantName(grant)}
              >
                <Checkbox
                  checked={grants.some((item) => sameGrant(item, grant))}
                  onCheckedChange={(on) =>
                    change(on ? [...grants, grant] : grants.filter((item) => !sameGrant(item, grant)))}
                />
                <span className="grid size-4 shrink-0 place-items-center [&>*]:size-4">{icon}</span>
                <span className="grid min-w-0 flex-1 wrap-anywhere">
                  <span>{name}</span>
                  <span className="text-xs text-fg-muted">{hint}</span>
                </span>
                {note && <span className="shrink-0 text-xs text-fg-muted">{note}</span>}
              </label>
            ))}
          </div>
        )
        : <p className="text-xs text-fg-muted">{app.name} has no tools for agents, so it can only answer.</p>}
      {stale.length > 0 && (
        <p role="alert" className="text-xs text-warning-fg">
          {app.name} can no longer do this: {stale.map(({ operation }) => humanize(operation)).join(", ")}.{" "}
          <button
            type="button"
            className="focus-ring rounded-sm underline"
            onClick={() => change(grants.filter((item) => !stale.includes(item)))}
          >
            Remove
          </button>
        </p>
      )}
      {missing.length > 0 && (
        <p className="text-xs wrap-anywhere text-fg-muted">
          Works better with: {missing.map(humanize).join(", ")}.{" "}
          <a
            href={href("bindings")}
            className="focus-ring rounded-sm text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
          >
            Connect an account
          </a>
        </p>
      )}
    </fieldset>
  )
}
