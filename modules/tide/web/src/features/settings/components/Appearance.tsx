import { useAtomValue } from "@effect/atom-react/Hooks"
import { usePreference } from "@envoyos/react/Preferences"
import { useTheme } from "@envoyos/tide-ui/theme"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { type ChangeEvent, useCallback, useEffect } from "react"
import { currentUserAtom } from "../../../atoms/session.ts"
import { ProfileAvatar } from "../../../components/ProfileAvatar.tsx"
import { appName } from "../../../lib/identity.ts"

const colors = ["blue", "yellow", "pink", "purple", "orange", "green"] as const
const themes = [["light", "Light"], ["dark", "Dark"], ["system", "Use system setting"]] as const

export function Appearance() {
  const { preference, setPreference } = useTheme()
  const [accent, setAccent] = usePreference("accent", "blue")
  const chooseAccent = useCallback((event: ChangeEvent<HTMLInputElement>) => setAccent(event.currentTarget.value), [
    setAccent
  ])
  const chooseTheme = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const value = event.currentTarget.value
    if (value === "light" || value === "dark" || value === "system") setPreference(value)
  }, [setPreference])
  useEffect(() => {
    document.documentElement.dataset.accent = accent
  }, [accent])
  const user = useAtomValue(currentUserAtom)
  const name = AsyncResult.isSuccess(user) ? user.value.user.name : "You"

  return (
    <>
      <div className="flex items-center gap-3 rounded-2xl border border-border p-4">
        <ProfileAvatar name={name} size="sm" />
        <div className="min-w-0">
          <p className="truncate font-bold">{name}</p>
          <p className="text-sm text-fg-muted">
            Your theme and <span className="font-medium text-accent-700">accent color</span> apply to all your {appName}
            {" "}
            accounts across devices.
          </p>
        </div>
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-3 text-sm font-semibold text-fg-muted">Accent color</legend>
        <div className="flex flex-wrap gap-1 sm:gap-2">
          {colors.map((color) => (
            <label key={color} className="grid size-10 cursor-pointer place-items-center rounded-full hover:bg-hover">
              <input
                type="radio"
                name="accent"
                aria-label={color}
                checked={accent === color}
                value={color}
                onChange={chooseAccent}
                className="peer sr-only"
              />
              <span
                data-swatch={color}
                className="size-6 rounded-full bg-(--swatch) peer-checked:outline-2 peer-checked:outline-offset-3 peer-checked:outline-(--swatch) peer-focus-visible:ring-2 peer-focus-visible:ring-fg"
              />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="border-t border-border pt-5">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-fg-muted">Background</legend>
          {themes.map(([value, label]) => (
            <label
              key={value}
              className="-mx-3 flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-hover"
            >
              <span className="grid gap-0.5 text-[15px] font-semibold">
                {label}
              </span>
              <input
                type="radio"
                name="theme"
                checked={preference === value}
                value={value}
                onChange={chooseTheme}
                className="size-5 shrink-0 accent-ink"
              />
            </label>
          ))}
        </fieldset>
      </div>
    </>
  )
}
