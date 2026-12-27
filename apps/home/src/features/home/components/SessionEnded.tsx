/**
 * The notice over the local desktop when this tab's session ended.
 * @stability unstable
 * @since 0.0.1
 */
import { currentPath, rememberReturn } from "@envoyos/client/ReturnPath"
import { origins } from "@envoyos/react/Branding"
import { Button } from "@envoyos/ui/button"

import { forgetSignedIn } from "../../../lib/sessionMarker.ts"

/**
 * Says the session ended and offers sign-in, which comes back to this page. `onDismiss` keeps the local desktop instead.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SessionEnded({ onDismiss }: { readonly onDismiss: () => void }) {
  return (
    <div
      role="status"
      data-shell=""
      className="fixed inset-x-0 top-12 z-50 mx-auto flex w-fit max-w-[calc(100%-2rem)] flex-wrap items-center gap-3 rounded-2xl bg-panel px-4 py-3 text-sm shadow-menu"
    >
      <span>Your session ended. Sign in to open your desktop.</span>
      <span className="flex gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            forgetSignedIn()
            onDismiss()
          }}
        >
          Not now
        </Button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            forgetSignedIn()
            rememberReturn("login", currentPath())
            location.assign(origins("home").api + "/system/login?destination=home")
          }}
        >
          Sign in
        </Button>
      </span>
    </div>
  )
}
