/**
 * The settings of one tile as rows of a `SettingsList`, for the Configure dialog and the gallery. It loads with them, never with the desktop.
 * @stability unstable
 * @since 0.0.1
 */
import { SettingsRow } from "@envoyos/ui/settings-list"

import { Choice } from "../../../components/Choice.tsx"
import type { DesktopBoard } from "../hooks/useBoard.ts"
import type { Tile } from "../model/board.ts"
import { NativeSettings } from "../native/NativeSettings.tsx"
import { WebSettings } from "../web/WebCard.tsx"

/** @internal */
export function TileSettings({ board, tile, configure }: {
  board: DesktopBoard
  tile: Tile
  configure: (settings: Record<string, string>) => void
}) {
  const { id, template, size, settings } = tile
  const item = board.original(template)
  const native = board.native(template)
  const props = {
    instance: id,
    size,
    settings,
    sample: true,
    active: false,
    preview: board.preview,
    items: board.items,
    onConfigure: () => board.select(id),
    save: configure
  }

  if (native) return <NativeSettings kind={native.id} {...props} />
  if (board.device(template)) return <WebSettings {...props} id={template} library={board.library} />
  if (item?.source !== "app" || item.widget.kind !== "live") return null

  return (
    <>
      {item.widget.settings?.map((s) => (
        <SettingsRow key={s.id} title={s.label}>
          <Choice
            label={s.label}
            options={s.options.map((value) => ({ label: value, value }))}
            value={settings[s.id] ?? s.options[0]}
            onValueChange={(value) => configure({ ...settings, [s.id]: value })}
          />
        </SettingsRow>
      ))}
    </>
  )
}
