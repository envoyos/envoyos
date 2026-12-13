import { SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { appName } from "../../../lib/identity.ts"
import { TELEGRAM_COMMANDS } from "../model/words.ts"

/** What to send the bot: its commands, and that anything else is asked of tide. */
export function TelegramCommands() {
  return (
    <SettingsSection
      title="Talking to the bot"
      description={`Send a question, post link or screenshot to Ask ${appName}.`}
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2.5 py-4 text-[13px] leading-[18px] max-sm:grid-cols-1 max-sm:gap-y-1">
        {TELEGRAM_COMMANDS.map(({ command, does }) => (
          <div key={command} className="contents">
            <dt className="font-mono font-medium text-fg">{command}</dt>
            <dd className="text-fg-muted max-sm:mb-2">{does}</dd>
          </div>
        ))}
      </dl>
    </SettingsSection>
  )
}
