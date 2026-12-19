/**
 * Machine heartbeats, owner activity and measurements reported by this browser.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { ArrowUpRight, CpuIcon, HardDriveIcon, OfflineIcon, ServerIcon, WifiIcon } from "@envoyos/ui/icons"
import { Progress } from "@envoyos/ui/progress"
import { Effect, Fiber, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useEffect, useState } from "react"

import { homeAtom, signedOut } from "../../../atoms/home.ts"
import { example } from "../../../preview/home.ts"
import { type NativeProps, useClock } from "./types.ts"

type Browser = Navigator & {
  deviceMemory?: number
  connection?: EventTarget & { downlink?: number }
}

function Storage({ active, sample }: Pick<NativeProps, "active" | "sample">) {
  const [estimate, set] = useState<StorageEstimate>()

  useEffect(() => {
    if (!active && !sample) return
    function measure() {
      return Effect.runFork(
        Effect.tryPromise(() => navigator.storage.estimate()).pipe(
          Effect.match({ onSuccess: set, onFailure: () => set({}) })
        )
      )
    }

    let job = measure()
    const timer = sample ? undefined : setInterval(() => {
      Effect.runFork(Fiber.interrupt(job))
      job = measure()
    }, 60000)

    return () => {
      clearInterval(timer)
      Effect.runFork(Fiber.interrupt(job))
    }
  }, [active, sample])

  const usage = estimate?.usage
  const quota = estimate?.quota
  const mib = 1024 * 1024

  return (
    <>
      <div className="flex items-center gap-2 text-xs">
        <HardDriveIcon size={16} />Site storage
      </div>
      {usage !== undefined && quota ?
        (
          <>
            <div className="text-sm font-medium tabular-nums">
              {(usage / mib).toFixed(1)} MiB of {(quota / (1024 * mib)).toFixed(1)} GiB
            </div>
            <Progress size="sm" value={Math.min(100, 100 * usage / quota)} aria-label="Site storage used" />
          </>
        ) :
        <p className="text-xs">{estimate ? "Estimate unavailable" : "Checking…"}</p>}
    </>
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
    <>
      <span className="flex items-center gap-2 text-base font-medium">
        {online ? <WifiIcon className="text-emerald-500" /> : <OfflineIcon />}
        {online ? "Online" : "Offline"}
      </span>
      <p className="text-xs opacity-75">
        {online && downlink ? "Est. " + downlink + " Mbps" : "Browser connection"}
      </p>
    </>
  )
}

/** @internal */
export function Device({ kind, active, sample }: NativeProps) {
  const ram = (navigator as Browser).deviceMemory

  return (
    <div className="flex size-full flex-col justify-center gap-2">
      {kind === "storage" ?
        <Storage active={active} sample={sample} /> :
        kind === "network" ?
        <Network active={active && !sample} /> :
        (
          <>
            <div className="flex items-center gap-2 text-xs font-medium">
              <CpuIcon className="text-indigo-500" size={16} />Device
            </div>
            <div className="text-base font-medium tabular-nums">{navigator.hardwareConcurrency} CPU threads</div>
            <div className="flex gap-1" aria-hidden>
              {Array.from({ length: Math.min(32, navigator.hardwareConcurrency) }, (_, i) => (
                <span key={i} className="h-2 flex-1 rounded-sm bg-indigo-500/75" />
              ))}
            </div>
            {ram && <p className="text-xs opacity-75">About {ram} GiB memory</p>}
          </>
        )}
    </div>
  )
}

const names: Record<string, string> = {
  inbox: "Unread",
  runs: "Recent jobs",
  approvals: "Approvals",
  health: "Server health"
}

/** @internal */
export function Workspace({ active, preview, sample, show, kind, size }: NativeProps) {
  const scope = useHomeScope()
  const query = sample ? example("workspace") : preview
    ? example(new URLSearchParams(location.search).get("preview") ?? "")
    : scope === "local"
    ? signedOut
    : homeAtom
  const status = useAtomValue(query)
  const summary = Option.getOrUndefined(AsyncResult.value(status))
  const now = useClock(active && !sample && kind === "health", 60000)
  const events = kind === "inbox"
    ? summary?.inbox.filter((row) => row.status.toLowerCase() === "unread")
    : kind === "approvals"
    ? summary?.approvals
    : summary?.runs
  const machines = summary?.machines ?? []
  const first = machines[0]
  const count = kind === "health" ? machines.length : events?.length ?? 0
  const heading = names[kind]

  if (!summary) {
    return (
      <div className="grid gap-1 text-xs">
        <span>{heading}</span>
        {scope === "local" ? "Sign in to view" : status._tag === "Failure" ? "Unavailable" : "Loading…"}
      </div>
    )
  }

  return (
    <Button
      variant="unstyled"
      size="custom"
      className="flex size-full min-h-0 flex-col items-stretch justify-center gap-1 text-left"
      onClick={() => !sample && show("activity")}
      aria-label={"Open activity for " + heading}
    >
      <span className="flex items-center justify-between gap-1 text-xs opacity-80">
        {heading}
        {sample ? <span className="text-[10px]">Sample</span> : <ArrowUpRight size={14} />}
      </span>
      {kind === "health" && first ?
        (
          <>
            <span className="flex min-w-0 items-center gap-1.5">
              <ServerIcon size={16} />
              <span className="truncate text-sm font-medium">{first.name}</span>
              {count > 1 ? "+" + (count - 1) : ""}
            </span>
            <span className="text-xs opacity-80">
              {first.draining
                ? "Draining"
                : !first.heartbeat
                ? "No heartbeat"
                : "Last seen " + Math.max(0, Math.floor((now.getTime() - first.heartbeat) / 60000)) + " min ago"}
            </span>
          </>
        ) :
        (
          <>
            <span className="text-2xl leading-none font-medium tabular-nums">{count}</span>
            {kind !== "health" &&
              events?.slice(0, size.endsWith("x1") ? 1 : 4).map((item) => (
                <span key={item.id} className="truncate text-xs opacity-80">{item.title}</span>
              ))}
          </>
        )}
      {status._tag === "Failure" && <span className="text-xs">Last known values</span>}
    </Button>
  )
}
