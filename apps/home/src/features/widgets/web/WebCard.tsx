/**
 * Pass only the instance's declared public settings across the frame boundary.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Boxes } from "@envoyos/ui/icons"
import { useTheme } from "@envoyos/ui/theme"
import { lazy, Suspense, useMemo, useState } from "react"

import { useSuspended } from "../../wallpapers/hooks/useSuspended.ts"
import type { LocalWidget, useWebWidgets } from "./useWebWidgets.ts"

const PackagePlayer = lazy(() =>
  import("../../wallpapers/web/WebWallpaper.tsx").then((module) => ({ default: module.WebWallpaper }))
)

const PackageControls = lazy(() =>
  import("../../wallpapers/web/Properties.tsx").then((module) => ({ default: module.PackageControls }))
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

function controls(item: LocalWidget | undefined, settings: Props["settings"]) {
  const values: Record<string, boolean | number | string> = {}

  for (const [key, field] of Object.entries(item?.manifest.settings ?? {})) {
    const saved = settings[key]
    values[key] = field.default

    if (typeof saved !== "string") continue

    switch (field.type) {
      case "slider": {
        const value = Number(saved)

        if (Number.isFinite(value) && value >= field.min && value <= field.max) values[key] = value
        break
      }
      case "toggle":
        if (saved === "true" || saved === "false") values[key] = saved === "true"
        break
      case "select":
        if (field.options.includes(saved)) values[key] = saved
        break
      case "color":
        if (/^#[a-f0-9]{6}$/i.test(saved)) values[key] = saved
        break
      case "text":
        values[key] = saved.slice(0, 512)
    }
  }

  return values
}

/** @internal */
export function WebSettings({ library, id, settings, save }: Props) {
  const item = library.items.find((widget) => widget.id === id)
  const fields = item?.manifest.settings

  if (!fields || !Object.keys(fields).length) return null

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span>Widget settings</span>
        <Button size="sm" variant="ghost" onClick={() => save({})}>Reset values</Button>
      </div>
      <Suspense fallback={<p>Loading controls…</p>}>
        <PackageControls
          fields={fields}
          values={controls(item, settings)}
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
  const values = useMemo(() => controls(item, settings), [item, settings])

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
        settings={values}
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
