import { sha256Hex } from "@envoyos/crypto/Digest"
import { generateKeyPairSync, randomBytes, sign } from "node:crypto"

/**
 * A P-256 passkey for one subject. Store `row` in the passkeys table, then sign each sign-in challenge with `assert`.
 */
export const passkey = (subject: string) => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" })
  const { x = "", y = "" } = publicKey.export({ format: "jwk" })
  const id = randomBytes(16).toString("base64url")
  // The COSE EC2 key {1: 2, 3: -7, -1: 1, -2: x, -3: y} in canonical CBOR.
  const cose = Buffer.concat([
    Buffer.from("a5010203262001215820", "hex"),
    Buffer.from(x, "base64url"),
    Buffer.from("225820", "hex"),
    Buffer.from(y, "base64url")
  ])
  let counter = 0

  const assert = (challenge: string, origin: string, rpId = new URL(origin).hostname) => {
    counter++
    const count = Buffer.alloc(4)
    count.writeUInt32BE(counter)

    // User present and user verified.
    const flags = Buffer.from([0x05])
    const authenticatorData = Buffer.concat([Buffer.from(sha256Hex(rpId), "hex"), flags, count])
    const clientDataJSON = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin }))
    const signed = Buffer.concat([authenticatorData, Buffer.from(sha256Hex(clientDataJSON), "hex")])

    return {
      challenge,
      credential: {
        type: "public-key",
        id,
        rawId: id,
        response: {
          clientDataJSON: clientDataJSON.toString("base64url"),
          authenticatorData: authenticatorData.toString("base64url"),
          signature: sign("sha256", signed, privateKey).toString("base64url"),
          userHandle: Buffer.from(subject).toString("base64url")
        }
      }
    }
  }

  return { row: { id, subject, publicKey: cose.toString("base64url"), counter: 0 }, assert }
}
