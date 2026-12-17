/**
 * Runs browser sign-in and owner access controls on the Home origin.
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
import { submitPassword } from "./password.ts"

/** @internal */
export function bindAccount(root: HTMLElement, remaining?: number, setupProof?: string) {
  const events = new AbortController()
  let pending: Fiber.Fiber<void, never> | undefined
  function click(control: HTMLElement, action: () => void) {
    control.addEventListener("click", action, { signal: events.signal })
  }

  const field = root.querySelector<HTMLInputElement>("#secret")!
  if (setupProof) {
    field.closest("label")!.hidden = true
  }
  const passkeys = location.hostname !== "workspace.localhost" &&
    typeof window.PublicKeyCredential?.parseCreationOptionsFromJSON === "function" &&
    typeof window.PublicKeyCredential?.parseRequestOptionsFromJSON === "function" &&
    typeof navigator.credentials?.create === "function" && typeof navigator.credentials.get === "function"
  if (!passkeys) {
    for (const button of root.querySelectorAll<HTMLElement>(
      "[data-mode=\"login\"], [data-mode=\"recover\"], [data-mode=\"add\"], #verify-pairing"
    )) button.hidden = true
  }
  const status = root.querySelector<HTMLElement>("#status")!
  const codes = root.querySelector<HTMLElement>("#codes")!
  const backup = root.querySelector<HTMLElement>("#backup")!
  const proof = root.querySelector<HTMLInputElement>("#proof")!
  const pairing = root.querySelector<HTMLInputElement>("#pairing")!
  const details = root.querySelector<HTMLElement>("#request")!
  const approve = root.querySelector<HTMLButtonElement>("#approve")!
  const parameters = new URLSearchParams(location.search)
  const state = parameters.get("continue")
  const destination = parameters.has("setup") && parameters.get("destination") === "console" ? "console" : "home"
  const submit = root.querySelector<HTMLButtonElement>("button[data-mode=bootstrap]")
  let expired = false

  function showExpiry() {
    if (!expired || !submit || !backup.hidden) return
    submit.disabled = true
    status.dataset.error = "true"
    status.textContent = "Setup window closed. Reload this page for instructions to reopen it."
  }

  if (remaining !== undefined) {
    const timer = window.setTimeout(() => {
      expired = true
      if (!submit?.disabled) showExpiry()
    }, remaining)
    events.signal.addEventListener("abort", () => window.clearTimeout(timer))
  }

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
    for (const input of root.querySelectorAll<HTMLInputElement>("input[name=\"password\"]")) input.value = ""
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
    else if (openHome) location.replace(origins("home").api + "/system/login?destination=" + destination)
  }

  const access = Effect.fnUntraced(function*(mode: string, source: string, form?: HTMLFormElement) {
    const secret = mode === "bootstrap" && setupProof ?
      setupProof :
      ["bootstrap", "restore", "recover", "guest"].includes(mode)
      ? field.value.trim()
      : ""

    const request = form ?
      submitPassword(form, mode, secret) :
      mode === "codes"
      ? post("codes", {})
      : authenticate(mode, secret)
    const result = yield* request.pipe(Effect.flatMap(Schema.decodeUnknownEffect(enrollment)))

    if (source.startsWith("verify-") && result.kind !== "owner") return yield* Effect.fail("Owner required")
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
      : mode === "change"
      ? "Sign-in updated. Other owner sessions ended."
      : "Signed in."

    if (mode === "guest") guestHome.hidden = false
    else if (result.kind !== "guest") showAccount(true)

    if (source === "verify-owner") {
      renewOnReturn(true)
      root.querySelector<HTMLDetailsElement>("#passkeys-options")!.open = true
      status.textContent = "Identity verified. You can now change your sign-in details."
      return
    }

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
    if (pending) return
    delete status.dataset.error
    status.textContent = "Verifying…"
    root.querySelectorAll("button").forEach((item) => {
      item.disabled = true
    })

    pending = Effect.runFork(task.pipe(
      Effect.catch((error) => Effect.sync(() => {
        status.dataset.error = "true"
        status.textContent = error === "Passkey required"
          ? "Passkey verification didn’t finish. If no prompt appeared, open this page in Chrome or Safari."
          : failure
      })),
      Effect.ensuring(Effect.sync(() => {
        pending = undefined
        root.querySelectorAll("button").forEach((item) => {
          item.disabled = false
        })
        showExpiry()
      }))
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
      "Could not approve this device. Verify your identity and review the pairing again."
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
  const proceed = root.querySelector<HTMLElement>("#continue")!
  if (proceed instanceof HTMLButtonElement) click(proceed, resume)
  click(root.querySelector<HTMLButtonElement>("#cancel-review")!, () => {
    clear()
    status.textContent = ""
    pairing.focus()
  })

  click(
    root.querySelector<HTMLButtonElement>("#inspect")!,
    () => run(inspect, "Check the pairing code and verify your identity before trying again.")
  )
  click(
    root.querySelector<HTMLButtonElement>("#claim")!,
    () => run(claim, "Could not claim this invitation. Check the invitation and your guest sign-in.")
  )
  click(root.querySelector<HTMLButtonElement>("#logout")!, () => run(logout))

  function enroll() {
    if (!submit || submit.disabled || expired) return
    const workspace = root.querySelector<HTMLInputElement>("#workspace-name")
    if (workspace && !workspace.value.trim()) {
      status.textContent = "Enter a workspace name."
      workspace.focus()
      return
    }
    if (!setupProof && field.type !== "hidden" && !field.value.trim()) {
      status.textContent = "Enter your enrollment secret."
      field.focus()
      return
    }
    if (root.querySelector<HTMLInputElement>("#owner-photo")?.disabled) {
      status.textContent = "Wait for your logo to finish processing."
      return
    }
    if (submit.form) {
      run(
        access(workspace ? "bootstrap" : "restore", "", submit.form),
        "Couldn’t set up the workspace. Check your details and setup link, then try again."
      )
    }
  }

  root.addEventListener("submit", (event) => {
    if (!(event.target instanceof HTMLFormElement)) return
    event.preventDefault()
    const form = event.target
    const source = form.dataset.password
    const password = form.querySelector<HTMLInputElement>("input[name=\"password\"]")
    if (password && [...password.value].length < 15) {
      status.textContent = "Use at least 15 characters for your password."
      password.focus()
      return
    }
    if (!source) return enroll()
    if (source === "recover" && !field.value.trim()) {
      status.textContent = "Enter a recovery code."
      field.focus()
      return
    }
    const mode = source === "recover" || source === "change" ? source : "login"
    run(
      access(mode, source, form),
      mode === "change"
        ? "Verify your identity again before saving new sign-in details."
        : mode === "recover"
        ? "Check your recovery code and try again."
        : "Check your username and password and try again."
    )
  }, { signal: events.signal })

  root.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>(":is(#review, #passkeys) button[data-mode]")
    if (!button || button.form || button.disabled) return
    const mode = button.dataset.mode
    if (!passkeys && mode === "guest") {
      status.textContent = "Open this invitation in a browser that supports passkeys."
      return
    }
    if (!mode || (mode === "codes" && !confirm("Invalidate all existing recovery codes?"))) return
    run(access(mode, button.id))
  }, { signal: events.signal })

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
        "Could not revoke access. Verify your identity and check that the access is still active."
      ))
  }

  return () => {
    events.abort()
    leave()
  }
}
