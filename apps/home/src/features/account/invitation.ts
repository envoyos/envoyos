/**
 * Guest invitations can arrive as a direct code or require proof by email.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { identity } from "./identity.ts"

/** @internal */
export type InvitationLink = { kind: "claim" | "invite"; value: string }

/** @internal */
export function readInvitation(): InvitationLink | undefined {
  const fragment = new URLSearchParams(location.hash.slice(1))
  const email = fragment.get("invite")
  if (email) return { kind: "invite", value: email }

  const direct = fragment.get("claim")
  return direct ? { kind: "claim", value: direct } : undefined
}

/** @internal */
export function bindInvitation(
  root: HTMLElement,
  link: InvitationLink,
  signal: AbortSignal,
  run: (task: Effect.Effect<void, unknown>) => void,
  showInvite: () => void
) {
  const status = root.querySelector<HTMLElement>("#status")!
  const field = root.querySelector<HTMLInputElement>("#secret")!

  if (link.kind === "claim") {
    field.value = link.value
    showInvite()
    status.textContent = "Accept with a new passkey or verify your existing guest passkey."
    return
  }

  const challenge = root.querySelector<HTMLElement>("#invitation-proof")!
  const proof = root.querySelector<HTMLInputElement>("#proof")!
  const verify = (code?: string) =>
    identity((client) =>
      client.identityCeremony["verify-invite"]({ payload: { link: link.value, ...(code ? { code } : {}) } })
    )
  challenge.hidden = false

  root.querySelector<HTMLButtonElement>("#send-proof")!.addEventListener("click", () => {
    run(Effect.gen(function*() {
      const result = yield* verify()
      proof.value = ""

      status.textContent = "delivery" in result && result.delivery === "accepted"
        ? "Check your email for a new code. Earlier codes have expired."
        : "Could not confirm delivery. Wait a minute before requesting another code."
    }))
  }, { signal })

  root.querySelector<HTMLButtonElement>("#check-proof")!.addEventListener("click", () => {
    run(Effect.gen(function*() {
      const result = yield* verify(proof.value)
      if (!("invitation" in result)) return yield* Effect.fail("Wrong code")

      proof.value = ""
      challenge.hidden = true
      field.value = result.invitation
      showInvite()
      status.textContent = "Address verified. Accept the invitation with a passkey or use your existing guest account."
    }))
  }, { signal })
}
