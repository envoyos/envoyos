/**
 * Live wallpaper, icon and dock controls for Home.
 * @stability unstable
 * @since 0.0.1
 */
import { CheckIcon, ImageIcon } from "@envoyos/ui/icons"
import { Slider } from "@envoyos/ui/slider"
import { Switch } from "@envoyos/ui/switch"
import { Effect } from "effect"
import { useState } from "react"

import { prepareImage, readAppearance, readIcon, saveAppearance, wallpapers } from "../model/appearance.ts"

export { readIcon }

function PhotoPicker({ target, label, apply, disabled }: {
  target: "icon" | "wallpaper"
  label: string
  apply: (file: File) => void
  disabled: boolean
}) {
  return (
    <label className="relative flex items-center gap-1.5 rounded-lg border border-hairline bg-field px-2.5 py-1.5 text-xs font-medium shadow-sm focus-within:ring-2 focus-within:ring-focus hover:bg-hover">
      <ImageIcon size={14} />
      {disabled ? "Preparing…" : label}
      <input
        type="file"
        aria-label={target === "icon" ? "Choose app icon" : "Choose wallpaper photo"}
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        className="absolute inset-0 m-0! size-full cursor-pointer opacity-0"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ""

          if (file) apply(file)
        }}
      />
    </label>
  )
}

function usePicture(target: "icon" | "wallpaper", apply: (photo: string) => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  function choose(file: File) {
    setBusy(true)
    setError("")

    Effect.runFork(
      prepareImage(file, target).pipe(
        Effect.match({
          onSuccess: apply,
          onFailure: (failure) =>
            setError(typeof failure === "string" ? failure : "Couldn’t read this image. Try another photo.")
        }),
        Effect.ensuring(Effect.sync(() => setBusy(false)))
      )
    )
  }

  return { busy, error, setError, choose }
}

/**
 * Save a custom button image for an app on this device. An empty URL restores the original icon.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function IconPicker({ id, preview, onChange }: {
  id: string
  preview: boolean
  onChange: (url: string) => void
}) {
  const [blocked, setBlocked] = useState(false)
  const [custom, setCustom] = useState(() => !!readIcon(id, preview))
  const { busy, error, setError, choose } = usePicture("icon", apply)

  function apply(url: string) {
    setBlocked(!saveAppearance(preview, `icon.${id}`, url))
    setCustom(!!url)
    setError("")
    onChange(url)
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <PhotoPicker target="icon" label={custom ? "Change icon" : "Choose icon"} apply={choose} disabled={busy} />
      {custom && (
        <button
          type="button"
          className="focus-ring rounded-md px-2 py-1.5 text-xs text-fg-muted hover:bg-hover hover:text-fg"
          disabled={busy}
          onClick={() => apply("")}
        >
          Remove icon
        </button>
      )}
      {error && <p role="alert" className="w-full text-xs text-danger">{error}</p>}
      {blocked && <p role="status" className="w-full text-xs text-fg-muted">Couldn’t save the icon to this browser.</p>}
    </div>
  )
}

/**
 * Preview settings last for the tab. An installed desktop remembers its settings on this device.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useAppearance(preview: boolean) {
  const [{ appearance, blocked }, update] = useState(() => readAppearance(preview))
  const { busy, error, setError, choose } = usePicture("wallpaper", (photo) => change("wallpaper", photo))
  const { wallpaper, style, size, magnify } = appearance
  const uploaded = wallpaper.startsWith("data:")

  function change<Key extends keyof typeof appearance>(key: Key, value: typeof appearance[Key]) {
    const saved = saveAppearance(preview, key, value)

    update((previous) => ({
      appearance: { ...previous.appearance, [key]: value },
      blocked: previous.blocked || !saved
    }))
  }

  const settings = (
    <div className="grid min-w-0 gap-5 text-[13px] text-fg">
      <section aria-label="Wallpaper" className="grid gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Wallpaper</h3>
          <PhotoPicker
            target="wallpaper"
            label={uploaded ? "Change photo" : "Choose photo"}
            apply={choose}
            disabled={busy}
          />
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {Object.entries(wallpapers).map(([name, url]) => (
            <button
              key={name}
              type="button"
              aria-pressed={url === wallpaper}
              disabled={busy}
              className="group focus-ring grid min-w-0 gap-1.5 rounded-xl text-xs text-fg-muted hover:text-fg aria-pressed:text-fg"
              onClick={() => {
                setError("")
                change("wallpaper", url)
              }}
            >
              <span className="relative aspect-[1.6] w-full min-w-0 overflow-hidden rounded-xl shadow-sm group-aria-pressed:ring-2 group-aria-pressed:ring-accent-solid group-aria-pressed:ring-offset-2 group-aria-pressed:ring-offset-popover">
                <img
                  alt=""
                  src={url}
                  className="size-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105"
                />
                {url === wallpaper && (
                  <span className="absolute right-1.5 bottom-1.5 grid size-5 place-items-center rounded-full bg-accent-solid text-white shadow-sm">
                    <CheckIcon size={13} />
                  </span>
                )}
              </span>
              {name}
            </button>
          ))}
        </div>
        {uploaded && (
          <p className="text-xs text-fg-muted">Your photo stays in this browser until you choose another wallpaper.</p>
        )}
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </section>
      <section aria-label="App icons" className="grid gap-2.5">
        <h3 className="font-semibold">App icons</h3>
        <div className="grid grid-cols-3 rounded-xl bg-field-2 p-1">
          {([
            ["color", "Color", "bg-linear-to-br from-cyan-300 via-blue-500 to-indigo-600"],
            ["light", "Light", "bg-linear-to-br from-white to-zinc-200"],
            ["dark", "Dark", "bg-linear-to-br from-zinc-600 to-zinc-950"]
          ] as const).map(([id, label, tint]) => (
            <button
              key={id}
              type="button"
              aria-pressed={style === id}
              className="focus-ring flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium text-fg-muted hover:text-fg aria-pressed:bg-popover aria-pressed:text-fg aria-pressed:shadow-sm"
              onClick={() => change("style", id)}
            >
              <span className={"size-4 rounded-[5px] shadow-sm ring-1 ring-black/10 " + tint} />
              {label}
            </button>
          ))}
        </div>
      </section>
      <section aria-label="Dock" className="grid gap-1.5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Dock size</h3>
          <span className="text-xs text-fg-muted tabular-nums">{size} px</span>
        </div>
        <Slider
          value={size}
          min={44}
          max={72}
          step={1}
          thumbLabels={["Dock size"]}
          onValueChange={(next) => {
            if (typeof next === "number") change("size", next)
          }}
        />
        <label className="flex min-h-9 items-center justify-between gap-2">
          Magnification
          <Switch aria-label="Magnification" checked={magnify} onCheckedChange={(next) => change("magnify", next)} />
        </label>
      </section>
      {blocked && (
        <p role="status" className="text-xs text-fg-muted">
          Browser storage is full or unavailable. Some changes may be lost when you reload.
        </p>
      )}
    </div>
  )

  return { wallpaper, style, size, magnify, settings }
}
