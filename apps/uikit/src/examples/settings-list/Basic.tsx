/**
 * SettingsList example: a switch, a choice, a number and a button, one per row.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { ArchiveIcon, BellIcon, ClockIcon, KeyRoundIcon } from "@envoyos/ui/icons"
import { InfoTip } from "@envoyos/ui/info-tip"
import { NumberInput } from "@envoyos/ui/number-input"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"
import { Switch } from "@envoyos/ui/switch"

/**
 * One card of settings with a control of every common kind.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Basic() {
  return (
    <SettingsList
      className="w-full max-w-[560px]"
      title="Backups"
      actions={<Button variant="secondary">Back up now</Button>}
    >
      <SettingsRow icon={<ArchiveIcon />} title="Daily backup" hint="Files and database">
        <Switch defaultChecked aria-label="Daily backup" />
      </SettingsRow>
      <SettingsRow icon={<ClockIcon />} title="Time">
        <Select defaultValue="02:00">
          <SelectTrigger className="w-32" aria-label="Backup time" />
          <SelectContent>
            {["02:00", "03:00", "04:00"].map((time) => <SelectItem key={time} value={time}>{time}</SelectItem>)}
          </SelectContent>
        </Select>
      </SettingsRow>
      <SettingsRow
        icon={<BellIcon />}
        title={
          <>
            Keep
            <InfoTip label="About how many backups to keep">
              The oldest backup is deleted once a newer one is verified, so there is always one you can restore.
            </InfoTip>
          </>
        }
        hint="Older copies are deleted"
      >
        <NumberInput className="w-32" aria-label="Backups to keep" defaultValue={14} min={1} max={90} />
      </SettingsRow>
      <SettingsRow icon={<KeyRoundIcon />} title="Recovery kit" hint="Saved 3 days ago">
        <Button variant="secondary">Download</Button>
      </SettingsRow>
    </SettingsList>
  )
}
