import { assignment, profile, supports, workloads } from "@envoyos/protocol/AI"
import { AppLabel, AppMark, appName } from "@envoyos/react-host/AppLabel"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { LinkIcon, PlusIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { useRouterState } from "@tanstack/react-router"
import { Schema } from "effect"
import { useEffect, useState } from "react"
import { useSavedChange } from "../../../hooks/useSavedChange.ts"
import { useScreen } from "../../../hooks/useScreen.ts"
import { keyOf } from "../../../lib/records.ts"

function Choice(
  { label, value, options, change, profiles }: {
    profiles?: ReadonlyArray<typeof profile.Type>
    label: string
    value: string
    options: ReadonlyArray<string>
    change: (name: string) => void
  }
) {
  function identity(id: string) {
    if (label === "Application") return <AppLabel app={id} />
    const item = profiles?.find((profile) => profile.name === id)
    if (!item) return id || "Unassigned"
    return (
      <span className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 [&>*]:size-3.5">
          <ProviderMark provider={item.provider} />
        </span>
        <span className="truncate">{id}</span>
      </span>
    )
  }
  return (
    <Select<string>
      value={value}
      onValueChange={(option) => {
        if (option !== null) change(option)
      }}
    >
      <SelectTrigger aria-label={label} className="h-8 w-full">
        <span className="flex-1 truncate text-left">{identity(value)}</span>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => <SelectItem key={option} value={option}>{identity(option)}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

function Assignment(
  { app, role, profiles, draft }: {
    app: string
    role: string
    profiles: ReadonlyArray<typeof profile.Type>
    draft?: { change: (name: string) => void; duplicate: boolean }
  }
) {
  const { operator } = useScreen()
  const current = draft
    ? undefined
    : profiles.find((item) => item.roles?.some((grant) => grant.app === app && grant.role === role))
  const [name, setName] = useState(current?.name ?? "")
  const { result, submit } = useMutation(operator.command("assignRole"))
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const required = workloads.find((item) => item.app === app && item.role === role)
  const options = profiles.filter((item) => item.enabled && supports(item, app, role)).map((item) => item.name)
  const row = { app, role, previous: current?.name ?? null, profile: name || null }

  const valid = Schema.is(assignment)(row)
  const unchanged = row.profile === row.previous
  const action = draft || name ? "Save" : "Revoke"
  const status = name ? "Assigned" : "No access"
  useSavedChange(saving && !result.waiting && result._tag === "Success", name ? "Role assigned" : "Access revoked")
  useEffect(() => {
    if (!saving || result.waiting || result._tag === "Initial") return
    setFailed(result._tag === "Failure")
    setSaving(false)
  }, [result, saving])

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-start gap-3 border-b border-hairline p-4 last:border-0 @2xl:grid-cols-[minmax(0,1fr)_42%_5.5rem]">
      <div className="col-span-full min-w-0 @2xl:col-span-1">
        {draft ?
          (
            <>
              <Input
                id="custom-role"
                className="h-8"
                value={role}
                disabled={result.waiting}
                placeholder="Role name, e.g. summarize"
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
              <h3 className="flex h-8 items-center gap-2 font-medium">
                <LinkIcon size={14} className="shrink-0 text-icon" />
                <span className="truncate">{role}</span>
              </h3>
              <p className="mt-1 flex flex-wrap gap-1 text-xs text-fg-muted">
                {required
                  ? [...required.modes, required.tools && "tools", required.streaming && "streaming"].filter(Boolean)
                    .map(
                      (mode) => (
                        <span key={String(mode)} className="rounded bg-field px-1.5 py-0.5 text-[11px] capitalize">
                          {mode}
                        </span>
                      )
                    )
                  : "Custom role"}
              </p>
              {current && !current.enabled && <p>Assigned profile disabled</p>}
            </>
          )}
      </div>
      <div className="min-w-0">
        <Choice
          label={draft ? "New role profile" : role + " profile"}
          value={name}
          profiles={profiles}
          options={["", ...options]}
          change={setName}
        />
        {name && (
          <p className="mt-1 truncate text-xs text-fg-muted">{profiles.find((item) => item.name === name)?.model}</p>
        )}
        {!options.length && <p className="mt-1 text-xs text-fg-muted">No compatible profiles enabled</p>}
        {failed && !result.waiting && <p role="alert">Could not save. Refresh and check your access.</p>}
      </div>
      <Button
        className="h-8"
        variant={!draft && unchanged ? "ghost" : "primary"}
        disabled={result.waiting || unchanged || !valid || !!draft?.duplicate}
        onClick={() => {
          setSaving(true)
          submit({ row, key: crypto.randomUUID(), value: "" })
        }}
      >
        {saving && result.waiting ? "Saving…" : !draft && unchanged ? status : action}
      </Button>
    </div>
  )
}

/**
 * Map application tasks to compatible model revisions.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RoleAccessScreen() {
  const { rows, view, operator } = useScreen()
  const { result } = useQuery(operator.list({ ...view, page: "applications", id: "", before: "" }))
  const requested = useRouterState({ select: (state) => new URLSearchParams(state.location.searchStr).get("app") })
  const apps = [...new Set([...(result._tag === "Success" ? result.value.map(keyOf) : []), "system"])]
  const [selected, setSelected] = useState("")
  const app = selected || (requested && apps.includes(requested) ? requested : apps[0]!)
  const profiles = rows.filter(Schema.is(profile))
  const assignments = new Map(
    profiles.flatMap((item) =>
      (item.roles ?? []).filter((grant) => grant.app === app).map((grant) => [grant.role, item.name] as const)
    )
  )

  const declared = result._tag === "Success" ? result.value.find((item) => keyOf(item) === app)?.modelRoles : undefined
  const roles = new Set([
    ...Schema.is(Schema.Array(Schema.String))(declared) ? declared : [],
    ...workloads.filter((item) => item.app === app).map((item) => item.role),
    ...assignments.keys()
  ])

  return (
    <section className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-4 py-6 @xl:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AppMark app={app} large />
          <div>
            <h2 className="text-[15px] font-semibold">Model access</h2>
            <p className="text-xs text-fg-muted">Assign a profile to each role the application calls.</p>
          </div>
        </div>
        <div className="w-full @xl:w-56">
          <Choice
            label="Application"
            options={apps}
            value={app}
            change={(value) => {
              setSelected(value)
            }}
          />
        </div>
      </div>
      {(requested === app || !profiles.length) && <Setup app={app} profiles={profiles} />}
      {roles.size > 0 && (
        <div className="rounded-lg border border-hairline">
          {[...roles].map((role) => (
            <Assignment
              key={JSON.stringify([app, role, assignments.get(role)])}
              app={app}
              role={role}
              profiles={profiles}
            />
          ))}
        </div>
      )}
      <NewRole key={JSON.stringify([app, ...roles])} app={app} profiles={profiles} roles={roles} />
    </section>
  )
}

function Setup({ app, profiles }: { app: string; profiles: ReadonlyArray<typeof profile.Type> }) {
  const { operator, view, href } = useScreen()
  const list = { ...view, id: "", before: "" }
  const { result: providers } = useQuery(operator.list({ ...list, page: "providers" }))
  const { result: budgets } = useQuery(operator.list({ ...list, page: "budgets" }))
  const budget = budgets._tag === "Success" && budgets.value.some((policy) => policy.app === app)
  const anyEnabled = profiles.some((profile) => profile.enabled)

  const steps = [
    [
      providers._tag === "Success" && providers.value.length ? "Review providers" : "Connect a provider",
      href("providers")
    ],
    [anyEnabled ? "Review model profiles" : "Create a model profile", href("models")],
    [budget ? "Review limits" : "Set a budget", href("budgets") + "&app=" + encodeURIComponent(app)]
  ] as const

  return (
    <section className="rounded-lg border border-hairline bg-panel p-4">
      <h3 className="font-medium">Set up Intelligence for {appName(app)}</h3>
      <p className="mt-1 text-xs text-fg-muted">
        Choose a compatible model for each task below. Leave a role unassigned to keep it off.
      </p>
      <div className="mt-3 grid gap-2 @xl:grid-cols-3">
        {steps.map(([label, link], index) => (
          <a
            key={link}
            href={link}
            className="flex items-center gap-2 rounded-md border border-hairline px-3 py-2 text-xs font-medium hover:bg-hover focus-ring"
          >
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-field tabular-nums text-fg-muted">
              {index + 1}
            </span>
            {label}
          </a>
        ))}
      </div>
    </section>
  )
}

function NewRole(
  { app, profiles, roles }: { app: string; profiles: ReadonlyArray<typeof profile.Type>; roles: ReadonlySet<string> }
) {
  const [custom, setCustom] = useState("")
  return (
    <div className="rounded-lg border border-hairline">
      <label htmlFor="custom-role" className="flex items-center gap-1.5 px-4 pt-4 font-medium">
        <PlusIcon size={14} />Add a role
      </label>
      <Assignment
        app={app}
        role={custom}
        profiles={profiles}
        draft={{ change: setCustom, duplicate: roles.has(custom) }}
      />
    </div>
  )
}
