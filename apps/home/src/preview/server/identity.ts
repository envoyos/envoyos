/**
 * The identity groups served from the world. Password and passkey ceremonies check what the world holds: the owner's
 * username and password, the recovery codes, the enrollment secret, the invitations, and each passkey's public key,
 * which verifies the software authenticator's signature. A finished sign-in moves the panel's session.
 * @stability unstable
 * @since 0.0.1
 */
import * as Passkeys from "@envoyos/preview/Passkeys"
import * as Store from "@envoyos/preview/Store"
import { unsimulated } from "@envoyos/preview/Transport"
import type { PasswordRequest } from "@envoyos/protocol/Identity"
import { Forbidden, FreshSignInRequired, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { Clock, Effect, Option, Result, Schema } from "effect"
import { Base64Url } from "effect/encoding"
import { HttpApiBuilder } from "effect/http-api"

import {
  addPasskey,
  approvePairing,
  changeSignIn,
  claim,
  join,
  recoverWithPasskey,
  recoverWithPassword,
  replaceCodes,
  restore,
  setUp,
  signInGuest
} from "../actions/account.ts"
import { HomeApi } from "../api.ts"
import { nextGuest } from "../world/account.ts"
import type { World } from "../world/World.ts"
import { currentSession, signIn } from "./security.ts"

const world = Store.read<World>()

// The challenge carries the ceremony it started, so `finish` needs no server-side state.
const Started = Schema.Struct({
  mode: Schema.Literals(["guest", "recover", "add", "login"]),
  secret: Schema.optionalKey(Schema.String),
  expect: Schema.optionalKey(Schema.Literals(["owner", "guest"])),
  at: Schema.Number
})

const decodeStarted = Schema.decodeUnknownOption(Schema.fromJsonString(Started))

const Registration = Schema.Struct({
  id: Schema.String,
  response: Schema.Struct({ clientDataJSON: Schema.String, publicKey: Schema.String })
})

const Assertion = Schema.Struct({
  id: Schema.String,
  rawId: Schema.String,
  type: Schema.Literal("public-key"),
  authenticatorAttachment: Schema.Literal("platform"),
  clientExtensionResults: Schema.Struct({}),
  response: Schema.Struct({
    clientDataJSON: Schema.String,
    authenticatorData: Schema.String,
    signature: Schema.String,
    userHandle: Schema.String
  })
})

const ClientData = Schema.fromJsonString(Schema.Struct({ type: Schema.String, challenge: Schema.String }))

const text = (encoded: string) => Result.getOrElse(Base64Url.decodeString(encoded), () => "")

// A registration is accepted when its client data answers this ceremony's challenge.
const registered = Effect.fnUntraced(function*(credential: unknown, challenge: string) {
  const decoded = yield* Schema.decodeUnknownEffect(Registration)(credential)
  const client = yield* Schema.decodeUnknownEffect(ClientData)(text(decoded.response.clientDataJSON))
  if (client.type !== "webauthn.create" || client.challenge !== challenge) return yield* new Unauthorized()

  return decoded
}, Effect.catchTag("SchemaError", () => Effect.fail(new Unauthorized())))

const encode = (value: string) => Base64Url.encode(new TextEncoder().encode(value))

const creation = (challenge: string, account: string, name: string) => ({
  challenge,
  rp: { name: "EnvoyOS preview" },
  user: { id: encode(account), name, displayName: name },
  pubKeyCredParams: [{ type: "public-key", alg: -7 }],
  authenticatorSelection: { residentKey: "required", userVerification: "required" },
  attestation: "none"
})

const password = Effect.fnUntraced(function*(request: typeof PasswordRequest.Type) {
  const { account } = yield* world
  const session = yield* currentSession

  switch (request.mode) {
    case "setup": {
      if (account.setup === "protected" && request.secret !== account.secret) return yield* new Unauthorized()

      const next = yield* Store.act(
        setUp,
        request.username,
        request.password,
        request.workspaceName ?? "Workspace",
        request.displayName ?? null
      )
      yield* signIn("owner")

      return { id: next.account.owner!.id, kind: "owner" as const, codes: next.account.codes }
    }
    case "restore": {
      if (account.setup !== "recovery") return yield* new Forbidden()
      if (request.secret !== account.secret) return yield* new Unauthorized()

      const next = yield* Store.act(restore, request.username, request.password)

      return { id: next.account.owner!.id, kind: "owner" as const, codes: next.account.codes }
    }
    case "login": {
      const owner = account.owner
      const matches = owner?.username === request.username && owner.password === request.password
      if (!owner || !matches || request.expect === "guest") return yield* new Unauthorized()

      yield* signIn("owner")

      return { id: owner.id, kind: "owner" as const }
    }
    case "change": {
      if (session === "signedOut" || session === "guest") return yield* new Unauthorized()
      if (session === "ownerStale") return yield* new FreshSignInRequired()

      const next = yield* Store.act(changeSignIn, request.username, request.password)

      return { id: next.account.owner!.id, kind: "owner" as const }
    }
    case "recover": {
      const next = yield* Store.act(recoverWithPassword, request.secret ?? "", request.username, request.password)
      yield* signIn("owner")

      return { id: next.account.owner!.id, kind: "owner" as const, codes: next.account.codes }
    }
  }
})

// The passkey whose signature answers `challenge` on this page's origin.
const asserted = Effect.fnUntraced(function*(credential: unknown, challenge: string, origin: string) {
  const assertion = yield* Schema.decodeUnknownEffect(Assertion)(credential)
  const passkey = (yield* world).account.passkeys.find((candidate) => candidate.id === assertion.id)
  const verified = passkey && (yield* Passkeys.verify({
    publicKey: passkey.publicKey,
    assertion,
    challenge,
    origin,
    rpId: new URL(origin).hostname
  }))

  return verified ? passkey : undefined
}, Effect.catchTag("SchemaError", () => Effect.succeed(undefined)))

const confirm = (origin: string) =>
  HttpApiBuilder.group(HomeApi, "identityConfirm", (handlers) =>
    handlers.handleAll({
      "confirm-begin": Effect.fnUntraced(function*() {
        const { account } = yield* world
        const challenge = encode(JSON.stringify({ mode: "confirm", at: yield* Clock.currentTimeMillis }))
        const allowed = account.passkeys.filter((passkey) => passkey.kind === "owner")

        return {
          challenge,
          options: {
            challenge,
            userVerification: "required",
            allowCredentials: allowed.map((passkey) => ({ type: "public-key", id: passkey.id }))
          }
        }
      }),
      confirm: Effect.fnUntraced(function*({ payload }) {
        if ("password" in payload) {
          const { account } = yield* world
          if (account.owner?.password !== payload.password) return yield* new Invalid({ field: "password" })
        } else {
          const passkey = yield* asserted(payload.credential, payload.challenge, origin)
          if (passkey?.kind !== "owner") return yield* new Invalid({ field: "credential" })
        }

        yield* signIn("owner")

        return { ok: true as const }
      })
    }))

const ceremony = (origin: string) =>
  HttpApiBuilder.group(HomeApi, "identityCeremony", (handlers) =>
    handlers.handleAll({
      // Cookies do not exist in preview, so there is none to renew.
      renew: () => Effect.succeed({ ok: true as const }),
      password: ({ payload }) => password(payload),
      begin: Effect.fnUntraced(function*({ payload }) {
        const { account } = yield* world
        const session = yield* currentSession
        const at = yield* Clock.currentTimeMillis
        const challenge = encode(JSON.stringify({ ...payload, at }))

        switch (payload.mode) {
          case "login": {
            const allowed = account.passkeys.filter((passkey) => !payload.expect || passkey.kind === payload.expect)

            return {
              challenge,
              options: {
                challenge,
                userVerification: "required",
                allowCredentials: allowed.map((passkey) => ({ type: "public-key", id: passkey.id }))
              }
            }
          }
          case "add": {
            if (!account.owner || session === "signedOut" || session === "guest") return yield* new Unauthorized()
            if (session === "ownerStale") return yield* new FreshSignInRequired()

            return { challenge, options: creation(challenge, account.owner.id, account.owner.username) }
          }
          case "recover": {
            if (!account.owner || !account.codes.includes(payload.secret ?? "")) return yield* new Unauthorized()

            return { challenge, options: creation(challenge, account.owner.id, account.owner.username) }
          }
          case "guest": {
            const open = account.invitations.some((invitation) =>
              invitation.code === payload.secret && invitation.claimedBy === null
            )
            if (!open) return yield* new Unauthorized()

            return { challenge, options: creation(challenge, nextGuest(account), "guest") }
          }
        }
      }),
      finish: Effect.fnUntraced(function*({ payload }) {
        const started = decodeStarted(text(payload.challenge))
        if (Option.isNone(started)) return yield* new Unauthorized()

        const { expect, mode, secret = "" } = started.value
        if (mode !== "login") {
          const credential = yield* registered(payload.credential, payload.challenge)

          if (mode === "add") {
            const next = yield* Store.act(addPasskey, credential.id, credential.response.publicKey).pipe(
              Effect.catchTag("Conflict", () => Effect.fail(new Unauthorized()))
            )

            return { id: next.account.owner!.id, kind: "owner" as const }
          }
          if (mode === "recover") {
            const next = yield* Store.act(recoverWithPasskey, secret, credential.id, credential.response.publicKey)
            yield* signIn("owner")

            return { id: next.account.owner!.id, kind: "owner" as const, codes: next.account.codes }
          }

          const next = yield* Store.act(join, secret, credential.id, credential.response.publicKey)
          yield* signIn("guest")

          return { id: next.account.lastGuest!, kind: "guest" as const }
        }

        const passkey = yield* asserted(payload.credential, payload.challenge, origin)
        if (!passkey || (expect && passkey.kind !== expect)) return yield* new Unauthorized()

        if (passkey.kind === "guest") {
          yield* Store.act(signInGuest, passkey.account).pipe(Effect.catchTag("Missing", () => new Unauthorized()))
          yield* signIn("guest")
        } else {
          yield* signIn("owner")
        }

        return { id: passkey.account, kind: passkey.kind }
      }),
      "verify-invite": Effect.fnUntraced(function*({ payload }) {
        const { account } = yield* world
        const invitation = account.invitations.find((candidate) => candidate.link === payload.link)
        if (!invitation || invitation.claimedBy !== null) return yield* new Unauthorized()
        if (payload.code === undefined) return { delivery: "accepted" }

        return payload.code === invitation.email
          ? { verified: true as const, invitation: invitation.code }
          : { verified: false as const }
      })
    }))

const account = HttpApiBuilder.group(HomeApi, "identityAccount", (handlers) =>
  handlers.handleAll({
    logout: Effect.fnUntraced(function*() {
      yield* signIn("signedOut")

      return { ok: true as const }
    }),
    claim: Effect.fnUntraced(function*({ payload }) {
      const { account } = yield* world
      const session = yield* currentSession
      if (session !== "guest" || !account.lastGuest) return yield* new Forbidden()

      yield* Store.act(claim, payload.invitation, account.lastGuest)

      return { id: account.lastGuest }
    }, (effect) => effect.pipe(Effect.catchTag("Unauthorized", () => Effect.fail(new Forbidden())))),
    demo: () => unsimulated("identityAccount", "demo")
  }))

const pending = Effect.fnUntraced(function*(code: string) {
  const { account } = yield* world
  const found = account.pairings.find((pairing) => pairing.code === code && !pairing.approved)
  if (!found) return yield* new Missing()

  return found.request
})

const owner = HttpApiBuilder.group(HomeApi, "identityOwner", (handlers) =>
  handlers.handleAll({
    codes: Effect.fnUntraced(function*() {
      const next = yield* Store.act(replaceCodes)

      return { codes: next.account.codes }
    }),
    inspect: ({ payload }) => pending(payload.code),
    approve: Effect.fnUntraced(function*({ payload }) {
      const request = yield* pending(payload.code)
      yield* Store.act(approvePairing, payload.code)

      return request
    })
  }))

/**
 * The identity groups, served from the world. `origin` is the page's origin, which passkey assertions must name.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const identity = (origin: string) => [ceremony(origin), confirm(origin), account, owner] as const
