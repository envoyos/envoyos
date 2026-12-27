/**
 * Pass only the instance's declared public settings across the frame boundary.
 * @stability unstable
 * @since 0.0.1
 */
import type { Manifest } from "@envoyos/protocol/Wallpaper"
import { Button } from "@envoyos/ui/button"
import { Boxes } from "@envoyos/ui/icons"
import { useTheme } from "@envoyos/ui/theme"
import { type ComponentProps, lazy, Suspense, useState } from "react"

import { useSuspended } from "../../wallpapers/hooks/useSuspended.ts"
import type { useWebWidgets } from "./useWebWidgets.ts"

type Saved = { readonly fields: Manifest["settings"]; readonly saved: Readonly<Record<string, string>> }

// The manifest rules load with the player and the controls, so the desktop's first paint does not carry them.
const PackagePlayer = lazy(() =>
  Promise.all([import("../../wallpapers/web/WebWallpaper.tsx"), import("@envoyos/protocol/Wallpaper")]).then((
    [player, wallpaper]
  ) => ({
    default: ({ fields, saved, ...props }: Omit<ComponentProps<typeof player.WebWallpaper>, "settings"> & Saved) => (
      <player.WebWallpaper {...props} settings={wallpaper.controls(fields, saved)} />
    )
  }))
)

const PackageControls = lazy(() =>
  Promise.all([import("../../wallpapers/web/Properties.tsx"), import("@envoyos/protocol/Wallpaper")]).then((
    [properties, wallpaper]
  ) => ({
    default: (
      { saved, ...props }: Omit<ComponentProps<typeof properties.PackageControls>, "values"> & Pick<Saved, "saved">
    ) => <properties.PackageControls {...props} values={wallpaper.controls(props.fields, saved)} />
  }))
)

interface Props {
  library: ReturnType<typeof useWebWidgets>
  id: string
  instance: string
  size: string
  active: boolean
  sample: boolean
  settings: Record<string, string>
  save: (v: Record<string, string>) => void
}

/** @internal */
export function WebSettings({ library, id, settings, save }: Props) {
  const item = library.items.find((widget) => widget.id === id)
  const fields = item?.manifest.settings

  if (!fields || !Object.keys(fields).length) return null

  return (
    <div className="grid gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">Widget settings</span>
        <Button size="sm" variant="ghost" onClick={() => save({})}>Reset values</Button>
      </div>
      <Suspense fallback={<p>Loading controls…</p>}>
        <PackageControls
          fields={fields}
          saved={settings}
          save={(key, value) => save({ ...settings, [key]: String(value) })}
        />
      </Suspense>
    </div>
  )
}

/** @internal */
export function WebCard({ library, id, instance, size, settings, sample, active }: Props) {
  const item = library.items.find((widget) => widget.id === id)
  const [failed, fail] = useState(false)
  const { resolved } = useTheme()
  const paused = useSuspended()

  if (!item) {
    return <p className="text-xs">{library.ready ? "Package unavailable on this device." : "Opening widget…"}</p>
  }

  if (sample || !active || document.hidden) {
    return (
      <div className="grid min-h-full place-content-center p-3 justify-items-center gap-2 text-center text-xs wrap-anywhere">
        <Boxes size={24} className="text-accent" />
        {item.name}
      </div>
    )
  }

  if (item.quarantined) {
    return (
      <p role="alert" className="grid min-h-full place-content-center p-3 text-center text-xs">
        This widget tried to leave its frame, so Home turned it off.
      </p>
    )
  }

  if (failed) {
    return (
      <div role="alert" className="grid min-h-full place-content-center p-3 gap-2 text-center text-xs">
        Couldn’t run {item.name}.
        <Button size="sm" variant="secondary" onClick={() => fail(false)}>Retry</Button>
      </div>
    )
  }

  return (
    <Suspense fallback={null}>
      <PackagePlayer
        key={instance}
        title={item.name}
        size={size}
        files={item.files}
        entry={item.manifest.entry}
        images={[]}
        fields={item.manifest.settings}
        saved={settings}
        paused={paused}
        fps={24}
        speed={100}
        dark={resolved === "dark"}
        onError={() => fail(true)}
        onNavigate={() => library.quarantine(item.id)}
      />
    </Suspense>
  )
}
