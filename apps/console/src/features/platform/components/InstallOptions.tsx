/**
 * What an app may do, as switches. Required entries show a check, because the app does not work without them.
 * @stability unstable
 * @since 0.0.1
 */
import type { Review } from "@envoyos/protocol/Agent"
import { permissionsOf } from "@envoyos/react-host/Permissions"
import { Alert } from "@envoyos/ui/alert"
import { Disclosure } from "@envoyos/ui/collapsible"
import { CheckIcon } from "@envoyos/ui/icons"
import { Switch } from "@envoyos/ui/switch"
import type { ReactNode } from "react"

import { type InstallChoices, useKey } from "../model/installChoices.ts"
import { linkPhrase, linkTerms } from "../model/links.ts"

type Plan = typeof Review.Type
type Use = Plan["uses"][number]

interface Props {
  readonly plan: Plan
  readonly choices: InstallChoices
  readonly change: (choices: InstallChoices) => void
}

const toggled = (items: ReadonlyArray<string>, names: ReadonlyArray<string>, on: boolean) => [
  ...items.filter((item) => !names.includes(item)),
  ...on ? names : []
]

function Option({ label, hint, note, children }: {
  label: string
  hint?: string | undefined
  /** A short word after the label, such as "New". */
  note?: string | undefined
  children?: ReactNode
}) {
  const text = (
    <span className="mr-auto grid min-w-0 gap-0.5">
      <span>
        {label}
        {note && <span className="ml-2 text-xs text-accent">{note}</span>}
      </span>
      {hint && <span className="text-xs text-fg-muted">{hint}</span>}
    </span>
  )

  return (
    <li>
      {children
        ? <label className="flex min-h-8 items-center gap-3 py-1">{text}{children}</label>
        : (
          <div className="flex min-h-8 items-center gap-3 py-1">
            {text}
            <CheckIcon
              size={16}
              role="img"
              aria-hidden={false}
              aria-label="Needed"
              className="mx-[7px] text-fg-muted"
            />
          </div>
        )}
    </li>
  )
}

function useHint(use: Use) {
  return [use.purpose, linkTerms(use), use.available ? "" : "Starts when you install " + use.providerName]
    .filter(Boolean).join(". ")
}

/**
 * The list under "This app can", with the links between apps in it. The rare choices, such as asking each time, stay
 * behind More options.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InstallOptions({ plan, choices, change }: Props) {
  const { grants, uses, modes, confirm } = choices
  // A permission is news only when the owner already has the app.
  const isNew = (names: ReadonlyArray<string>) =>
    plan.update && names.some((name) => !plan.previous.includes(name)) ? "New" : undefined
  const chosen = plan.uses.filter((use) => uses.includes(useKey(use)))
  const adjustable = chosen.filter((use) =>
    use.kind === "events" || (use.kind === "operation" && use.approval !== "always")
  )
  const setMode = (use: Use, mode: Use["mode"]) => change({ ...choices, modes: { ...modes, [useKey(use)]: mode } })
  const moved = plan.uses.filter((use) => use.previousPublisher)
  const nothing = !plan.required.length && !plan.optional.length && !plan.uses.length

  return (
    <>
      <section aria-label="This app can" className="grid min-w-0 gap-1 text-[13px]">
        <h3 className="text-xs font-medium text-fg-muted">This app can</h3>
        {nothing && (
          <p>{plan.connections === 0 ? "Show a public site. Anyone can read it." : "Only use its own data."}</p>
        )}
        <ul className="divide-y divide-divider">
          {permissionsOf(plan.required).map(({ label, names }) => (
            <Option key={label} label={label} note={isNew(names)} />
          ))}
          {chosen.filter((use) => use.required).map((use) => (
            <Option key={useKey(use)} label={linkPhrase(use, use.providerName)} hint={useHint(use)} />
          ))}
          {permissionsOf(plan.optional).map(({ label, names }) => (
            <Option key={label} label={label} note={isNew(names)}>
              <Switch
                aria-label={label}
                checked={names.every((name) => grants.includes(name))}
                onCheckedChange={(on) => change({ ...choices, grants: toggled(grants, names, on) })}
              />
            </Option>
          ))}
          {plan.uses.filter((use) => !use.required).map((use) => (
            <Option key={useKey(use)} label={linkPhrase(use, use.providerName)} hint={useHint(use)}>
              <Switch
                aria-label={linkPhrase(use, use.providerName)}
                checked={uses.includes(useKey(use))}
                onCheckedChange={(on) => change({ ...choices, uses: toggled(uses, [useKey(use)], on) })}
              />
            </Option>
          ))}
        </ul>
      </section>
      {moved.length > 0 && (
        <Alert tone="warning">
          Someone else now publishes{" "}
          {[...new Set(moved.map((use) => use.providerName))].join(" and ")}. The connections wait until you confirm
          them.
        </Alert>
      )}
      {plan.requests.length > 0 && (
        <section aria-label={"Other apps that use " + plan.name} className="grid min-w-0 gap-1 text-[13px]">
          <h3 className="text-xs font-medium text-fg-muted">Other apps want to use {plan.name}</h3>
          <ul className="divide-y divide-divider">
            {plan.requests.map((request) => {
              const label = "Let " + request.callerName + " use " + plan.name
              const hint = [linkPhrase(request, plan.name), request.purpose, linkTerms(request)].filter(Boolean)
                .join(". ")

              return request.confirmable
                ? (
                  <Option key={request.id} label={label} hint={hint}>
                    <Switch
                      aria-label={label}
                      checked={confirm.includes(request.id)}
                      onCheckedChange={(on) => change({ ...choices, confirm: toggled(confirm, [request.id], on) })}
                    />
                  </Option>
                )
                : (
                  <li key={request.id} className="py-2 text-fg-muted">
                    {request.callerName} asks for something this version does not offer.
                  </li>
                )
            })}
          </ul>
        </section>
      )}
      {plan.warnings.map((warning) => <Alert key={warning} tone="warning">{warning}</Alert>)}
      {adjustable.length > 0 && (
        <Disclosure label="More options">
          <ul className="divide-y divide-divider text-[13px]">
            {adjustable.map((use) => {
              const events = use.kind === "events"
              const label = events
                ? "Start with “" + linkPhrase(use, use.providerName) + "” paused"
                : "Ask me each time: " + linkPhrase(use, use.providerName)

              return (
                <Option key={useKey(use)} label={label}>
                  <Switch
                    aria-label={label}
                    checked={(modes[useKey(use)] ?? use.mode) !== "allow"}
                    onCheckedChange={(on) => setMode(use, on ? events ? "paused" : "ask" : "allow")}
                  />
                </Option>
              )
            })}
          </ul>
        </Disclosure>
      )}
    </>
  )
}
