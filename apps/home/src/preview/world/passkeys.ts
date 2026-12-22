/**
 * The passkeys a scenario starts with. The software authenticator holds their private keys, and the world holds
 * their public keys, so signing in with a passkey works on the first load. The keys are fixed and made up: they sign
 * nothing outside this preview.
 * @stability unstable
 * @since 0.0.1
 */
import type { SoftCredential } from "@envoyos/preview/Passkeys"
import { Base64Url } from "effect/encoding"

import { type Cast, ownerId } from "../cast.ts"

/**
 * One starting passkey, without its relying party: that is the page's host, known only when the tab loads.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SeededPasskey {
  readonly credential: Omit<SoftCredential, "rpId">
  readonly kind: "owner" | "guest"
  readonly account: string
}

const keys = [
  {
    privateKey: {
      kty: "EC",
      crv: "P-256",
      x: "nQMsNKSO1KTUk0YWRfk8PCLfnbV2nmDVctkZLS7L9VQ",
      y: "3febKfWM5pYojBmJkNhcg65RuM1KkpdaiLxrlVe4ErA",
      d: "sxH1LTEcwEdLcHRTX17hnYSPr2tV3dms2Ws5suYfd8w"
    },
    publicKey:
      "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEnQMsNKSO1KTUk0YWRfk8PCLfnbV2nmDVctkZLS7L9VTd95sp9YzmliiMGYmQ2FyDrlG4zUqSl1qIvGuVV7gSsA"
  },
  {
    privateKey: {
      kty: "EC",
      crv: "P-256",
      x: "9KJRgnJveK3XWW2N0Hne9rTjGUcn8fh0ygl1XBjzjBk",
      y: "9tfPkJekmFOaWZUfBCfFzARqvCUxjx3Mha2LrKztY8k",
      d: "deTDr4cpXlDLhcrd6816yuau-Dj5CUPSa8A8BTsBvyM"
    },
    publicKey:
      "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE9KJRgnJveK3XWW2N0Hne9rTjGUcn8fh0ygl1XBjzjBn218-Ql6SYU5pZlR8EJ8XMBGq8JTGPHcyFrYusrO1jyQ"
  }
] as const

const seed = (index: number, kind: "owner" | "guest", account: string, userName: string): SeededPasskey => ({
  credential: {
    id: Base64Url.encode(new TextEncoder().encode("preview-passkey-" + index)),
    privateKey: keys[index]!.privateKey,
    publicKey: keys[index]!.publicKey,
    userHandle: Base64Url.encode(new TextEncoder().encode(account)),
    userName,
    counter: 0,
    createdAt: index
  },
  kind,
  account
})

/**
 * The passkeys `cast` starts with: one for the first guest, if any, then one for the owner. The owner's comes last,
 * because a sign-in that does not ask for an account kind uses the newest passkey.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const seededPasskeys = (cast: Cast): ReadonlyArray<SeededPasskey> => {
  const guest = cast.guests[0]

  return [
    ...guest ? [seed(1, "guest", guest.id, guest.name)] : [],
    ...cast.owner ? [seed(0, "owner", ownerId, cast.owner.username)] : []
  ]
}
