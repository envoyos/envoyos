/**
 * Keep the last known revision and any open draft through server restarts.
 * @stability unstable
 * @since 0.0.1
 */
import { configurationPlan, runtimeDefaults } from "@envoyos/protocol/HostProviders"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { hostPickupMillis, hostStatusAtom } from "../../platform/atoms/host.ts"
import { HostRequestPolling } from "../../platform/components/HostRequestPolling.tsx"
import { planConfiguration, submitConfiguration } from "../atoms/host.ts"
import type { ServiceCheck } from "../atoms/services.ts"
import { DomainSettings, PreviewDomains } from "./DomainSettings.tsx"
import { HostControls } from "./HostControls.tsx"
import { ReadOnlySettings } from "./ReadOnlySettings.tsx"
import { RuntimeFields } from "./RuntimeFields.tsx"

type Props = { readonly services: boolean; readonly checks: ReadonlyArray<ServiceCheck> }

function LiveSettings({ services, checks }: Props) {
  const { view } = useScreen()
  const planning = useWrite(planConfiguration)
  const applying = useWrite(submitConfiguration)
  const [queued, queue] = useState<{ readonly id: string; readonly checkedAt: number }>()
  const result = useAtomValue(hostStatusAtom)
  const refresh = useAtomRefresh(hostStatusAtom)
  const host = Option.getOrUndefined(AsyncResult.value(result))
  // Wait until the host records the request, or until the server clock passes the pickup window.
  const waiting = queued && host && !host.history.some((row) => row.id === queued.id) &&
    host.checkedAt - queued.checkedAt < hostPickupMillis
  const offline = result._tag === "Failure" || !!host?.offline

  if (result._tag === "Initial") {
    if (view.area === "domains") {
      return (
        <Skeleton loading label="Loading workspace domain">
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline p-4 text-sm">
            <div>
              <h2 className="font-medium">Workspace domain</h2>
              <p className="text-xs">Workspace address</p>
            </div>
            <Button disabled variant="secondary">Change domain</Button>
          </section>
        </Skeleton>
      )
    }
    return (
      <Skeleton loading label="Loading host settings">
        <section className="grid min-w-0 gap-3 rounded-lg border border-hairline p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-medium">{services ? "Service settings" : "Host settings"}</h2>
            <span className="text-xs">Applied revision</span>
          </div>
          <RuntimeFields current={runtimeDefaults} />
          <Button className="justify-self-end" disabled>Review changes</Button>
        </section>
      </Skeleton>
    )
  }

  if (view.area === "domains" && host?.setup) {
    return (
      <DomainSettings
        host={host}
        refresh={refresh}
        offline={offline}
      />
    )
  }

  if (!host?.providers || view.area === "domains") {
    return <ReadOnlySettings services={services} refresh={refresh} failed={result._tag === "Failure"} />
  }

  return (
    <>
      {waiting && <HostRequestPolling />}
      <HostControls
        host={host}
        status={host.providers}
        services={services}
        checks={checks}
        refresh={refresh}
        offline={offline}
        verify={planning.failure?._tag === "FreshSignInRequired" ||
          applying.failure?._tag === "FreshSignInRequired"}
        plan={(payload, receive) => {
          void planning.submit(payload).then((exit) => {
            if (exit._tag === "Success") return receive(exit.value)
            refresh()
            receive()
          })
        }}
        submit={(payload, complete) => {
          void applying.submit(payload).then((exit) => {
            if (host) queue({ id: payload.operation, checkedAt: host.checkedAt })
            refresh()
            complete(exit._tag === "Success")
          })
        }}
      />
    </>
  )
}

/**
 * Host settings, or the service settings when `services` is set, or the domain card when the URL asks for
 * `area=domains`. `checks` are the service checks the Services page lists, for the provider forms.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function HostSettings({ services = false, checks = [] }: Partial<Props>) {
  const { operator, view } = useScreen()
  const simulation = operator.settingsPreview
  const [status, set] = useState(simulation?.current)

  if (!operator.preview) return <LiveSettings services={services} checks={checks} />
  if (!simulation || !status) return null
  if (!simulation.connected) return <ReadOnlySettings services={services} />
  if (view.area === "domains") return <PreviewDomains simulation={simulation.domain} />

  return (
    <HostControls
      status={status}
      services={services}
      checks={checks}
      plan={(edit, receive) => receive(configurationPlan(status, edit))}
      submit={(request, complete) => {
        const next = simulation.apply(request)
        if (next) set(next)
        complete(!!next)
      }}
    />
  )
}
