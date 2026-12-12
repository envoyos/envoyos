import { Device } from "@envoyos/tide-domain/devices/Device"
import { DeviceId, UserId } from "@envoyos/tide-domain/Ids"
import { Button } from "@envoyos/tide-ui/button"
import { SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import * as DateTime from "effect/DateTime"
import { PlusIcon, PuzzleIcon } from "lucide-react"
import { useCallback, useMemo, useState } from "react"
import { useNow } from "../../../hooks/useNow.ts"
import { devicesAtom } from "../atoms/settings.ts"
import { DeviceRow } from "../components/DeviceRow.tsx"
import { Loaded } from "../components/Loaded.tsx"
import { NewDeviceDialog } from "../components/NewDeviceDialog.tsx"
import { PairExtensionDialog } from "../components/PairExtensionDialog.tsx"

// The shape the skeleton is measured from while the devices load.
const SAMPLE: ReadonlyArray<Device> = [1, 2].map((n) =>
  new Device({
    id: DeviceId.make(`device_01jf8zq3m27ab8c4d5e6f7g8h${n}`),
    userId: UserId.make("user_01jf8zq3m27ab8c4d5e6f7g8h1"),
    name: "A device's name",
    scopes: ["read", "write"],
    createdAt: DateTime.makeUnsafe(0),
    lastUsedAt: DateTime.makeUnsafe(0),
    revokedAt: null
  })
)

/**
 * Device tokens: the extension in each browser, paired with a one-time code, and each agent, made here with its token
 * shown once.
 */
export function DevicesScreen() {
  const [pairing, setPairing] = useState(false)
  const [making, setMaking] = useState(false)
  const pair = useCallback(() => setPairing(true), [])
  const make = useCallback(() => setMaking(true), [])
  const action = useMemo(() => (
    <>
      <Button variant="outline" size="sm" onClick={make}>
        <PlusIcon aria-hidden="true" />
        New device
      </Button>
      <Button size="sm" onClick={pair}>
        <PuzzleIcon aria-hidden="true" />
        Pair the extension
      </Button>
    </>
  ), [make, pair])
  return (
    <>
      <SettingsSection
        title="Connected devices"
        action={action}
      >
        <Loaded atom={devicesAtom} sample={SAMPLE} what="your devices">{renderDevices}</Loaded>
      </SettingsSection>
      <PairExtensionDialog open={pairing} onOpenChange={setPairing} />
      <NewDeviceDialog open={making} onOpenChange={setMaking} />
    </>
  )
}

function renderDevices(devices: ReadonlyArray<Device>) {
  return <DeviceRows all={devices} />
}

// Revoked devices are listed by the API for the record; Settings shows the ones that still work.
function DeviceRows({ all }: { readonly all: ReadonlyArray<Device> }) {
  const now = useNow(60_000)
  const devices = all.filter((device) => device.revokedAt === null && !device.inactive)
  if (devices.length === 0) {
    return (
      <p className="py-5 text-[14px] text-fg-muted">
        No connected devices.
      </p>
    )
  }
  return devices.map((device) => <DeviceRow key={device.id} device={device} now={now} />)
}
