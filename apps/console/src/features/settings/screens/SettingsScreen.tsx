/**
 * Workspace settings, addresses and notifications.
 * @stability unstable
 * @since 0.0.1
 */
import { identity, IdentityMark } from "@envoyos/react-host/IdentityMark"
import { origins } from "@envoyos/react/Branding"
import { buttonVariants } from "@envoyos/ui/button"
import { CopyButton } from "@envoyos/ui/copy-button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ClockIcon, GlobeIcon, MoonIcon } from "@envoyos/ui/icons"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { ThemeSwitch } from "@envoyos/ui/theme"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { HostSettings } from "../components/HostSettings.tsx"
import { NotificationsScreen } from "./NotificationsScreen.tsx"

function Workspace() {
  const { href } = useScreen()
  const { settings } = useFormat()

  const home = origins("app").home
  const link = buttonVariants({ variant: "secondary" })

  return (
    <>
      <SettingsList>
        <SettingsRow
          icon={<IdentityMark app="home" size={20} />}
          title={identity?.name ?? "EnvoyOS"}
          hint="Your workspace"
        >
          <a className={link} href={home}>Open Home</a>
        </SettingsRow>
        <SettingsRow className="flex-nowrap" icon={<GlobeIcon />} title="Web address" hint={new URL(home).hostname}>
          <CopyButton
            iconOnly
            size="sm"
            variant="ghost"
            value={new URL(home).hostname}
            label="Copy the web address"
          />
          <a className={link} href={href("settings") + "&area=domains"}>Manage domains</a>
        </SettingsRow>
      </SettingsList>
      <SettingsList title="Display">
        <SettingsRow className="flex-nowrap" icon={<MoonIcon />} title="Theme">
          <ThemeSwitch className="w-32" />
        </SettingsRow>
        <SettingsRow
          className="flex-nowrap"
          icon={<ClockIcon />}
          title="Clock"
          hint={settings.hourCycle === "h12" ? "12-hour" : "24-hour"}
        >
          <a className={link} href={home}>Change in Home</a>
        </SettingsRow>
      </SettingsList>
    </>
  )
}

/**
 * General settings. The URL's `area` shows the workspace addresses or the notification settings instead.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SettingsScreen() {
  const { view } = useScreen()

  if (view.area === "delivery") return <NotificationsScreen />

  return (
    <PageColumn kind="form" className="grid gap-6 pb-16">
      {view.area !== "domains" && <Workspace />}
      <HostSettings />
    </PageColumn>
  )
}
