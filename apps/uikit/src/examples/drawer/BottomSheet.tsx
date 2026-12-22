/**
 * Drawer example: project settings in a bottom sheet, saved when it closes.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  Drawer,
  DrawerBody,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from "@envoyos/ui/drawer"
import { SettingsIcon } from "@envoyos/ui/icons"
import { Switch } from "@envoyos/ui/switch"
import { toast } from "@envoyos/ui/toast"

type Setting = "notifications" | "archive" | "sync"

const SETTINGS: ReadonlyArray<{ readonly key: Setting; readonly label: string; readonly hint: string }> = [
  { key: "notifications", label: "Daily summary", hint: "An email at 9:00 each morning" },
  { key: "archive", label: "Auto archive", hint: "Closed tasks after 90 days" },
  { key: "sync", label: "Sync", hint: "Mirror changes to GitHub" }
]

/**
 * Project settings in a bottom sheet, saved when it closes.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function BottomSheet() {
  const [settings, setSettings] = useState<Record<Setting, boolean>>({
    notifications: true,
    archive: false,
    sync: true
  })

  const done = () => {
    const on = SETTINGS.filter((setting) => settings[setting.key]).length
    toast.success("Settings saved", { description: `${on} of ${SETTINGS.length} turned on for Website.` })
  }

  return (
    <Drawer>
      <DrawerTrigger>
        <SettingsIcon aria-hidden="true" />
        Settings
      </DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="text-center">
          <DrawerTitle>Website settings</DrawerTitle>
          <DrawerDescription>Changes apply to everyone on the project.</DrawerDescription>
        </DrawerHeader>
        <DrawerBody>
          <ul className="overflow-hidden rounded-xl shadow-hairline">
            {SETTINGS.map((setting) => (
              <li
                key={setting.key}
                className="flex min-h-16 items-center gap-3 px-4 py-2.5 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{setting.label}</span>
                  <span className="text-sm text-fg-muted">{setting.hint}</span>
                </div>
                <Switch
                  checked={settings[setting.key]}
                  onCheckedChange={(on) => setSettings({ ...settings, [setting.key]: on })}
                  aria-label={setting.label}
                />
              </li>
            ))}
          </ul>
        </DrawerBody>
        <DrawerFooter>
          <DrawerClose variant="primary" action={done}>Done</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
