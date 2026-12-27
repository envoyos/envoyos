/**
 * The services behind the apps: what the owner set up, how the server is doing, then everything that seldom needs a
 * look.
 * @stability unstable
 * @since 0.0.1
 */
import { useSetup } from "@envoyos/react-host/setup/Save"
import { setupAtom } from "@envoyos/react-host/setup/SetupAtoms"
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useRef } from "react"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { hostStatusAtom } from "../../platform/atoms/host.ts"
import { serviceChecksAtom } from "../atoms/services.ts"
import { HostSettings } from "../components/HostSettings.tsx"
import { OtherServices } from "../components/OtherServices.tsx"
import { ServerRows } from "../components/ServerRows.tsx"
import { ServiceRows } from "../components/ServiceRows.tsx"
import { ServicesSkeleton } from "../components/SettingsSkeleton.tsx"
import { SignInCallbacks } from "../components/SignInCallbacks.tsx"

function Services() {
  const setup = useSetup()
  const checks = Option.getOrElse(AsyncResult.value(useAtomValue(serviceChecksAtom)), () => [])
  const recheck = useAtomRefresh(serviceChecksAtom)
  const refreshHost = useAtomRefresh(hostStatusAtom)
  const host = Option.getOrUndefined(AsyncResult.value(useAtomValue(hostStatusAtom)))

  // A save made here changes what the host reports before its next poll.
  const { refresh: refreshSetup, settled } = setup
  useEffect(() => {
    if (settled) refreshHost()
  }, [refreshHost, settled])

  // A new revision of the host's settings reruns the checks on the server and can turn a service off.
  const revision = host?.providers?.revision
  const previous = useRef(revision)
  useEffect(() => {
    const changed = previous.current !== undefined && previous.current !== revision
    previous.current = revision
    if (!changed) return

    recheck()
    refreshSetup()
  }, [recheck, refreshSetup, revision])

  return (
    <PageColumn kind="form" className="grid gap-6 pb-16">
      <HostSettings
        services={(changes, advanced) => (
          <>
            <ServiceRows setup={setup} checks={checks} host={changes} />
            <ServerRows />
            <OtherServices checks={checks}>
              <SignInCallbacks />
              {advanced}
            </OtherServices>
          </>
        )}
      />
    </PageColumn>
  )
}

/**
 * The Services page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServicesScreen() {
  return (
    <QueryState atom={setupAtom} name="services" pending={<ServicesSkeleton />}>
      {() => <Services />}
    </QueryState>
  )
}
