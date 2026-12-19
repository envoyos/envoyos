/**
 * Keep the last known revision and any open draft through server restarts.
 * @stability unstable
 * @since 0.0.1
 */
import { configurationPlan, runtimeDefaults } from "@envoyos/protocol/HostProviders"
import { useMutation } from "@envoyos/react/Requests"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/accessFailure.ts"
import { hostQuery } from "../../platform/atoms/installations.ts"
import { apply, review } from "../atoms/configuration.ts"
import { DomainSettings, PreviewDomains } from "./DomainSettings.tsx"
import { HostControls } from "./HostControls.tsx"
import { RuntimeFields } from "./RuntimeFields.tsx"

function LiveSettings() {
  const { operator, view } = useScreen()
  const result = useAtomValue(hostQuery)
  const refresh = useAtomRefresh(hostQuery)
  const registry = operator.runtime.registry
  const planning = useMutation({ registry, atom: review })
  const applying = useMutation({ registry, atom: apply })
  const host = Option.getOrUndefined(AsyncResult.value(result))
  const [waiting, poll] = useState<string>()
  const busy = !!waiting || host?.history[0]?.phase === "running"

  useEffect(() => {
    const timer = setInterval(refresh, busy ? 2000 : 20000)
    return () => clearInterval(timer)
  }, [busy, refresh])

  useEffect(() => {
    if (!waiting) return
    if (host?.history.some((row) => row.id === waiting)) {
      poll(undefined)
      return
    }
  }, [host, waiting])

  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => poll(undefined), 90000)
    return () => clearTimeout(timer)
  }, [waiting])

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
            <h2 className="font-medium">{view.page === "services" ? "Service settings" : "Host settings"}</h2>
            <span className="text-xs">Applied revision</span>
          </div>
          <RuntimeFields current={runtimeDefaults} disabled />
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
        offline={result._tag === "Failure" || Date.now() - host.at > 90000}
      />
    )
  }

  if (!host?.providers || view.area === "domains") {
    return result._tag === "Failure" ?
      (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          Couldn’t load host settings.
          <Button variant="secondary" size="sm" onClick={refresh}>Retry</Button>
        </div>
      ) :
      (
        <p role="status" className="text-fg-muted">
          Host settings require a connected installation agent.
        </p>
      )
  }

  return (
    <HostControls
      host={host}
      status={host.providers}
      refresh={refresh}
      offline={result._tag === "Failure" || Date.now() - host.at > 90000}
      verify={failureTag(planning.result) === "FreshSignInRequired" ||
        failureTag(applying.result) === "FreshSignInRequired"}
      plan={(payload, receive) => {
        void planning.submitExit({ payload }).then((exit) => {
          if (exit._tag === "Success") return receive(exit.value)
          refresh()
          receive()
        })
      }}
      submit={(payload, complete) => {
        void applying.submitExit({ payload }).then((exit) => {
          poll(payload.operation)
          refresh()
          complete(exit._tag === "Success")
        })
      }}
    />
  )
}

/** @internal */
export function HostSettings() {
  const { operator, view } = useScreen()
  const simulation = operator.settingsPreview
  const [status, set] = useState(simulation?.current)

  if (!operator.preview) return <LiveSettings />
  if (!simulation || !status) return null
  if (view.area === "domains") return <PreviewDomains simulation={simulation.domain} />

  return (
    <HostControls
      status={status}
      plan={(edit, receive) => receive(configurationPlan(status, edit))}
      submit={(request, complete) => {
        const next = simulation.apply(request)
        if (next) set(next)
        complete(!!next)
      }}
    />
  )
}
