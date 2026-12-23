/**
 * The panel that edits desktop preferences for wallpapers, shortcuts and widgets, and, for a signed-in owner, this
 * device's notifications.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Label } from "@envoyos/ui/label"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/ui/segmented-control"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { ThemeSwitch } from "@envoyos/ui/theme"
import { lazy, Suspense, useId, useState } from "react"

import { useHourCycle } from "../../../hooks/useHourCycle.ts"
import { CaptureSetting } from "../../capture/components/CaptureSetting.tsx"
import { Volume } from "../../wallpapers/sound/Volume.tsx"
import type { DesktopBoard } from "../../widgets/hooks/useBoard.ts"
import { iconSizes, type usePersonalization, wallpaperModes } from "../hooks/usePersonalization.ts"
import { defaultScene } from "../model/gallery.ts"
import { Picture } from "./Picture.tsx"
import { WallpaperPicker } from "./WallpaperPicker.tsx"
import { WidgetSettings } from "./WidgetSettings.tsx"

// Only an owner who opens this section loads the push code.
const DeviceNotifications = lazy(() =>
  import("../../notifications/components/DeviceNotifications.tsx").then((module) => ({
    default: module.DeviceNotifications
  }))
)

function Choices(
  { name, options, value, change }: {
    name: string
    options: Array<string>
    value: string
    change: (value: string) => void
  }
) {
  return (
    <SegmentedControl
      size={name === "Personalization" ? "md" : "sm"}
      className="max-w-full gap-1"
      aria-label={name}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") change(next)
      }}
    >
      {options.map((option) => (
        <SegmentedControlItem className="flex-none px-2.5 capitalize @min-[360px]:px-4" key={option} value={option}>
          {option}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
const row = "flex w-full flex-wrap items-center justify-between gap-2 py-2"

function Clock() {
  const [hourCycle, change] = useHourCycle()
  const id = useId()

  return (
    <div className={row}>
      <div className="grid gap-0.5">
        <span id={id + "label"}>Clock</span>
        <span id={id + "hint"} className="text-xs text-fg-muted">Used for times in Home and Console.</span>
      </div>
      <SegmentedControl
        size="sm"
        className="max-w-full gap-1"
        aria-labelledby={id + "label"}
        aria-describedby={id + "hint"}
        value={hourCycle}
        onValueChange={(next) => {
          if (typeof next === "string") change(next)
        }}
      >
        <SegmentedControlItem className="flex-none px-2.5 @min-[360px]:px-4" value="h23">24-hour</SegmentedControlItem>
        <SegmentedControlItem className="flex-none px-2.5 @min-[360px]:px-4" value="h12">12-hour</SegmentedControlItem>
      </SegmentedControl>
    </div>
  )
}
/** @internal */
export function Personalization(
  { prefs: p, preview, signedIn, board, openLibrary }: {
    prefs: ReturnType<typeof usePersonalization>
    preview: boolean
    signedIn: boolean
    board: DesktopBoard
    openLibrary: () => void
  }
) {
  const [section, setSection] = useState("Wallpaper")
  return (
    <div className="@container px-3 py-4 text-[13px] sm:p-5">
      <div className="mb-5 flex justify-center">
        <Choices
          name="Personalization"
          value={section}
          change={setSection}
          options={signedIn
            ? ["Wallpaper", "Desktop", "Widgets", "Notifications"]
            : ["Wallpaper", "Desktop", "Widgets"]}
        />
      </div>
      {section === "Wallpaper" && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">Background</span>
            <Button variant="secondary" onClick={openLibrary}>
              Open wallpaper library
            </Button>
            {p.photo && (
              <Picture
                id="background"
                preview={preview}
                change={(url) => {
                  p.setPhoto(url)
                  p.choose(url ? "photo" : defaultScene.id)
                  p.setMode("Fixed")
                }}
              />
            )}
          </div>
          {p.missingPack && (
            <p role="status" className="mb-3 text-xs text-fg-muted">
              {p.missingPack} isn’t downloaded on this device, so Home shows Dusk. Download it in the wallpaper library.
            </p>
          )}
          <WallpaperPicker prefs={p} openLibrary={openLibrary} />
          <div className="my-4 border-y border-hairline py-4">
            <Volume prefs={p} />
          </div>
          <div className={row}>
            Change<Choices
              name="Change wallpaper"
              options={wallpaperModes}
              value={p.mode}
              change={p.setMode}
            />
          </div>
          {p.mode === "Adaptive" && (
            <p className="text-xs text-fg-muted">
              Dark wallpaper: {p.bundled.find((item) => item.id === p.rotation.dark)?.name ??
                p.library.items.find((item) => item.id === p.rotation.dark)?.manifest.name ?? p.rotation.dark}
            </p>
          )}
          <div className={row}>
            Image fit<Choices name="Image fit" options={["Fill", "Fit", "Center"]} value={p.fit} change={p.setFit} />
          </div>
          <div className="grid grid-cols-[auto_1fr] items-center gap-4 pt-2">
            Dimming<Slider
              thumbLabels={["Dimming"]}
              value={p.dim}
              max={80}
              step={5}
              onValueChange={(n) => p.setDim(String(n))}
            />Blur<Slider thumbLabels={["Blur"]} value={p.blur} max={24} onValueChange={(n) => p.setBlur(String(n))} />
          </div>
          <p className="mt-4 text-xs text-fg-muted">Import pictures, videos and packages in the wallpaper library.</p>
        </>
      )}
      {section === "Desktop" && (
        <div className="divide-y divide-hairline">
          <div className={row}>
            Theme<ThemeSwitch className="w-44 max-w-full" />
          </div>
          <Clock />
          {signedIn && <CaptureSetting className={row} />}
          <div className={row}>
            Accent<div className="flex gap-2">
              {["blue", "purple", "pink", "orange", "yellow", "green"].map((tone) => (
                <Button
                  variant="unstyled"
                  size="custom"
                  key={tone}
                  aria-label={tone + " accent"}
                  aria-pressed={p.accent === tone}
                  data-swatch={tone}
                  onClick={() => p.setAccent(tone)}
                  className="size-5 rounded-full bg-[var(--swatch,#2081f9)] aria-pressed:outline-2 outline-offset-2 outline-icon-muted"
                />
              ))}
            </div>
          </div>
          <Label className={row}>
            Show shortcuts<Switch checked={p.icons} onCheckedChange={p.toggleIcons} />
          </Label>
          <div className={row}>
            Icon size<Choices
              name="Icon size"
              options={iconSizes}
              value={p.size}
              change={p.setSize}
            />
          </div>
          <div className={row + " max-sm:hidden"}>
            Dock position<Choices
              name="Dock position"
              options={["left", "bottom", "right"]}
              value={p.position}
              change={p.setEdge}
            />
          </div>
          <Label className={row + " max-sm:hidden"}>
            Automatically hide dock<Switch
              checked={p.auto === "on"}
              onCheckedChange={(checked) => p.setAuto(checked ? "on" : "off")}
            />
          </Label>
        </div>
      )}
      {section === "Widgets" && <WidgetSettings board={board} visible={p.widgets} toggleVisible={p.toggleWidgets} />}
      {section === "Notifications" && (
        <Suspense fallback={<p className="text-xs text-fg-muted" role="status">Loading notification settings…</p>}>
          <DeviceNotifications />
        </Suspense>
      )}
    </div>
  )
}
