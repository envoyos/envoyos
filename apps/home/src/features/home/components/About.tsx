/**
 * The About window: the workspace's name and mark, its account page and the desktop's keyboard shortcuts.
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { buttonVariants } from "@envoyos/ui/button"
import { Kbd } from "@envoyos/ui/kbd"
import { SettingsList, SettingsRow } from "@envoyos/ui/settings-list"

const shortcuts = [
  ["Search", "⌘ or Ctrl", "K"],
  ["Personalization", "⌘ or Ctrl", ","],
  ["Widget gallery", "⌘ or Ctrl", "Shift", "U"],
  ["Move selected icon", "Alt", "Arrow keys"],
  ["Rename selected icon", "F2"],
  ["Close window", "Esc"]
]

/** @internal */
export function About({ brand, description, image, account }: {
  readonly brand: string
  readonly description: string | undefined
  readonly image: string | null | undefined
  readonly account: string
}) {
  return (
    <div className="grid gap-6 p-5">
      <section className="flex items-center gap-3.5">
        <IdentityMark app="home" size={48} fallback={image} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-ink">{brand}</h2>
          <p className="text-pretty text-fg-muted">{description ?? "Your personal workspace"}</p>
        </div>
        <a href={account} className={buttonVariants({ variant: "secondary" })}>Account</a>
      </section>
      <SettingsList title="Keyboard shortcuts" level={3}>
        {shortcuts.map(([label, ...keys]) => (
          <SettingsRow key={label} title={label} className="min-h-10 py-1.5">
            {keys.map((key) => <Kbd key={key} size="sm">{key}</Kbd>)}
          </SettingsRow>
        ))}
      </SettingsList>
    </div>
  )
}
