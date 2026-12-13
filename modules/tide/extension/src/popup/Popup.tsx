import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { Label } from "@envoyos/tide-ui/label"
import { Switch } from "@envoyos/tide-ui/switch"
import { Lockup } from "@envoyos/tide-ui/tide/logo"
import { DownloadIcon, ExternalLinkIcon, Link2Icon, RefreshCwIcon, SettingsIcon, TriangleAlertIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { allOf } from "../shared/Counts.ts"
import { ask } from "../shared/Messages.ts"
import { readSettings, writeSettings } from "../shared/Settings.ts"
import { needsPairing, type Status } from "../shared/Status.ts"
import { useInstallation } from "../shared/useInstallation.ts"
import { useStatus } from "../shared/useStatus.ts"
import { driftOf, sizeOf, stateOf, whenOf } from "../shared/Wording.ts"
import { Accounts } from "./Accounts.tsx"
import { Activity } from "./Activity.tsx"
import { Connect } from "./Connect.tsx"
import { Figures } from "./Figures.tsx"
import { OverlaySwitches } from "./OverlaySwitches.tsx"

const openSettings = () => void chrome.runtime.openOptionsPage()
const openDownload = () => void chrome.tabs.create({ url: chrome.runtime.getURL("options.html#download") })

// What happens to captures, in a sentence: kept here while offline, else what waits and when the last upload was.
const uploadsOf = (status: Status, now: number): string => {
  const kept = `${status.kept.records.toLocaleString()} captures kept here, ${sizeOf(status.kept.bytes)}.`
  if (status.offline) return kept
  const waiting = status.queued.records === 0
    ? "Nothing waiting to upload."
    : `${status.queued.records.toLocaleString()} waiting to upload.`
  const last = status.lastUpload === null ? "" : ` Last upload ${whenOf(status.lastUpload.at, now)}.`
  return `${waiting}${last}`
}

export function Popup() {
  const [read, update] = useStatus()
  const [serverUrl, setServerUrl] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  // Pairing again, by choice: another address, or a new code. On a phone there may be no options page to do it in.
  const [repairing, setRepairing] = useState(false)
  // The X account whose numbers show: `undefined` for all of them.
  const [selected, setSelected] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    void readSettings().then((settings) => setServerUrl(settings.serverUrl))
  }, [])

  const sync = useCallback(() => {
    setSyncing(true)
    ask({ type: "sync" }).then(update).finally(() => setSyncing(false))
  }, [update])

  const set = useCallback(
    (changes: { readonly paused?: boolean; readonly offline?: boolean }) =>
      void writeSettings(changes).then(() => ask({ type: "status" })).then(update),
    [update]
  )
  const pause = useCallback((paused: boolean) => set({ paused }), [set])
  const identity = useInstallation(read && !read.status.offline && read.status.identity ? serverUrl : null)
  const openTide = useCallback(() => {
    if (identity) void chrome.tabs.create({ url: identity.origin })
  }, [identity])
  const goOffline = useCallback((offline: boolean) => set({ offline }), [set])
  const repair = useCallback(() => setRepairing((now) => !now), [])
  const paired = useCallback(() => {
    setRepairing(false)
    void readSettings().then((settings) => setServerUrl(settings.serverUrl))
    void ask({ type: "status" }).then(update)
  }, [update])

  if (read === null) return <main className="h-[520px] w-[380px] max-w-full bg-bg" />
  const { now, status } = read

  const state = stateOf(status, now)
  const account = status.today.find((today) => today.viewerId === selected)
  const shown = account ?? allOf(status.today)
  const connected = status.connection !== "none"
  const pairing = repairing || (needsPairing(status) && !status.offline)
  const drift = driftOf(shown.counts)

  return (
    <main className="flex w-[380px] max-w-full flex-col gap-4 bg-bg p-4 text-fg">
      <header className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <Lockup size="sm" />
          <Badge tone={state.tone} dot={state.tone === "live" ? "pulse" : true}>{state.label}</Badge>
        </div>
        {identity && <p className="truncate text-xs text-fg-muted">{identity.name} · {identity.app}</p>}
        {state.detail !== null && <p className="text-[13px] text-fg-muted">{state.detail}</p>}
      </header>

      {pairing && serverUrl !== null && (
        <section aria-labelledby="connect-heading" className="flex flex-col gap-3 rounded-xl p-4 shadow-hairline">
          <h2 id="connect-heading" className="text-[15px] font-semibold">Connect to tide</h2>
          <Connect serverUrl={serverUrl} onPaired={paired} />
        </section>
      )}

      <Accounts
        accounts={status.today}
        selected={account === undefined ? undefined : selected}
        onSelect={setSelected}
      />

      <Figures counts={shown.counts} />
      {shown.counts.records === 0 && (
        <p className="-mt-2 text-[13px] text-fg-muted">
          Browse X and counts appear here.
        </p>
      )}

      {drift !== null && (
        <output className="-mt-2 flex gap-2 text-[13px] leading-[18px] text-fg-muted">
          <TriangleAlertIcon aria-hidden="true" className="mt-px size-4 shrink-0 text-warning" />
          {drift}
        </output>
      )}

      <Activity lastHour={shown.lastHour} now={now} />

      <p className="text-[13px] text-fg-muted">{uploadsOf(status, now)}</p>

      {connected && <OverlaySwitches offline={status.offline} />}

      <footer className="-mx-4 -mb-4 flex items-center justify-between gap-2 border-t border-border px-4 py-2.5">
        <div className="flex items-center gap-4">
          <Label className="text-[13px]">
            <Switch checked={status.paused} onCheckedChange={pause} size="sm" />
            Pause
          </Label>
          <Label className="text-[13px]">
            <Switch checked={status.offline} onCheckedChange={goOffline} size="sm" />
            Offline
          </Label>
        </div>
        <div className="flex items-center">
          <Button variant="ghost" size="icon-sm" aria-label="Download" onClick={openDownload}>
            <DownloadIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Upload now"
            disabled={syncing || !connected || status.offline}
            onClick={sync}
          >
            <RefreshCwIcon className={syncing ? "motion-safe:animate-spin" : undefined} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Pair again"
            aria-pressed={repairing}
            onClick={repair}
          >
            <Link2Icon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Settings" onClick={openSettings}>
            <SettingsIcon />
          </Button>
          {identity && connected && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={"Open " + identity.app}
              onClick={openTide}
            >
              <ExternalLinkIcon />
            </Button>
          )}
        </div>
      </footer>
    </main>
  )
}
