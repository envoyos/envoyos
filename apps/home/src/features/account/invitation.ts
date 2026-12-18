/**
 * Guest invitations can arrive as a direct code or require proof by email.
 * @stability unstable
 * @since 0.0.1
 */
import { invitation } from "@envoyos/protocol/Consent"
import { Effect } from "effect"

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
  run: (task: Effect.Effect<void, unknown>) => void
) {
  const status = root.querySelector<HTMLElement>("#status")!
  const field = root.querySelector<HTMLInputElement>("#secret")!
  const panel = root.querySelector<HTMLDetailsElement>("#invite-options")!

  if (link.kind === "claim") {
    field.value = link.value
    panel.open = true
    status.textContent = "Accept with a new passkey or verify your existing guest passkey."
    return
  }

  const challenge = root.querySelector<HTMLElement>("#invitation-proof")!
  const proof = root.querySelector<HTMLInputElement>("#proof")!
  const email = invitation(link.value)
  challenge.hidden = false

  root.querySelector<HTMLButtonElement>("#send-proof")!.addEventListener("click", () => {
    run(Effect.gen(function*() {
      const result = yield* email.request
      proof.value = ""

      status.textContent = result.delivery === "accepted"
        ? "Check your email for a new code. Earlier codes have expired."
        : "Could not confirm delivery. Wait a minute before requesting another code."
    }))
  }, { signal })

  root.querySelector<HTMLButtonElement>("#check-proof")!.addEventListener("click", () => {
    run(Effect.gen(function*() {
      const result = yield* email.verify(proof.value)

      proof.value = ""
      challenge.hidden = true
      field.value = result.invitation
      panel.open = true
      status.textContent = "Address verified. Accept the invitation with a passkey or use your existing guest account."
    }))
  }, { signal })
}
