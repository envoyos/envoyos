import { loginUrl } from "../lib/api/origins.ts"
import { appName } from "../lib/identity.ts"
import { rememberRoute } from "../lib/returnRoute.ts"

export function Access() {
  return (
    <main className="grid min-h-dvh place-content-center gap-5 text-center">
      <h1 className="text-2xl font-bold">{appName}</h1>
      <a className="rounded-full bg-fg px-5 py-2 text-bg" href={loginUrl} onClick={rememberRoute}>
        {location.hostname === "localhost" ? `Preview ${appName}` : "Sign in with your account"}
      </a>
    </main>
  )
}
