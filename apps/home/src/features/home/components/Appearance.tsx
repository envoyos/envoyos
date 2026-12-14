/**
 * Live wallpaper, icon and dock controls for Home.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
import { Effect } from "effect"
import { useState } from "react"

import { prepareImage, readAppearance, readIcon, saveAppearance, wallpapers } from "../model/appearance.ts"
import { Switch } from "./Controls.tsx"

export { readIcon }

function PhotoPicker({ target, label, apply, disabled }: {
  target: "icon" | "wallpaper"
  label: string
  apply: (file: File) => void
  disabled: boolean
}) {
  return (
    <label className="glass-action relative flex items-center gap-1.5 focus-within:ring-2 focus-within:ring-accent-solid">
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
          className="rounded-md px-2 py-1.5 text-xs text-fg-muted hover:bg-hover hover:text-fg"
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
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {Object.entries(wallpapers).map(([name, url]) => (
            <button
              key={name}
              type="button"
              aria-pressed={url === wallpaper}
              disabled={busy}
              className="group grid min-w-0 gap-1.5 rounded-xl text-xs text-fg-muted hover:text-fg aria-pressed:text-fg"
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
                    <svg
                      aria-hidden="true"
                      width="13"
                      height="13"
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m3 8 3 3 7-7" />
                    </svg>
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
        <Glass
          className="glass-options"
          radius={19}
          bevel={5}
          tint="var(--control-well)"
          fallback="var(--color-popover)"
        >
          {([
            ["color", "Color", "bg-linear-to-br from-cyan-300 via-blue-500 to-indigo-600"],
            ["light", "Light", "bg-linear-to-br from-white to-zinc-200"],
            ["dark", "Dark", "bg-linear-to-br from-zinc-600 to-zinc-950"]
          ] as const).map(([id, label, tint]) => (
            <button
              key={id}
              type="button"
              aria-pressed={style === id}
              className="gap-1.5 py-1 text-xs font-medium"
              onClick={() => change("style", id)}
            >
              <span className={"size-4 rounded-[5px] shadow-sm ring-1 ring-black/10 " + tint} />
              {label}
            </button>
          ))}
        </Glass>
      </section>
      <section aria-label="Dock" className="grid gap-1.5">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Dock size</h3>
          <span className="text-xs text-fg-muted tabular-nums">{size} px</span>
        </div>
        <input
          type="range"
          aria-label="Dock size"
          aria-valuetext={size + " pixels"}
          className="glass-range"
          value={size}
          min={44}
          max={72}
          style={{ backgroundSize: ((size - 44) / 28 * 100) + "% 5px, 100% 5px" }}
          onChange={(event) => change("size", event.currentTarget.valueAsNumber)}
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
