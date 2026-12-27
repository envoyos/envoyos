/**
 * What was changed in the host settings, newest first.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostProviders } from "@envoyos/protocol/HostProviders"
import { Button } from "@envoyos/ui/button"
import { Disclosure } from "@envoyos/ui/collapsible"
import { useFormat } from "@envoyos/ui/format-provider"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"

/**
 * Lists the applied changes, with an undo on the newest.
 * @internal
 */
export function ChangeHistory({ history, disabled, undo }: {
  history: NonNullable<typeof HostProviders.Type["history"]>
  disabled: boolean
  undo: () => void
}) {
  const format = useFormat()

  if (!history.length) return null

  return (
    <Disclosure label="Change history" trailing={history.length}>
      <SettingsList>
        {history.map((row, index) => (
          <SettingsRow
            key={row.revision}
            title={<span className="font-normal wrap-anywhere">{row.changes.join(", ")}</span>}
            hint={format.when(row.at, Date.now())}
          >
            {index === 0 && <Button size="sm" variant="secondary" disabled={disabled} onClick={undo}>Undo</Button>}
          </SettingsRow>
        ))}
      </SettingsList>
    </Disclosure>
  )
}
