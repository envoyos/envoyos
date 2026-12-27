/**
 * WebAuthn verification against the configured relying party.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse
} from "@simplewebauthn/server"
import { eq } from "drizzle-orm"
import { Config, Context, Effect, Layer, Option, Schema } from "effect"

import { RequestContext } from "../Contract.ts"
import { credentials } from "./Schema.ts"

const fields = {
  id: Schema.NonEmptyString,
  rawId: Schema.NonEmptyString,
  type: Schema.Literal("public-key")
}

const Registration = Schema.Struct({
  ...fields,
  response: Schema.Struct({
    clientDataJSON: Schema.NonEmptyString,
    attestationObject: Schema.NonEmptyString
  })
})

const Assertion = Schema.Struct({
  ...fields,
  response: Schema.Struct({
    clientDataJSON: Schema.NonEmptyString,
    authenticatorData: Schema.NonEmptyString,
    signature: Schema.NonEmptyString,
    userHandle: Schema.NonEmptyString
  })
})

const verification = (origin: string, challenge: string, related: ReadonlyArray<string> = []) => ({
  expectedChallenge: challenge,
  expectedOrigin: [origin, ...related],
  expectedRPID: new URL(origin).hostname,
  requireUserVerification: true,
  requireUserPresence: true
})

/**
 * The relying-party name shown in passkey prompts: `AUTH_PASSKEY_NAME`, then `OS_NAME`. Without either, the prompt
 * shows the request's host name.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class RelyingParty extends Context.Service<RelyingParty, { readonly name: Option.Option<string> }>()(
  "@envoyos/identity/passkeys/RelyingParty"
) {
  static readonly layer = Layer.effect(
    RelyingParty,
    Effect.gen(function*() {
      const passkey = yield* Config.option(Config.NonEmptyString("AUTH_PASSKEY_NAME"))
      const installation = yield* Config.option(Config.NonEmptyString("OS_NAME"))

      return { name: Option.orElse(passkey, () => installation) }
    })
  )
}

/**
 * A WebAuthn options builder rejected the options this module assembled.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class PasskeyOptionsError extends Schema.TaggedError<PasskeyOptionsError>()("PasskeyOptionsError", {
  reason: Schema.Literals(["Authentication", "Registration"]),
  cause: Schema.Defect()
}) {}

/**
 * Creates WebAuthn options for the requested subject and ceremony.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const optionsFor = Effect.fnUntraced(
  function*(subject: string | null, guest: boolean, name: string) {
    const tx = yield* CurrentTransaction
    const { origin } = yield* RequestContext

    const rpID = new URL(origin).hostname

    if (!subject) {
      return yield* Effect.tryPromise({
        try: () => generateAuthenticationOptions({ rpID, userVerification: "required" }),
        catch: (cause) => new PasskeyOptionsError({ reason: "Authentication", cause })
      }).pipe(Effect.orDie) // The builder only rejects a malformed relying party, which this module derives: a defect.
    }

    const relyingParty = yield* RelyingParty
    const excludeCredentials = yield* tx.select({ id: credentials.id }).from(credentials)
      .where(eq(credentials.subject, subject))

    return yield* Effect.tryPromise({
      try: () =>
        generateRegistrationOptions({
          rpID,
          rpName: Option.getOrElse(relyingParty.name, () => rpID),
          userName: guest ? "Guest " + subject.slice(0, 8) : name,
          userID: new TextEncoder().encode(subject),
          authenticatorSelection: { residentKey: "required", userVerification: "required" },
          attestationType: "none",
          excludeCredentials
        }),
      catch: (cause) => new PasskeyOptionsError({ reason: "Registration", cause })
    }).pipe(Effect.orDie) // The builder only rejects a malformed relying party or user, which this module derives.
  }
)

/**
 * Verifies a registration response against the issued challenge and expected origin.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const registration = Effect.fnUntraced(function*(challenge: string, input: unknown) {
  const { origin } = yield* RequestContext

  const credential = yield* Schema.decodeUnknownEffect(Registration)(input).pipe(Effect.mapError(() => new Invalid()))

  const result = yield* Effect.tryPromise({
    try: () =>
      verifyRegistrationResponse({
        ...verification(origin, challenge),
        response: { ...credential, clientExtensionResults: {} }
      }),
    catch: () => new Unauthorized()
  })

  if (!result.verified || result.registrationInfo.credential.id !== credential.id) return yield* new Unauthorized()
  const { counter, id, publicKey } = result.registrationInfo.credential

  return { id, publicKey: Buffer.from(publicKey).toString("base64url"), counter }
})

/**
 * Checks a passkey assertion against its stored public key and signature counter. `related` lists the other origins
 * that may ask for this relying party's passkeys.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const authenticate = Effect.fnUntraced(function*(
  challenge: string,
  input: unknown,
  related?: ReadonlyArray<string>
) {
  const tx = yield* CurrentTransaction
  const { origin } = yield* RequestContext

  const credential = yield* Schema.decodeUnknownEffect(Assertion)(input).pipe(Effect.mapError(() => new Invalid()))
  const [key] = yield* tx.select().from(credentials).where(eq(credentials.id, credential.id)).for("update")

  if (!key || Buffer.from(key.subject).toString("base64url") !== credential.response.userHandle) {
    return yield* new Unauthorized()
  }

  const result = yield* Effect.tryPromise({
    try: () =>
      verifyAuthenticationResponse({
        ...verification(origin, challenge, related),
        response: { ...credential, clientExtensionResults: {} },
        credential: { id: key.id, publicKey: Buffer.from(key.publicKey, "base64url"), counter: key.counter }
      }),
    catch: () => new Unauthorized()
  })

  if (!result.verified) return yield* new Unauthorized()

  yield* tx.update(credentials).set({ counter: result.authenticationInfo.newCounter })
    .where(eq(credentials.id, key.id))

  return key.subject
})
