/**
 * The full-page message a route shows when the owner cannot use it: signed out, or not the owner.
 * @stability unstable
 * @since 0.0.1
 */
import { currentPath, rememberReturn } from "@envoyos/client/ReturnPath"
import { buttonVariants } from "@envoyos/ui/button"

/**
 * A plain heading keeps the page's `h1` for heading navigation. The text is announced as a status, never as an alert,
 * because it is the page itself rather than an interruption. Signing in from here comes back to the same page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RouteMessage({ title, text, signIn = false }: {
  readonly title: string
  readonly text: string
  readonly signIn?: boolean
}) {
  return (
    <main className="grid min-h-dvh content-center justify-items-center gap-1.5 p-6 text-center text-[13px]">
      <h1 className="text-lg font-semibold tracking-tight text-ink">{title}</h1>
      <p role="status" className="max-w-xs text-pretty text-fg-muted">{text}</p>
      {signIn && (
        <a
          className={buttonVariants({ className: "mt-3" })}
          href="/auth"
          onClick={() => rememberReturn("login", currentPath())}
        >
          Sign in
        </a>
      )}
    </main>
  )
}
