/**
 * Keep the last known revision and any open draft through server restarts.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type ReactNode, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { useWrite } from "../../../hooks/useWrite.ts"
import { hostPickupMillis, hostStatusAtom } from "../../platform/atoms/host.ts"
import { HostRequestPolling } from "../../platform/components/HostRequestPolling.tsx"
import { planConfiguration, submitConfiguration } from "../atoms/host.ts"
import { DomainSettings } from "./DomainSettings.tsx"
import { type HostChanges, HostControls } from "./HostControls.tsx"
import { ReadOnlySettings } from "./ReadOnlySettings.tsx"
import { DomainsSkeleton, ServiceRowsSkeleton } from "./SettingsSkeleton.tsx"

type Props = {
  /** Draws the services and places the advanced settings. A server without a host agent, or one that does not answer, gives it no way to change them. */
  readonly services?: (changes: HostChanges | undefined, advanced: ReactNode) => ReactNode
}

/**
 * Host settings, or the service settings when `services` is set, or the domain card when the URL asks for
 * `area=domains`. `checks` are the service checks the Services page lists, for the provider forms.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function HostSettings({ services }: Props) {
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
    return view.area === "domains" ? <DomainsSkeleton /> : services ? <ServiceRowsSkeleton /> : null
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
    return (
      <>
        <ReadOnlySettings refresh={refresh} failed={result._tag === "Failure"} />
        {services?.(undefined, null)}
      </>
    )
  }

  return (
    <>
      {waiting && <HostRequestPolling />}
      <HostControls
        host={host}
        status={host.providers}
        services={services}
        refresh={refresh}
        offline={offline}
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
