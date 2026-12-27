/**
 * The Desktop section of Personalization: theme, accent, clock, icons, the dock and quick capture.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"
import { ThemeSwitch } from "@envoyos/ui/theme"

import { useHourCycle } from "../../../hooks/useHourCycle.ts"
import { CaptureSetting } from "../../capture/components/CaptureSetting.tsx"
import { iconSizes, type usePersonalization } from "../hooks/usePersonalization.ts"
import { Choices } from "./Choices.tsx"

/** @internal */
export function DesktopSettings({ prefs: p, signedIn }: {
  readonly prefs: ReturnType<typeof usePersonalization>
  readonly signedIn: boolean
}) {
  const [hourCycle, setHourCycle] = useHourCycle()

  return (
    <div className="grid gap-6">
      <SettingsList title="Appearance" level={3}>
        <SettingsRow title="Theme">
          <ThemeSwitch className="w-44 max-w-full" />
        </SettingsRow>
        <SettingsRow title="Accent">
          <div className="flex gap-2.5">
            {["blue", "purple", "pink", "orange", "yellow", "green"].map((tone) => (
              <Button
                variant="unstyled"
                size="custom"
                key={tone}
                aria-label={tone + " accent"}
                aria-pressed={p.accent === tone}
                data-swatch={tone}
                onClick={() => p.setAccent(tone)}
                className="relative size-5 rounded-full bg-[var(--swatch,#2081f9)] outline-offset-2 outline-icon-muted before:absolute before:-inset-1.5 aria-pressed:outline-2"
              />
            ))}
          </div>
        </SettingsRow>
        <SettingsRow title="Clock" hint="Used for times in Home and Console.">
          <Choices
            name="Clock"
            options={[{ value: "h23", label: "24-hour" }, { value: "h12", label: "12-hour" }]}
            value={hourCycle}
            change={setHourCycle}
          />
        </SettingsRow>
      </SettingsList>
      <SettingsList title="Icons and dock" level={3}>
        <SettingsRow title="Desktop icons">
          <Switch aria-label="Desktop icons" checked={p.icons} onCheckedChange={p.toggleIcons} />
        </SettingsRow>
        <SettingsRow title="Icon size">
          <Choices
            name="Icon size"
            options={iconSizes.map((value) => ({ value, label: value }))}
            value={p.size}
            change={p.setSize}
          />
        </SettingsRow>
        <SettingsRow title="Dock position" className="max-sm:hidden">
          <Choices
            name="Dock position"
            options={[
              { value: "left", label: "Left" },
              { value: "bottom", label: "Bottom" },
              { value: "right", label: "Right" }
            ]}
            value={p.position}
            change={p.setEdge}
          />
        </SettingsRow>
        <SettingsRow title="Hide the dock until I need it" className="max-sm:hidden">
          <Switch
            aria-label="Hide the dock until I need it"
            checked={p.auto === "on"}
            onCheckedChange={(checked) => p.setAuto(checked ? "on" : "off")}
          />
        </SettingsRow>
      </SettingsList>
      {signedIn && (
        <SettingsList>
          <CaptureSetting />
        </SettingsList>
      )}
    </div>
  )
}
