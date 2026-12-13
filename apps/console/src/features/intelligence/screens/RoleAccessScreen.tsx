import { assignment, profile, supports, workloads } from "@envoyos/protocol/AI"
import { useMutation, useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Input } from "@envoyos/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { useRouterState } from "@tanstack/react-router"
import { Schema } from "effect"
import { useEffect, useState } from "react"
import { useScreen } from "../../../hooks/useScreen.ts"
import { keyOf } from "../../../lib/records.ts"

function Choice(
  { label, value, options, change }: {
    label: string
    value: string
    options: ReadonlyArray<string>
    change: (name: string) => void
  }
) {
  return (
    <Select<string>
      value={value}
      onValueChange={(option) => {
        if (option !== null) change(option)
      }}
    >
      <SelectTrigger aria-label={label} className="w-full">
        <span className="flex-1 truncate text-left">{value || "Unassigned"}</span>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => <SelectItem key={option} value={option}>{option || "Unassigned"}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

function Assignment(
  { app, role, profiles }: { app: string; role: string; profiles: ReadonlyArray<typeof profile.Type> }
) {
  const { operator, view } = useScreen()
  const current = profiles.find((item) => item.roles?.some((grant) => grant.app === app && grant.role === role))
  const [name, setName] = useState(current?.name ?? "")
  const { result, submit } = useMutation(operator.command("assignRole"))
  const [saving, setSaving] = useState(false)
  const required = workloads.find((item) => item.app === app && item.role === role)
  const options = profiles.filter((item) => item.enabled && supports(item, app, role)).map((item) => item.name)
  const row = { app, role, previous: current?.name ?? null, profile: name || null }

  useEffect(() => {
    if (!saving || result.waiting || result._tag === "Initial") return
    setSaving(false)
    if (operator.preview && result._tag === "Success") operator.list(view).invalidate()
  }, [result, saving, operator, view])

  return (
    <div className="grid items-center gap-3 border-b border-line p-4 last:border-0 @xl:grid-cols-[1fr_42%_5rem]">
      <div className="min-w-0">
        <h3 className="truncate font-medium">{role}</h3>
        <p className="text-xs text-fg-muted">
          {required
            ? [...required.modes, required.tools && "tools", required.streaming && "streaming"].filter(Boolean).join(
              ", "
            )
            : "Custom role"}
        </p>
        {current && !current.enabled && <p>Assigned profile disabled</p>}
      </div>
      <div className="min-w-0">
        <Choice label={role + " profile"} value={name} options={["", ...options]} change={setName} />
        {!options.length && <p className="mt-1 text-xs text-fg-muted">No compatible profiles enabled</p>}
        {result._tag === "Failure" && !result.waiting && (
          <p role="alert">Could not save. Refresh and check your access.</p>
        )}
      </div>
      <Button
        disabled={result.waiting || row.profile === row.previous || !Schema.is(assignment)(row)}
        onClick={() => {
          setSaving(true)
          submit({ row, key: crypto.randomUUID(), value: "" })
        }}
      >
        {name ? "Save" : "Revoke"}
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
  const { rows, view, operator, href } = useScreen()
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

  const roles = new Set([
    ...workloads.filter((item) => item.app === app).map((item) => item.role),
    ...assignments.keys()
  ])

  return (
    <section className="mx-auto grid max-w-3xl gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Model access</h2>
          <p className="text-xs text-fg-muted">Assign a profile to each role the application calls.</p>
        </div>
        <div className="w-48">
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
      {!profiles.length && <a href={href("models")} className="underline">Create a model profile</a>}
      {roles.size > 0 && (
        <div className="rounded-lg border border-line">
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

function NewRole(
  { app, profiles, roles }: { app: string; profiles: ReadonlyArray<typeof profile.Type>; roles: ReadonlySet<string> }
) {
  const [custom, setCustom] = useState("")
  const valid = Schema.is(assignment)({ app, role: custom, previous: null, profile: null })

  return (
    <div className="grid gap-3 rounded-lg border border-line p-4">
      <label htmlFor="custom-role" className="font-medium">Add a role</label>
      <Input
        id="custom-role"
        value={custom}
        placeholder="Role name, e.g. summarize"
        onChange={(event) => setCustom(event.target.value)}
      />
      {custom && (!valid || roles.has(custom)) && (
        <p role="alert">{valid ? "Role already assigned or declared." : "Use a short role name without spaces."}</p>
      )}
      {valid && !roles.has(custom) && (
        <Assignment key={app + ":" + custom} app={app} role={custom} profiles={profiles} />
      )}
    </div>
  )
}
