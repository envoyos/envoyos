/**
 * Runs browser passkey ceremonies and owner access controls on the Home origin.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { invitation, post } from "@envoyos/protocol/Consent"
import { origins } from "@envoyos/react/Branding"
import { Effect, Fiber, Schema } from "effect"

import { renewOnReturn } from "../../lib/homeGrant.ts"
import { renderPairingReview } from "./components/PairingReview.ts"
import { authenticate } from "./passkeys.ts"

/** @internal */
export function bindAccount(root: HTMLElement) {
  const events = new AbortController()
  let pending: Fiber.Fiber<void, never> | undefined
  function click(control: HTMLElement, action: () => void) {
    control.addEventListener("click", action, { signal: events.signal })
  }

  const field = root.querySelector<HTMLInputElement>("#secret")!
  const status = root.querySelector<HTMLElement>("#status")!
  const codes = root.querySelector<HTMLElement>("#codes")!
  const backup = root.querySelector<HTMLElement>("#backup")!
  const proof = root.querySelector<HTMLInputElement>("#proof")!
  const pairing = root.querySelector<HTMLInputElement>("#pairing")!
  const details = root.querySelector<HTMLElement>("#request")!
  const approve = root.querySelector<HTMLButtonElement>("#approve")!
  const buttons = root.querySelectorAll("button")
  const state = new URLSearchParams(location.search).get("continue")

  const guestHome = root.querySelector<HTMLButtonElement>("#guest-home")!
  click(guestHome, () => location.replace(origins("home").api + "/system/login?destination=home"))
  let openHome = false
  const enrollment = Schema.Struct({
    kind: Schema.optionalKey(Schema.String),
    id: Schema.optionalKey(Schema.String),
    codes: Schema.optionalKey(Schema.Array(Schema.String))
  })
  const requested = Schema.Struct({
    app: Schema.String,
    actions: Schema.Array(Schema.String),
    resource: Schema.NullOr(Schema.String),
    label: Schema.String,
    kind: Schema.String,
    pairUntil: Schema.Number
  })

  let pendingPairing: string | undefined

  function clear() {
    guestHome.hidden = true
    field.value = ""
    proof.value = ""
    codes.textContent = ""
    backup.hidden = true
    pairing.value = ""
    details.textContent = ""
    approve.hidden = true
    pendingPairing = undefined
  }

  function showAccount(signedIn: boolean) {
    root.querySelector<HTMLElement>("#account")!.hidden = !signedIn

    for (const panel of root.querySelectorAll<HTMLDetailsElement>("details[open]")) {
      panel.open = false
    }
  }

  function resume() {
    clear()
    if (state) location.replace("/auth/authorize?state=" + encodeURIComponent(state))
    else if (openHome) location.replace(origins("home").api + "/system/login?destination=home")
  }

  const access = Effect.fnUntraced(function*(mode: string, source: string) {
    const secret = ["bootstrap", "recover", "guest"].includes(mode) ? field.value.trim() : ""

    const result = yield* (mode === "codes" ? post("codes", {}) : authenticate(mode, secret)).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(enrollment))
    )

    if (source === "verify-pairing" && result.kind !== "owner") return yield* Effect.fail("Owner required")
    const pair = source === "verify-pairing" ? pendingPairing ?? pairing.value : undefined
    clear()
    if (pair !== undefined) {
      pairing.value = pair
      renewOnReturn(true)
      root.querySelector<HTMLElement>("#account")!.hidden = false
      status.textContent = "Identity verified. Review the pairing request."
      pairing.focus()
      return
    }

    status.textContent = mode === "guest" ?
      "Waiting for owner approval. Confirm your guest ID with the owner: " + result.id :
      mode === "codes"
      ? "Recovery codes replaced."
      : "Signed in."

    if (mode === "guest") guestHome.hidden = false
    else if (result.kind !== "guest") showAccount(true)

    // Exchange the Home cookie for a separate API grant after direct sign-in.
    openHome = !!result.kind && (source === "login" || mode === "bootstrap" || mode === "recover")
    if (result.kind) renewOnReturn(!openHome || !!state)
    if (result.codes) {
      codes.textContent = result.codes.join("\n")
      backup.hidden = false
    } else if (mode !== "guest" && source !== "verify-review") {
      resume()
    }
  })

  function run(
    task: Effect.Effect<void, unknown>,
    failure = "Unable to verify access. Check your credentials and try again."
  ) {
    delete status.dataset.error
    status.textContent = "Verifying…"
    buttons.forEach((item) => {
      item.disabled = true
    })

    pending = Effect.runFork(task.pipe(
      Effect.catch(() => Effect.sync(() => {
        status.dataset.error = "true"
        status.textContent = failure
      })),
      Effect.ensuring(Effect.sync(() =>
        buttons.forEach((item) => {
          item.disabled = false
        })
      ))
    ))
  }

  const inspect = Effect.gen(function*() {
    const code = pairing.value.trim().toUpperCase()
    const request = yield* post("inspect", { code }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(requested)))
    clear()
    renderPairingReview(details, code, location.host, request)

    status.textContent = "Approve only if you requested this pairing."
    approve.hidden = false
    pendingPairing = code
  })

  click(approve, () => {
    const code = pendingPairing
    if (!code) return

    run(
      Effect.gen(function*() {
        yield* post("approve", { code })
        clear()
        status.textContent = "Device approved."
      }),
      "Could not approve this device. Verify your passkey and review the pairing again."
    )
  })

  const claim = Effect.gen(function*() {
    const invitation = field.value.trim()
    const account = yield* authenticate("login", "").pipe(Effect.flatMap(Schema.decodeUnknownEffect(enrollment)))
    if (account.kind !== "guest" || !account.id) return yield* Effect.fail("Guest required")
    renewOnReturn(true)
    yield* post("claim", { invitation })
    clear()
    status.textContent = "Waiting for owner approval. Confirm your guest ID with the owner: " + account.id
    guestHome.hidden = false
  })

  const logout = Effect.gen(function*() {
    clear()
    yield* post("logout", {})
    renewOnReturn(false)
    showAccount(false)
    status.textContent = "Signed out."
  })

  function leave() {
    if (pending) Effect.runFork(Fiber.interrupt(pending))
    clear()
  }

  window.addEventListener("pagehide", leave, { signal: events.signal })
  click(root.querySelector<HTMLButtonElement>("#continue")!, resume)
  click(root.querySelector<HTMLButtonElement>("#cancel-review")!, () => {
    clear()
    status.textContent = ""
    pairing.focus()
  })

  click(
    root.querySelector<HTMLButtonElement>("#inspect")!,
    () => run(inspect, "Check the pairing code and verify your passkey before trying again.")
  )
  click(
    root.querySelector<HTMLButtonElement>("#claim")!,
    () => run(claim, "Could not claim this invitation. Check the invitation and your guest sign-in.")
  )
  click(root.querySelector<HTMLButtonElement>("#logout")!, () => run(logout))

  for (const button of root.querySelectorAll<HTMLButtonElement>(":is(#review, #passkeys) button[data-mode]")) {
    click(button, () => {
      const mode = button.dataset.mode
      if (!mode || (mode === "codes" && !confirm("Invalidate all existing recovery codes?"))) return

      if (mode === "bootstrap" && root.querySelector<HTMLInputElement>("#owner-photo")!.disabled) {
        status.textContent = "Wait for your photo to finish processing."
        return
      }

      run(access(mode, button.id))
    })
  }

  click(
    root.querySelector<HTMLButtonElement>("#verify-pairing")!,
    () => run(access("login", "verify-pairing"), "Verify with an owner passkey to pair this device.")
  )

  const fragment = new URLSearchParams(location.hash.slice(1))
  const invitationLink = fragment.get("invite")
  const direct = fragment.get("claim")
  if (direct && !invitationLink) {
    history.replaceState(history.state, "", location.pathname + location.search)
    field.value = direct
    root.querySelector<HTMLDetailsElement>("#setup-options")!.open = true
    status.textContent = "Accept with a new passkey or verify your existing guest passkey."
  }
  if (invitationLink) {
    history.replaceState(history.state, "", location.pathname + location.search)

    const challengeForm = root.querySelector<HTMLElement>("#invitation-proof")!
    challengeForm.hidden = false

    click(root.querySelector<HTMLButtonElement>("#send-proof")!, () =>
      run(Effect.gen(function*() {
        const result = yield* invitation(invitationLink).request
        proof.value = ""

        status.textContent = result.delivery === "accepted"
          ? "Check your email for a new code. Earlier codes have expired."
          : "Could not confirm delivery. Wait a minute before requesting another code."
      })))

    click(root.querySelector<HTMLButtonElement>("#check-proof")!, () =>
      run(Effect.gen(function*() {
        const result = yield* invitation(invitationLink).verify(proof.value)

        proof.value = ""
        challengeForm.hidden = true
        field.value = result.invitation
        root.querySelector<HTMLDetailsElement>("#passkeys details")!.open = true
        status.textContent =
          "Address verified. Accept the invitation with a passkey or use your existing guest account."
      })))
  }

  const review = new URLSearchParams(location.search)
  const target = review.get("id")
  const operation = review.get("revoke")
  const revision = Number(review.get("revision"))

  if (
    !direct && !invitationLink && target && Schema.is(Schema.String.check(Schema.isUUID()))(target) && operation &&
    ["revoke", "cancel", "share-revoke", "binding-revoke"].includes(operation)
  ) {
    const section = root.querySelector<HTMLElement>("#review")!

    section.hidden = false
    root.querySelector<HTMLElement>("#target")!.textContent = operation + " · " + target
    click(root.querySelector<HTMLButtonElement>("#cancel-revoke")!, () => location.replace("/auth"))
    click(root.querySelector<HTMLButtonElement>("#revoke")!, () =>
      run(
        Effect.gen(function*() {
          yield* post(operation, operation === "binding-revoke" ? { id: target, revision } : { id: target })

          section.hidden = true
          status.textContent = "Access revoked."
        }),
        "Could not revoke access. Verify your passkey and check that the access is still active."
      ))
  }

  return () => {
    events.abort()
    leave()
  }
}
