import { Lockup } from "@envoyos/tide-ui/tide/logo"
import { useCallback, useEffect, useState } from "react"
import { Connect } from "../popup/Connect.tsx"
import { readSettings, type Settings, writeSettings } from "../shared/Settings.ts"
import { useInstallation } from "../shared/useInstallation.ts"
import { useStatus } from "../shared/useStatus.ts"
import { Download } from "./Download.tsx"
import { Section, SettingSwitch, SwitchRow } from "./Section.tsx"
import { Storage } from "./Storage.tsx"

export function Options() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [read, update] = useStatus()

  useEffect(() => {
    void readSettings().then(setSettings)
  }, [])

  const ready = settings !== null && read !== null
  // The popup's download button opens this page at `#download`: it is scrolled to once it has rendered.
  useEffect(() => {
    if (ready && location.hash === "#download") document.getElementById("download")?.scrollIntoView()
  }, [ready])

  const change = useCallback((changes: Partial<Settings>) => void writeSettings(changes).then(setSettings), [])
  const paired = useCallback(() => void readSettings().then(setSettings), [])

  const identity = useInstallation(ready && !read.status.offline && read.status.identity ? settings.serverUrl : null)

  if (!ready) return null

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-8 bg-bg px-4 py-10 text-fg">
      <header>
        <Lockup size="md" />
      </header>

      <Section title="Connection">
        {identity && (
          <a className="text-sm font-medium hover:underline" href={identity.origin} target="_blank" rel="noreferrer">
            {identity.name} · {identity.app}
          </a>
        )}
        {read.status.identity !== null && (
          <p className="text-sm">
            Paired as {read.status.identity.deviceName} for {read.status.identity.userName}.{" "}
            <span className="text-fg-muted">A new code pairs it again, here or at another address.</span>
          </p>
        )}
        <Connect serverUrl={settings.serverUrl} onPaired={paired} />
      </Section>

      <Section title="Capture">
        <SwitchRow label="What you do on X" detail="Posts on screen, clicks, pages and videos.">
          <SettingSwitch settings={settings} name="captureInterface" onChange={change} />
        </SwitchRow>
        <SwitchRow label="Analytics pages" detail="Your figures when you open X's analytics.">
          <SettingSwitch settings={settings} name="captureAnalytics" onChange={change} />
        </SwitchRow>
        <SwitchRow label="Pause" detail="Capture nothing.">
          <SettingSwitch settings={settings} name="paused" onChange={change} />
        </SwitchRow>
      </Section>

      <Storage settings={settings} status={read.status} onChange={change} onStatus={update} />

      <Download status={read.status} />

      <p className="text-[13px] text-fg-muted">
        Never captured: messages, chat, passwords, tokens, cookies, settings, sign-in or payments. Requests to X that
        tide doesn't read are reported by name and page only, never what they hold, so tide notices when X renames one.
      </p>
    </main>
  )
}
