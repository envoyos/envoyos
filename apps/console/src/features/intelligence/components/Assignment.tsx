import { assignment, type profile, supports, workloads } from "@envoyos/protocol/ai/Profiles"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Schema } from "effect"
import { useEffect, useState } from "react"

import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { type Entry, humanize } from "../../../lib/records.ts"
import { providerName } from "../model/providerName.ts"
import { type declaredRole, roleTitle } from "../model/roles.ts"
import { usd } from "../model/spend.ts"
import { ModelTest } from "./ModelTest.tsx"
import { Choice } from "./RoleSetup.tsx"

/** @internal */
export function Assignment(
  { app, role, profiles, draft, declaration, budgets }: {
    app: string
    role: string
    declaration?: typeof declaredRole.Type | undefined
    budgets?: ReadonlyArray<Entry> | undefined
    profiles: ReadonlyArray<typeof profile.Type>
    draft?: { change: (name: string) => void; duplicate: boolean; cancel: () => void }
  }
) {
  const { operator } = useScreen()
  const current = draft
    ? undefined
    : profiles.find((item) => item.roles?.some((grant) => grant.app === app && grant.role === role))
  const grant = current?.roles?.find((item) => item.app === app && item.role === role)
  const [fallback, setFallback] = useState(grant?.fallback ?? "")
  const [external, setExternal] = useState(!!grant?.allowExternal)
  const [cross, setCross] = useState(!!grant?.allowCrossProvider)
  const [name, setName] = useState(current?.name ?? "")
  const { result, submit } = useMutation(operator.command("assignRole"))
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const required = declaration ?? workloads.find((item) => item.app === app && item.role === role)
  const options = profiles.filter((item) =>
    item.enabled && supports(item, app, role) &&
    (!declaration || (declaration.modes.every((mode) => item.modes.includes(mode)) &&
      (!declaration.tools || item.tools) && (!declaration.streaming || item.streaming)))
  ).map((item) => item.name)
  const primary = profiles.find((item) => item.name === name)
  const alternate = profiles.find((item) => item.name === fallback)
  const privacy = primary?.privacy.map(humanize).join(", ")
  const fallbackPrivacy = alternate?.privacy.map(humanize).join(", ")
  const remote = !!primary && (primary.provider !== "ollama" || !!alternate && alternate.provider !== "ollama")
  const crosses = !!primary && !!alternate && alternate.provider !== primary?.provider
  const row = {
    app,
    role,
    previous: current?.name ?? null,
    profile: name || null,
    ...(name && fallback && { fallback }),
    ...(remote && external && { allowExternal: true }),
    ...(crosses && cross && { allowCrossProvider: true })
  }
  const valid = Schema.is(assignment)(row)
  const unchanged = row.profile === row.previous && row.fallback === grant?.fallback &&
    !!row.allowExternal === !!grant?.allowExternal && !!row.allowCrossProvider === !!grant?.allowCrossProvider
  const restricted = !!name && (!options.includes(name) || !!fallback && !options.includes(fallback) ||
    (remote && !external) || (crosses && !cross))
  const limits = budgets?.filter((item) =>
    (!item.app || item.app === app) && (!item.role || item.role === role) &&
    !item.agent && (!item.model || item.model === primary?.model || item.model === alternate?.model) &&
    (!item.provider || item.provider === primary?.provider || item.provider === alternate?.provider)
  )
  const action = draft || name ? "Save" : "Revoke"
  const [expanded, setExpanded] = useState(false)
  const editing = !!draft || !unchanged
  const showSettings = !!primary && (expanded || editing || restricted)

  function cancel() {
    if (draft) return draft.cancel()
    setName(current?.name ?? "")
    setFallback(grant?.fallback ?? "")
    setExternal(!!grant?.allowExternal)
    setCross(!!grant?.allowCrossProvider)
    setFailed(false)
    setExpanded(false)
  }

  useSavedChange(saving && !result.waiting && result._tag === "Success", name ? "Role assigned" : "Access revoked")
  useEffect(() => {
    if (!saving || result.waiting || result._tag === "Initial") return
    setFailed(result._tag === "Failure")
    setSaving(false)
  }, [result, saving])

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 @min-[680px]:grid-cols-[minmax(0,1fr)_44%_9rem] @min-[680px]:gap-4">
      <div className="min-w-0">
        {draft ?
          (
            <>
              <Input
                aria-label="Add a role"
                className="h-8"
                value={role}
                disabled={result.waiting}
                placeholder="Role name"
                onChange={(event) => draft.change(event.target.value)}
              />
              {role && (!valid || draft.duplicate) && (
                <p className="mt-1 text-xs text-danger" role="alert">
                  {draft.duplicate ? "Role already assigned or declared." : "Use a short role name without spaces."}
                </p>
              )}
            </>
          ) :
          (
            <>
              <h3 className="font-medium wrap-anywhere" title={role}>{declaration?.title ?? roleTitle(role, app)}</h3>
              {!declaration && roleTitle(role, app) !== humanize(role) && (
                <code className="text-xs text-fg-muted select-all">{app + "/" + role}</code>
              )}
              {required && (
                <p className="mt-1 text-xs text-fg-muted">
                  {"Needs " + new Intl.ListFormat("en", { type: "conjunction" }).format(
                    [...required.modes, required.tools && "tools", required.streaming && "streaming"].filter(Boolean)
                      .map((need) => humanize(String(need)).toLowerCase())
                  )}
                </p>
              )}
              {current && !current.enabled && <p className="text-xs text-warning-fg">Assigned profile disabled</p>}
            </>
          )}
      </div>
      <div className="col-span-full min-w-0 @min-[680px]:col-span-1">
        <Choice
          disabled={result.waiting}
          label={draft ? "New role profile" : role + " profile"}
          value={name}
          profiles={profiles}
          options={["", ...options]}
          change={(value) => {
            if (value === name) {
              return
            }
            setName(value)
            setFallback("")
            setCross(false)
            setExternal(false)
          }}
        />
        {name && <p className="mt-1 truncate text-xs text-fg-muted @min-[850px]:hidden">{primary?.model}</p>}
        {!options.length && <p className="mt-1 text-xs text-fg-muted">No compatible profiles enabled</p>}
        {failed && !result.waiting && <p role="alert">Couldn’t save access. Refresh and try again.</p>}
      </div>
      <div className="col-start-2 row-start-1 flex max-w-36 flex-wrap items-center justify-end gap-2 @min-[680px]:col-start-3">
        {editing && (
          <>
            <Button size="sm" variant="ghost" disabled={result.waiting} onClick={cancel}>Cancel</Button>
            <Button
              size="sm"
              loading={saving && result.waiting}
              disabled={result.waiting || restricted || unchanged || !valid || !!draft?.duplicate}
              onClick={() => {
                setSaving(true)
                submit({ row, key: crypto.randomUUID(), value: "" })
              }}
            >
              {action}
            </Button>
          </>
        )}
        {current?.enabled && unchanged && !restricted && (
          <ModelTest
            app={app}
            role={role}
            model={current}
            modes={required?.modes ?? current.modes}
            capped={!!limits?.some((limit) =>
              !limit.notifyOnly && !limit.paused && Number(limit.limit) > 0 &&
              (!limit.model || limit.model === current.model) &&
              (!limit.provider || limit.provider === current.provider)
            )}
          />
        )}
        {!editing && primary && !restricted && (
          <Button
            size="sm"
            variant="ghost"
            aria-label={humanize(role) + " settings"}
            aria-expanded={showSettings}
            onClick={() => setExpanded(!expanded)}
          >
            <ChevronRightIcon className={expanded ? "rotate-90" : ""} />
          </Button>
        )}
      </div>
      {primary && showSettings && (
        <div className="col-span-full grid min-w-0 items-start gap-4 border-t border-hairline pt-4 text-xs @min-[680px]:grid-cols-[minmax(0,1fr)_44%_9rem]">
          <div className="grid min-w-0 gap-1.5 @min-[680px]:col-start-2 @min-[680px]:row-start-1">
            <span className="text-fg-muted">Fallback profile</span>
            <Choice
              disabled={result.waiting}
              label={(role || "New role") + " fallback"}
              value={fallback}
              profiles={profiles}
              options={["", ...options.filter((option) => option !== name)]}
              change={(value) => {
                if (value === fallback) return
                setFallback(value)
                setCross(false)
                setExternal(false)
              }}
            />
            {alternate && <span className="truncate text-fg-muted @min-[850px]:hidden">{alternate.model}</span>}
          </div>
          <div className="grid min-w-0 gap-2.5 @min-[680px]:col-start-1 @min-[680px]:row-start-1">
            <div className="flex flex-wrap gap-x-2 gap-y-1">
              <span className="text-fg-muted">Data access</span>
              <span>{privacy}</span>
              {fallbackPrivacy && fallbackPrivacy !== privacy && <span>Fallback: {fallbackPrivacy}</span>}
            </div>
            {remote && (
              <label className="flex cursor-pointer items-start gap-2">
                <Checkbox
                  disabled={result.waiting}
                  checked={external}
                  onCheckedChange={(value) => setExternal(value === true)}
                />
                Allow external processing by {[...new Set(
                  [primary, alternate].flatMap((item) =>
                    item && item.provider !== "ollama" ? [providerName(item.provider)] : []
                  )
                )].join(" and ")}
              </label>
            )}
            {crosses && (
              <label className="flex cursor-pointer items-start gap-2">
                <Checkbox
                  disabled={result.waiting}
                  checked={cross}
                  onCheckedChange={(value) => setCross(value === true)}
                />
                Allow fallback to a different provider
              </label>
            )}
          </div>
          <div className="grid min-w-0 gap-1.5 wrap-anywhere">
            <span className="text-fg-muted">Budget</span>
            <p className="tabular-nums">
              {limits ?
                limits.map((item) =>
                  usd(Number(item.limit)) + "/" + String(item.period) +
                  (item.paused ? " paused" : item.notifyOnly ? " alert only" : "")
                ).join(", ") || "No limit" :
                "Unavailable"}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
