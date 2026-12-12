import type { Settings } from "@envoyos/tide-domain/settings/Settings"
import { settingsAtom } from "../../../atoms/settings.ts"
import { Loaded } from "../components/Loaded.tsx"
import { TelegramCommands } from "../components/TelegramCommands.tsx"
import { TelegramLinkCard } from "../components/TelegramLinkCard.tsx"
import { TelegramAlerts, TelegramTiming } from "../components/TelegramRules.tsx"
import { useSettingsChange } from "../hooks/useSettingsChange.ts"
import { SAMPLE_SETTINGS } from "../model/sampleSettings.ts"

/** Telegram: the linked chat, when it may message, which alerts it sends and what to send it. */
export function TelegramScreen() {
  return (
    <>
      <TelegramLinkCard />
      <Loaded atom={settingsAtom} sample={SAMPLE_SETTINGS} what="your alert settings">{renderRules}</Loaded>
      <TelegramCommands />
    </>
  )
}

function renderRules(saved: Settings) {
  return <Rules saved={saved} />
}

function Rules({ saved }: { readonly saved: Settings }) {
  const { settings, change } = useSettingsChange(saved)
  return (
    <div className="grid gap-5">
      <TelegramTiming settings={settings} onChange={change} />
      <TelegramAlerts settings={settings} onChange={change} />
    </div>
  )
}
