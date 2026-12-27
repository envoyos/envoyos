/**
 * The window that edits the desktop's preferences for wallpapers, icons and widgets, and, for a signed-in owner, this
 * device's notifications.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { lazy, Suspense, useState } from "react"

import type { DesktopBoard } from "../../widgets/hooks/useBoard.ts"
import type { usePersonalization } from "../hooks/usePersonalization.ts"
import { Choices } from "./Choices.tsx"
import { DesktopSettings } from "./DesktopSettings.tsx"
import { WallpaperSettings } from "./WallpaperSettings.tsx"
import { WidgetSettings } from "./WidgetSettings.tsx"

// Only an owner who opens this section loads the push code.
const DeviceNotifications = lazy(() =>
  import("../../notifications/components/DeviceNotifications.tsx").then((module) => ({
    default: module.DeviceNotifications
  }))
)

const sections = ["Wallpaper", "Desktop", "Widgets", "Notifications"] as const

/** @internal */
export function Personalization(
  { prefs, preview, signedIn, board, openLibrary }: {
    prefs: ReturnType<typeof usePersonalization>
    preview: boolean
    signedIn: boolean
    board: DesktopBoard
    openLibrary: () => void
  }
) {
  const [section, setSection] = useState<typeof sections[number]>("Wallpaper")

  return (
    <div className="@container grid grid-cols-1 gap-5 p-4 text-[13px] sm:p-5">
      <Choices
        block
        name="Personalization"
        value={section}
        change={setSection}
        options={sections.filter((name) => signedIn || name !== "Notifications")
          .map((value) => ({ value, label: value }))}
      />
      {section === "Wallpaper" && <WallpaperSettings prefs={prefs} preview={preview} openLibrary={openLibrary} />}
      {section === "Desktop" && <DesktopSettings prefs={prefs} signedIn={signedIn} />}
      {section === "Widgets" && (
        <WidgetSettings board={board} visible={prefs.widgets} toggleVisible={prefs.toggleWidgets} />
      )}
      {section === "Notifications" && (
        <Suspense fallback={<SkeletonBox height={56} radius={12} />}>
          <DeviceNotifications />
        </Suspense>
      )}
    </div>
  )
}
