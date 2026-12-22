/**
 * One role's model profile, fallback and processing permissions.
 * @stability unstable
 * @since 0.0.1
 */
import type { budget } from "@envoyos/protocol/ai/Budgets"
import { type profile, supports, workloads } from "@envoyos/protocol/ai/Profiles"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import { useForm, useStore } from "@tanstack/react-form"
import { Exit, Option, Schema } from "effect"
import { useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { failureMessage } from "../../../lib/failureMessage.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import { humanize } from "../../../lib/humanize.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { assignRole } from "../atoms/profiles.ts"
import { roleAssignmentForm, roleNeeds } from "../model/roleAssignmentForm.ts"
import { type DeclaredRole, roleTitle } from "../model/roles.ts"
import { ModelTest } from "./ModelTest.tsx"

// A profile option: its provider, name and model, or "Unassigned" for the empty choice.
function profileOption(profiles: ReadonlyArray<typeof profile.Type>, id: string) {
  const item = profiles.find((candidate) => candidate.name === id)
  if (!item) return id || "Unassigned"

  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="shrink-0 [&>*]:size-3.5">
        <ProviderMark provider={item.provider} />
      </span>
      <span className="truncate">{id}</span>
      <span className="hidden min-w-0 truncate text-xs text-fg-muted @min-[850px]:block">{item.model}</span>
    </span>
  )
}

/**
 * Assigns a model profile to one app role, with its fallback, processing permissions and budget.
 * @internal
 */
export function Assignment(
  { app, role, profiles, draft, declaration, budgets }: {
    app: string
    role: string
    declaration?: DeclaredRole | undefined
    budgets?: ReadonlyArray<typeof budget.Type> | undefined
    profiles: ReadonlyArray<typeof profile.Type>
    draft?: { taken: ReadonlySet<string>; cancel: () => void }
  }
) {
  const { notify } = useScreen()
  const format = useFormat()

  const current = draft
    ? undefined
    : profiles.find((item) => item.roles?.some((grant) => grant.app === app && grant.role === role))
  const grant = current?.roles?.find((item) => item.app === app && item.role === role)
  const assign = useWrite(assignRole)

  const optionsFor = (name: string) =>
    profiles.filter((item) =>
      item.enabled && supports(item, app, name) &&
      (!declaration || (declaration.modes.every((mode) => item.modes.includes(mode)) &&
        (!declaration.tools || item.tools) && (!declaration.streaming || item.streaming)))
    ).map((item) => item.name)
  const schema = roleAssignmentForm({
    app,
    previous: current?.name,
    profiles,
    options: optionsFor,
    taken: draft?.taken
  })
  const initial = {
    role,
    profile: current?.name ?? "",
    fallback: grant?.fallback ?? "",
    external: !!grant?.allowExternal,
    cross: !!grant?.allowCrossProvider
  }
  const form = useForm({
    defaultValues: initial,
    validators: { onChange: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value }) =>
      assign.submit(Schema.decodeSync(schema)(value)).then((exit) => {
        if (Exit.isFailure(exit)) return

        notify(value.profile ? "Role assigned" : "Access revoked")
        draft?.cancel()
      })
  })
  const values = useStore(form.store, (state) => state.values)

  const name = values.profile
  const fallback = values.fallback
  const required = declaration ?? workloads.find((item) => item.app === app && item.role === values.role)
  const options = optionsFor(values.role)
  const valid = Option.isSome(Schema.decodeUnknownOption(schema)(values))
  const { primary, alternate, remote, crosses } = roleNeeds(profiles, name, fallback)
  const privacy = primary?.privacy.map(humanize).join(", ")
  const fallbackPrivacy = alternate?.privacy.map(humanize).join(", ")
  const unchanged = !draft && name === initial.profile && fallback === initial.fallback &&
    values.external === initial.external && values.cross === initial.cross
  const restricted = !!name && (!options.includes(name) || !!fallback && !options.includes(fallback) ||
    (remote && !values.external) || (crosses && !values.cross))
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

    form.reset()
    setExpanded(false)
  }

  function choose(profile: string, fallback: string) {
    form.setFieldValue("profile", profile)
    form.setFieldValue("fallback", fallback)
    form.setFieldValue("external", false)
    form.setFieldValue("cross", false)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 @min-[680px]:grid-cols-[minmax(0,1fr)_44%_9rem] @min-[680px]:gap-4">
      <div className="min-w-0">
        {draft ?
          (
            <form.Field name="role">
              {(field) => (
                <>
                  <Input
                    aria-label="Add a role"
                    className="h-8"
                    value={field.state.value}
                    disabled={assign.pending}
                    placeholder="Role name"
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  {field.state.value && fieldError(field.state.meta) && (
                    <p className="mt-1 text-xs text-danger" role="alert">{fieldError(field.state.meta)}</p>
                  )}
                </>
              )}
            </form.Field>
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
          disabled={assign.pending}
          labelHidden
          label={draft ? "New role profile" : role + " profile"}
          value={name}
          render={(id) => profileOption(profiles, id)}
          options={["", ...options]}
          change={(value) => {
            if (value !== name) choose(value, "")
          }}
        />
        {name && <p className="mt-1 truncate text-xs text-fg-muted @min-[850px]:hidden">{primary?.model}</p>}
        {!options.length && <p className="mt-1 text-xs text-fg-muted">No compatible profiles enabled</p>}
        {assign.failure && (
          <p role="alert">{failureMessage(assign.result) ?? "Couldn’t save access. Refresh and try again."}</p>
        )}
      </div>
      <div className="col-start-2 row-start-1 flex max-w-36 flex-wrap items-center justify-end gap-2 @min-[680px]:col-start-3">
        {editing && (
          <>
            <Button size="sm" variant="ghost" disabled={assign.pending} onClick={cancel}>Cancel</Button>
            <Button
              size="sm"
              loading={assign.pending}
              disabled={assign.pending || restricted || unchanged || !valid}
              onClick={() => void form.handleSubmit()}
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
              !limit.notifyOnly && !limit.paused && limit.limit > 0 &&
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
              disabled={assign.pending}
              labelHidden
              label={(role || "New role") + " fallback"}
              value={fallback}
              render={(id) => profileOption(profiles, id)}
              options={["", ...options.filter((option) => option !== name)]}
              change={(value) => {
                if (value === fallback) return

                choose(name, value)
              }}
            />
            {alternate && <span className="truncate text-fg-muted @min-[850px]:hidden">{alternate.model}</span>}
          </div>
          <div className="grid min-w-0 gap-2.5 @min-[680px]:col-start-1 @min-[680px]:row-start-1">
            <div className="flex flex-wrap gap-x-2 gap-y-1">
              <span className="text-fg-muted">Data access</span>
              <span>{privacy}</span>
              {fallbackPrivacy && fallbackPrivacy !== privacy && <span>Fallback privacy: {fallbackPrivacy}</span>}
            </div>
            {remote && (
              <label className="flex cursor-pointer items-start gap-2">
                <Checkbox
                  disabled={assign.pending}
                  checked={values.external}
                  onCheckedChange={(value) => form.setFieldValue("external", value === true)}
                />
                Allow external processing by {[...new Set(
                  [primary, alternate].flatMap((item) =>
                    item && item.provider !== "ollama" ? [providerLabel("model", item.provider)] : []
                  )
                )].join(" and ")}
              </label>
            )}
            {crosses && (
              <label className="flex cursor-pointer items-start gap-2">
                <Checkbox
                  disabled={assign.pending}
                  checked={values.cross}
                  onCheckedChange={(value) => form.setFieldValue("cross", value === true)}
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
                  format.money(item.limit, { exact: true }) + "/" + item.period +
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
