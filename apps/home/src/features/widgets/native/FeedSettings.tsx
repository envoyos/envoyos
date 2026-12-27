/**
 * The settings of the widgets that read a public feed: where to read, and the owner's permission to do so.
 * @stability unstable
 * @since 0.0.1
 */
import { InfoTip } from "@envoyos/ui/info-tip"
import { Input } from "@envoyos/ui/input"
import { SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"

import { endpoint } from "./feeds.ts"
import type { NativeProps } from "./types.ts"

/** @internal */
export function FeedSettings({ kind, settings, save, preview }: NativeProps) {
  const location = kind === "sun" || kind === "weather"
  const field = (key: string, title: string, hint?: string) => (
    <SettingsRow title={title} hint={hint}>
      <Input
        className="w-44"
        aria-label={title}
        maxLength={140}
        value={settings[key] ?? ""}
        onChange={(e) => save({ ...settings, [key]: e.target.value, allowed: "no" })}
      />
    </SettingsRow>
  )
  const ready = !!endpoint(kind, settings)

  return (
    <>
      {location
        ? (
          <>
            {field("latitude", "Latitude", ready ? undefined : "For example 35.31.")}
            {field("longitude", "Longitude", ready ? undefined : "For example 139.54.")}
          </>
        )
        : field(
          "account",
          kind === "github" ? "GitHub username" : "GitHub repository",
          !ready && settings.account
            ? "Check the spelling and remove any spaces or links."
            : kind === "github"
            ? undefined
            : "As owner/repo."
        )}
      {kind !== "sun" && !preview && (
        <SettingsRow
          title={
            <>
              {location ? "Get weather from Open-Meteo" : "Read from GitHub"}
              <InfoTip label="What this sends">
                {location
                  ? "Your coordinates, rounded to two decimal places, every 15 minutes while the widget is visible."
                  : "The name you enter, every 15 minutes while the widget is visible. It reads public records only."}
              </InfoTip>
            </>
          }
        >
          <Switch
            aria-label={location ? "Get weather from Open-Meteo" : "Read from GitHub"}
            disabled={!ready}
            checked={ready && settings.allowed === "yes"}
            onCheckedChange={(enabled) => save({ ...settings, allowed: enabled ? "yes" : "no" })}
          />
        </SettingsRow>
      )}
    </>
  )
}
