/**
 * Runs browser passkey ceremonies and owner access controls on the authentication host.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { invitation, post } from "@envoyos/protocol/Consent"
import { Effect, Schema } from "effect"

import { mount } from "./Mount.tsx"
import { renderPairingReview } from "./PairingReview.ts"

mount()

const field = document.querySelector<HTMLInputElement>("#secret")!
const status = document.querySelector<HTMLElement>("#status")!
const codes = document.querySelector<HTMLElement>("#codes")!
const backup = document.querySelector<HTMLElement>("#backup")!
const pairing = document.querySelector<HTMLInputElement>("#pairing")!
const details = document.querySelector<HTMLElement>("#request")!
const approve = document.querySelector<HTMLButtonElement>("#approve")!
const buttons = document.querySelectorAll("button")
const state = new URLSearchParams(location.search).get("continue")

const challenge = Schema.Struct({ challenge: Schema.String, options: Schema.Unknown })
const enrollment = Schema.Struct({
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
  field.value = ""
  codes.textContent = ""
  backup.hidden = true
  pairing.value = ""
  details.textContent = ""
  approve.hidden = true
  pendingPairing = undefined
}

function showAccount(signedIn: boolean) {
  document.querySelector<HTMLElement>("#account")!.hidden = !signedIn

  for (const panel of document.querySelectorAll<HTMLDetailsElement>("details[open]")) {
    panel.open = false
  }
}

function resume() {
  clear()
  if (state) location.replace("/authorize?state=" + encodeURIComponent(state))
}

const authenticate = Effect.fnUntraced(function*(mode: string) {
  const secret = field.value.trim()
  clear()

  const start = yield* post("begin", { mode, secret }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(challenge)))
  const credential = yield* Effect.tryPromise((signal) =>
    mode === "login"
      ? navigator.credentials.get({
        signal,
        publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(
          start.options as PublicKeyCredentialRequestOptionsJSON
        )
      })
      : navigator.credentials.create({
        signal,
        publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(
          start.options as PublicKeyCredentialCreationOptionsJSON
        )
      })
  )

  if (!(credential instanceof PublicKeyCredential)) return yield* Effect.fail("Passkey required")
  return yield* post("finish", { challenge: start.challenge, credential: credential.toJSON() })
})

const access = Effect.fnUntraced(function*(mode: string) {
  const result = yield* (mode === "codes" ? post("codes", {}) : authenticate(mode)).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(enrollment))
  )

  status.textContent = mode === "guest" ?
    "Waiting for owner approval. Confirm your guest ID with the owner: " + result.id :
    mode === "codes"
    ? "Recovery codes replaced."
    : "Signed in."

  if (mode !== "guest") showAccount(true)

  if (result.codes) {
    codes.textContent = result.codes.join("\n")
    backup.hidden = false
  } else if (mode !== "guest") {
    resume()
  }
})

function run(task: Effect.Effect<void, unknown>) {
  status.textContent = "Verifying…"
  buttons.forEach((item) => {
    item.disabled = true
  })

  Effect.runFork(task.pipe(
    Effect.catch(() => Effect.sync(() => {
      status.textContent = "Unable to verify access. Check your credentials and try again."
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
  clear()

  const request = yield* post("inspect", { code }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(requested)))
  renderPairingReview(details, code, location.host, request)

  status.textContent = "Approve only if you requested this pairing."
  approve.hidden = false
  pendingPairing = code
})

approve.addEventListener("click", () => {
  const code = pendingPairing
  if (!code) return

  run(Effect.gen(function*() {
    yield* post("approve", { code })
    clear()
    status.textContent = "Device approved."
  }))
})

const claim = Effect.gen(function*() {
  const invitation = field.value.trim()
  clear()

  yield* post("claim", { invitation })
  status.textContent = "Waiting for owner approval."
})

const logout = Effect.gen(function*() {
  clear()
  yield* post("logout", {})
  showAccount(false)
  status.textContent = "Signed out."
})

window.addEventListener("pagehide", clear)
document.querySelector<HTMLButtonElement>("#continue")!.addEventListener("click", resume)
document.querySelector<HTMLButtonElement>("#cancel-review")!.addEventListener("click", () => {
  clear()
  status.textContent = ""
  pairing.focus()
})

document.querySelector<HTMLButtonElement>("#inspect")!.addEventListener("click", () => run(inspect))
document.querySelector<HTMLButtonElement>("#claim")!.addEventListener("click", () => run(claim))
document.querySelector<HTMLButtonElement>("#logout")!.addEventListener("click", () => run(logout))

for (const button of document.querySelectorAll<HTMLButtonElement>("#passkeys button[data-mode]")) {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode
    if (!mode || (mode === "codes" && !confirm("Invalidate all existing recovery codes?"))) return

    run(access(mode))
  })
}

const invitationLink = new URLSearchParams(location.hash.slice(1)).get("invite")
if (invitationLink) {
  history.replaceState(null, "", location.pathname + location.search)

  const challengeForm = document.querySelector<HTMLElement>("#invitation-proof")!
  const proof = document.querySelector<HTMLInputElement>("#proof")!
  challengeForm.hidden = false

  document.querySelector<HTMLButtonElement>("#send-proof")!.addEventListener("click", () =>
    run(Effect.gen(function*() {
      const result = yield* invitation(invitationLink).request

      status.textContent = result.delivery === "accepted"
        ? "Check your email for a new code. Earlier codes have expired."
        : "Could not confirm delivery. Wait a minute before requesting another code."
    })))

  document.querySelector<HTMLButtonElement>("#check-proof")!.addEventListener(
    "click",
    () =>
      run(Effect.gen(function*() {
        const result = yield* invitation(invitationLink).verify(proof.value)

        proof.value = ""
        challengeForm.hidden = true
        field.value = result.invitation
        document.querySelector<HTMLDetailsElement>("#passkeys details")!.open = true
        status.textContent =
          "Address verified. Accept the invitation with a passkey or use your existing guest account."
      }))
  )
}

const review = new URLSearchParams(location.search)
const target = review.get("id")
const operation = review.get("revoke")
const revision = Number(review.get("revision"))

if (
  target && Schema.is(Schema.String.check(Schema.isUUID()))(target) && operation &&
  ["revoke", "cancel", "share-revoke", "binding-revoke"].includes(operation)
) {
  const section = document.querySelector<HTMLElement>("#review")!

  section.hidden = false
  document.querySelector<HTMLElement>("#target")!.textContent = operation + " · " + target
  document.querySelector<HTMLButtonElement>("#revoke")!.addEventListener("click", () => run(Effect.gen(function*() {
    yield* post(operation, operation === "binding-revoke" ? { id: target, revision } : { id: target })

    section.hidden = true
    status.textContent = "Access revoked."
  })))
}
