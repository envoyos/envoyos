/**
 * Live wallpaper, icon and dock controls for Home.
 * @stability unstable
 * @since 0.0.1
 */
import { Button, SegmentedControl, Slider, Switch } from "@envoyos/glass-ui"
import { Effect } from "effect"
import { useRef, useState } from "react"

import { prepareImage, readAppearance, readIcon, saveAppearance, wallpapers } from "../model/appearance.ts"

export { readIcon }

function PhotoPicker({ target, label, apply, disabled }: {
  target: "icon" | "wallpaper"
  label: string
  apply: (file: File) => void
  disabled: boolean
}) {
  const picker = useRef<HTMLInputElement>(null)

  return (
    <>
      <Button size="small" disabled={disabled} onClick={() => picker.current?.click()}>
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 18 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <rect x="1.25" y="2.75" width="15.5" height="12.5" rx="3" />
          <circle cx="6" cy="7" r="1.2" />
          <path d="m2 13 4-3 3 2 4-5 3.5 4" />
        </svg>
        {disabled ? "Preparing…" : label}
      </Button>
      <input
        ref={picker}
        hidden
        type="file"
        aria-label={target === "icon" ? "Choose app icon" : "Choose wallpaper photo"}
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ""

          if (file) apply(file)
        }}
      />
    </>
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
        <Button
          type="button"
          size="small"
          variant="clear"
          disabled={busy}
          onClick={() => apply("")}
        >
          Remove icon
        </Button>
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
        <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2">
          {Object.entries(wallpapers).map(([name, url]) => (
            <label key={name} className="grid min-w-0 cursor-pointer gap-2">
              <img alt="" src={url} className="aspect-[1.6] w-full rounded-xl object-cover" />
              <Button
                size="small"
                block
                aria-label={name}
                aria-pressed={url === wallpaper}
                variant={url === wallpaper ? "prominent" : "glass"}
                disabled={busy}
                onClick={() => {
                  setError("")
                  change("wallpaper", url)
                }}
              >
                {name}
              </Button>
            </label>
          ))}
        </div>
        {uploaded && (
          <p className="text-xs text-fg-muted">Your photo stays in this browser until you choose another wallpaper.</p>
        )}
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </section>
      <section aria-label="App icons" className="grid gap-2.5">
        <h3 className="font-semibold">App icons</h3>
        <SegmentedControl
          aria-label="App icons"
          options={[
            { value: "color", label: "Color" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" }
          ]}
          value={style}
          onValueChange={(next) => {
            if (next === "color" || next === "light" || next === "dark") change("style", next)
          }}
        />
      </section>
      <section aria-label="Dock" className="grid gap-1.5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Dock size</h3>
          <span className="text-xs text-fg-muted tabular-nums">{size} px</span>
        </div>
        <Slider aria-label="Dock size" value={size} min={44} max={72} onValueChange={(next) => change("size", next)} />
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
