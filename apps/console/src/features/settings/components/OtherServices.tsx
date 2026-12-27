/**
 * The services that need no setup of their own. One that has a problem stands on its own; the rest stay folded.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { PlugIcon } from "@envoyos/ui/icons"
import { InfoTip } from "@envoyos/ui/info-tip"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Status } from "@envoyos/ui/status"
import type { ReactNode } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { humanize } from "../../../lib/humanize.ts"
import { whenPhrase } from "../../../lib/whenPhrase.ts"
import { type ServiceCheck, serviceChecksAtom } from "../atoms/services.ts"
import { providerNeedsAttention } from "../model/providerStatus.ts"
import { checkDetail, checkIcons, checkPages, checkProvider } from "../model/serviceChecks.ts"
import { services } from "../model/serviceRows.ts"

function CheckStatus({ check }: { check: ServiceCheck }) {
  if (providerNeedsAttention(check)) return <Status kind="warning">Needs attention</Status>
  if (check.status === "Off") return <span className="text-xs text-fg-muted">Off</span>
  if (check.status === "Pending") return <Status kind="running">Checking</Status>
  // Its settings are saved, but nothing has called it, so it gets no green mark.
  if (check.status === "Configured") return <span className="text-xs text-fg-muted">On</span>

  return <Status kind="success">Working</Status>
}

function CheckRow({ check }: { check: ServiceCheck }) {
  const { href } = useScreen()
  const format = useFormat()
  const Icon = checkIcons[check.name] ?? PlugIcon
  const page = checkPages[check.name]
  const detail = checkDetail(check)
  const hint = providerNeedsAttention(check) && detail
    ? detail
    : [checkProvider(check), detail].filter(Boolean).join(", ")
  const facts = [
    check.apps.length > 0 && "Used by " + check.apps.map(humanize).join(", ") + ".",
    check.lastSuccess !== null && "Last answered " + whenPhrase(check.lastSuccess, format) + "."
  ].filter(Boolean).join(" ")

  return (
    <SettingsRow
      className="flex-nowrap"
      icon={<Icon />}
      title={
        <>
          {page ? <a className="focus-ring rounded-xs hover:underline" href={href(page)}>{check.name}</a> : check.name}
          {facts && <InfoTip label={"About " + check.name}>{facts}</InfoTip>}
        </>
      }
      hint={hint && <span className="wrap-anywhere">{hint}</span>}
    >
      <CheckStatus check={check} />
    </SettingsRow>
  )
}

/**
 * Every service check the rows above do not cover. `children` are the page's other folded sections.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OtherServices({ checks, children }: {
  checks: ReadonlyArray<ServiceCheck>
  children: ReactNode
}) {
  const recheck = useAtomRefresh(serviceChecksAtom)
  const checking = useAtomValue(serviceChecksAtom).waiting
  const others = checks.filter((check) => !services.some((service) => service.check === check.name))
  const problems = others.filter(providerNeedsAttention)
  const quiet = others.filter((check) => !problems.includes(check))
    .sort((left, right) => Number(left.status === "Off") - Number(right.status === "Off"))

  const again = <Button size="sm" variant="ghost" loading={checking} onClick={recheck}>Check again</Button>

  return (
    <>
      {problems.length > 0 && (
        <SettingsList title="Needs attention" actions={again}>
          {problems.map((check) => <CheckRow key={check.name} check={check} />)}
        </SettingsList>
      )}
      <div className="grid gap-3">
        {quiet.length > 0 && (
          <Disclosure label="Other services" trailing={quiet.length}>
            <SettingsList>{quiet.map((check) => <CheckRow key={check.name} check={check} />)}</SettingsList>
            {!problems.length && <div className="flex justify-end">{again}</div>}
          </Disclosure>
        )}
        {children}
      </div>
    </>
  )
}
