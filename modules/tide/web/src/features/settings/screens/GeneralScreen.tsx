import type { Settings } from "@envoyos/tide-domain/settings/Settings"
import { Button } from "@envoyos/tide-ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxField,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger
} from "@envoyos/tide-ui/combobox"
import { SettingsRow, SettingsSection } from "@envoyos/tide-ui/tide/settings/settings-section"
import { toast } from "@envoyos/tide-ui/toast"
import { GlobeIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { settingsAtom } from "../../../atoms/settings.ts"
import { Appearance } from "../components/Appearance.tsx"
import { Loaded } from "../components/Loaded.tsx"
import { useSettingsChange } from "../hooks/useSettingsChange.ts"
import { SAMPLE_SETTINGS } from "../model/sampleSettings.ts"
import { browserZone, zoneLabel, zoneOptions } from "../model/timeZones.ts"

const ZONE = <GlobeIcon />

/** How tide reads time and looks: the time zone your days count in, and the theme. */
export function GeneralScreen() {
  return (
    <>
      <Appearance />
      <SettingsSection title="Regional settings">
        <Loaded atom={settingsAtom} sample={SAMPLE_SETTINGS} what="your time zone">{renderZone}</Loaded>
      </SettingsSection>
    </>
  )
}

function renderZone(saved: Settings) {
  return <ZoneRow saved={saved} />
}

function ZoneRow({ saved }: { readonly saved: Settings }) {
  const { settings, change } = useSettingsChange(saved)
  const zones = useMemo(() => zoneOptions(), [])
  const browser = useMemo(() => browserZone(), [])
  const labelOf = useCallback((zone: unknown) => typeof zone === "string" ? zoneLabel(zone) : "", [])
  const pick = useCallback(async (zone: unknown) => {
    if (typeof zone !== "string" || zone === settings.timeZone) return
    if (await change({ timeZone: zone })) toast.success({ title: `Your days now count in ${zoneLabel(zone)}` })
  }, [change, settings.timeZone])
  const useBrowser = useCallback(() => void pick(browser), [browser, pick])

  return (
    <SettingsRow
      icon={ZONE}
      title="Time zone"
      stack
      description={browser === settings.timeZone ?
        undefined :
        `Browser time zone: ${zoneLabel(browser)}`}
    >
      {browser === settings.timeZone ?
        null :
        <Button variant="ghost" size="sm" onClick={useBrowser}>Use browser time zone</Button>}
      <div className="w-full sm:w-[260px]">
        <Combobox value={settings.timeZone} onValueChange={pick} itemToLabel={labelOf} autoHighlight>
          <ComboboxField>
            <ComboboxInput aria-label="Time zone" placeholder="Search for a city" />
            <ComboboxTrigger />
          </ComboboxField>
          <ComboboxContent>
            <ComboboxEmpty>No zone by that name</ComboboxEmpty>
            <ComboboxList>
              {zones.map((zone) => (
                <ComboboxItem key={zone.value} value={zone.value} label={zone.label}>
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate">{zone.label}</span>
                    <span className="shrink-0 text-[12px] text-fg-muted tabular">{zone.offset}</span>
                  </span>
                </ComboboxItem>
              ))}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>
    </SettingsRow>
  )
}
