/**
 * Which account screen a visit to `/auth` opens.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Data } from "effect"

/**
 * The option panels under "More options" on the sign-in screen.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccessPage = "recover" | "invite" | "passkeys" | "pairing"

const pages: ReadonlyArray<AccessPage> = ["recover", "invite", "passkeys", "pairing"]

/**
 * The public owner profile from `/public/owner.json`: `undefined` while it loads and `null` when it cannot load.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface OwnerProfile {
  readonly name: string | null
  readonly image: string | null
  readonly setup: "browser" | "protected" | "recovery" | "expired" | "complete"
  readonly remaining?: number | undefined
}

/**
 * One account screen.
 *
 * - `Opening`: the owner profile is loading.
 * - `Unreachable`: a setup link could not reach the workspace.
 * - `SetupClosed`: the setup window expired.
 * - `Setup`: first owner setup, either in this browser or with an enrollment secret.
 * - `Restore`: the recovery server waits for the restored owner.
 * - `SignIn`: sign-in, with one option panel open.
 * - `Claim`: a guest invitation link, ready to accept.
 * - `Invitation`: a mailed invitation that needs its emailed code first.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AccountMode = Data.TaggedEnum<{
  Opening: {}
  Unreachable: {}
  SetupClosed: {}
  Setup: { readonly protection: "browser" | "protected"; readonly remaining: number | undefined }
  Restore: { readonly remaining: number | undefined }
  SignIn: { readonly page: AccessPage | undefined }
  Claim: { readonly invitation: string }
  Invitation: { readonly link: string }
}>

/**
 * Constructors and matchers for `AccountMode`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const AccountMode = Data.taggedEnum<AccountMode>()

const setupProof = /^#setup=[a-zA-Z0-9_-]{43}$/

/**
 * Whether the URL is a setup link: `?setup`, optionally with `destination` and a `#setup=` proof, and nothing else.
 *
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export function isSetupLink(url: { readonly search: string; readonly hash: string }) {
  const parameters = new URLSearchParams(url.search)

  return (!url.hash || setupProof.test(url.hash)) && parameters.has("setup") &&
    [...parameters.keys()].every((key) => key === "setup" || key === "destination")
}

/**
 * Pick the account screen for a URL and the owner profile. Setup state comes first: an unfinished workspace opens
 * setup, restore or the closed-window notice whatever the URL says. A finished or unknown workspace opens sign-in:
 * `#invite=` opens the mailed invitation, `#claim=` the invitation ready to accept, and `?recover`, `?invite`,
 * `?passkeys` or `?pairing` that option panel.
 *
 * ```ts
 * import { modeOf } from "./features/account/model/accountMode.ts"
 *
 * modeOf({ search: "?pairing", hash: "" }, { name: null, image: null, setup: "complete" })
 * // { _tag: "SignIn", page: "pairing" }
 * ```
 *
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export function modeOf(
  url: { readonly search: string; readonly hash: string },
  profile: OwnerProfile | null | undefined
): AccountMode {
  if (profile === undefined) return AccountMode.Opening()
  if (profile === null && isSetupLink(url)) return AccountMode.Unreachable()

  if (profile?.setup === "expired") return AccountMode.SetupClosed()
  if (profile?.setup === "recovery") return AccountMode.Restore({ remaining: profile.remaining })
  if (profile?.setup === "browser" || profile?.setup === "protected") {
    return AccountMode.Setup({ protection: profile.setup, remaining: profile.remaining })
  }

  const fragment = new URLSearchParams(url.hash.slice(1))
  const link = fragment.get("invite")
  if (link) return AccountMode.Invitation({ link })

  const invitation = fragment.get("claim")
  if (invitation) return AccountMode.Claim({ invitation })

  const parameters = new URLSearchParams(url.search)

  return AccountMode.SignIn({ page: pages.find((page) => parameters.has(page)) })
}
