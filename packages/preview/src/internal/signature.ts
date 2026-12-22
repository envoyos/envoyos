/**
 * WebCrypto signs ECDSA as raw r || s; WebAuthn carries the signature as DER. S is made low (s <= n / 2), as
 * verifiers that refuse malleable signatures require; ECDSA accepts either half.
 * @stability unstable
 * @since 0.0.1
 */
import { concat } from "./cbor.ts"

const order = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551")
const half = order / BigInt(2)

const toBigInt = (bytes: Uint8Array) =>
  BigInt("0x" + [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join(""))

const toBytes = (value: bigint) => {
  const hex = value.toString(16).padStart(64, "0")
  return Uint8Array.from({ length: 32 }, (_, index) => Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16))
}

const integer = (bytes: Uint8Array) => {
  let start = 0
  while (start < bytes.length - 1 && bytes[start] === 0) start += 1
  const trimmed = bytes.slice(start)
  const value = (trimmed[0]! & 0x80) === 0 ? trimmed : concat([[0], trimmed])

  return concat([[0x02, value.length], value])
}

/** @internal */
export const rawToDer = (raw: Uint8Array): Uint8Array => {
  const s = toBigInt(raw.slice(32))
  const body = concat([integer(raw.slice(0, 32)), integer(toBytes(s > half ? order - s : s))])

  return concat([[0x30, body.length], body])
}

const read = (der: Uint8Array, offset: number) => {
  const length = der[offset + 1]!
  const value = der.slice(offset + 2, offset + 2 + length)
  const padded = new Uint8Array(32)
  padded.set(value.slice(Math.max(0, value.length - 32)), 32 - Math.min(32, value.length))

  return { value: padded, next: offset + 2 + length }
}

/** @internal */
export const derToRaw = (der: Uint8Array): Uint8Array => {
  const r = read(der, 2)
  const s = read(der, r.next)

  return concat([r.value, s.value])
}
