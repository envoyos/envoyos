/**
 * Measurements this browser reports: its storage, connection and hardware.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { CpuIcon, HardDriveIcon, OfflineIcon, WifiIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { useEffect, useState } from "react"

import { Ring } from "../components/Ring.tsx"
import { column, Figure, WidgetHead, WidgetRow, words } from "../components/WidgetParts.tsx"
import type { NativeProps } from "./types.ts"

type Browser = Navigator & {
  deviceMemory?: number
  connection?: EventTarget & { downlink?: number }
}

function Storage({ active, sample }: Pick<NativeProps, "active" | "sample">) {
  const [estimate, set] = useState<StorageEstimate>()
  const format = useFormat()

  useEffect(() => {
    if (!active && !sample) return

    let current = true

    // A browser without the Storage API throws on access, which the chain also reads as no estimate.
    function measure() {
      void Promise.resolve().then(() => navigator.storage.estimate()).then(
        (next) => {
          if (current) set(next)
        },
        () => {
          if (current) set({})
        }
      )
    }

    measure()
    const timer = sample ? undefined : setInterval(measure, 60000)

    return () => {
      current = false
      clearInterval(timer)
    }
  }, [active, sample])

  const usage = estimate?.usage
  const quota = estimate?.quota

  const share = usage !== undefined && quota ? usage / quota : 0

  return (
    <div className={column}>
      <WidgetHead icon={HardDriveIcon} tone="text-sky-500" title="Site storage" />
      {usage !== undefined && quota ?
        (
          <>
            <div className="tall:grid tall:flex-1 tall:place-items-center">
              <Ring share={share} tone="stroke-sky-500">
                <span className="grid gap-1 tall:justify-items-center">
                  <span className={words + " tall:text-[clamp(28px,12cqmin,60px)]"}>{format.bytes(usage)}</span>
                  <span className="text-xs opacity-75 tabular-nums">of {format.bytes(quota)}</span>
                </span>
              </Ring>
            </div>
            <Progress
              size="sm"
              className="tall:sr-only"
              value={Math.min(100, 100 * share)}
              aria-label="Site storage used"
            />
          </>
        ) :
        <p className="text-xs opacity-75">{estimate ? "This browser doesn’t say." : "Checking…"}</p>}
    </div>
  )
}

function Network({ active }: { active: boolean }) {
  const connection = (navigator as Browser).connection
  const [{ online, downlink }, set] = useState({ online: navigator.onLine, downlink: connection?.downlink })

  useEffect(() => {
    if (!active) return
    const refresh = () => set({ online: navigator.onLine, downlink: connection?.downlink })
    refresh()
    connection?.addEventListener("change", refresh)
    window.addEventListener("online", refresh)
    window.addEventListener("offline", refresh)

    return () => {
      connection?.removeEventListener("change", refresh)
      window.removeEventListener("online", refresh)
      window.removeEventListener("offline", refresh)
    }
  }, [active, connection])

  return (
    <div role="status" className={column}>
      <WidgetHead
        icon={online ? WifiIcon : OfflineIcon}
        tone={online ? "text-emerald-500" : "text-orange-500"}
        title="Network"
      />
      <Figure
        className={words}
        value={online ? "Online" : "Offline"}
        detail={online && downlink ? "About " + downlink + " Mbps" : "This browser’s connection"}
      />
    </div>
  )
}

function Hardware() {
  const format = useFormat()
  const threads = navigator.hardwareConcurrency
  const memory = (navigator as Browser).deviceMemory
  const ram = memory && format.bytes(memory * 1024 ** 3)

  return (
    <div className={column}>
      <WidgetHead icon={CpuIcon} tone="text-indigo-500" title="Device" />
      <Figure
        value={threads}
        unit={threads === 1 ? "thread" : "threads"}
        detail={ram && <span className="tall:hidden">{ram}+ memory</span>}
      />
      <span className="flex h-2 gap-0.5 narrow:hidden" aria-hidden="true">
        {Array.from({ length: Math.min(32, threads) }, (_, i) => (
          <span key={i} className="flex-1 rounded-full bg-indigo-500/75" />
        ))}
      </span>
      <span className="hidden grid-cols-1 divide-y divide-current/10 tall:grid">
        {ram && <WidgetRow name="Memory" value={ram + " or more"} />}
        <WidgetRow name="Screen" value={screen.width + " × " + screen.height} />
      </span>
    </div>
  )
}

/** @internal */
export function Device({ kind, active, sample }: NativeProps) {
  if (kind === "storage") return <Storage active={active} sample={sample} />
  if (kind === "network") return <Network active={active && !sample} />

  return <Hardware />
}
