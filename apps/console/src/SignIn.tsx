/**
 * Sign-in options for signed-out visitors and the access denied preview.
 * @stability unstable
 * @since 0.0.1
 */
import { currentPath, rememberReturn } from "@envoyos/client/ReturnPath"
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { installation, origins } from "@envoyos/react/Branding"

/**
 * The sign-in page. The owner comes back to the page this replaced, or to a pending MCP consent request.
 * @internal
 */
export function SignIn({ preview }: { preview: boolean }) {
  const origin = origins("app").api
  const consoleName = installation?.apps.console?.name ?? "Console"
  const consent = location.pathname === "/mcp" && new URLSearchParams(location.search).get("authorize")
  const login = origin + "/system/login?destination=console" +
    (consent && /^[\w-]{43}$/.test(consent) ? "&authorize=" + consent : "")

  return (
    <main className="grid min-h-dvh justify-items-center content-center gap-4 text-[13px] [&_h1]:text-[22px] [&_h1]:font-semibold [&_a]:rounded-full [&_a]:bg-fg [&_a]:text-bg [&_a]:px-6 [&_a]:py-2">
      <IdentityMark app="console" size={50} />
      <h1>{installation?.apps.console?.title ?? consoleName}</h1>
      {preview
        ? <p role="alert" className="text-fg-muted">Only the workspace owner can open Console.</p>
        : location.hostname === "localhost"
        ? <a href="?preview">Preview Console</a>
        : (
          <a href={login} onClick={() => rememberReturn("login", consent ? undefined : currentPath())}>
            Sign in to {consoleName}
          </a>
        )}
    </main>
  )
}
