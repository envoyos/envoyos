/**
 * The Members page's invite button.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { buttonVariants } from "@envoyos/ui/button"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { useScreen } from "../../../hooks/useScreen.ts"
import { installedAtom } from "../../platform/atoms/applications.ts"
import { type GuestApp, GuestInvite } from "../../platform/components/GuestInvite.tsx"
import { readsRecords } from "../../platform/model/guestInviteForm.ts"

/**
 * Invites someone to any running app that takes guests. Without such an app it links to the apps instead.
 * @internal
 */
export function InviteMember() {
  const { href } = useScreen()
  const installed = useAtomValue(installedAtom)

  const [first, ...others] = Option.getOrElse(AsyncResult.value(installed), () => []).flatMap((app): Array<GuestApp> =>
    app.status === "active" && app.healthy && app.guestAccess?.actions.some(readsRecords)
      ? [{ ...app, guestAccess: app.guestAccess }]
      : []
  )

  if (first) return <GuestInvite apps={[first, ...others]} label="Invite" primary />
  if (!AsyncResult.isSuccess(installed)) return null

  return <a className={buttonVariants({ variant: "secondary" })} href={href("applications")}>Find an app to share</a>
}
