// Made-up ids in the shapes the API checks (TypeIDs of UUIDv7s, X's numeric ids), the same on every load, so an
// action saved before a reload finds its record again.
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz"

/** The `n`th made-up id with `prefix`: `previewId("account", 1)`. */
export const previewId = <P extends string>(prefix: P, n: number): `${P}_${string}` => {
  let counter = ""
  for (let rest = n; counter.length < 12; rest = Math.floor(rest / 32)) counter = ALPHABET[rest % 32] + counter
  return `${prefix}_01kqpv000070089${counter.slice(1)}` as `${P}_${string}`
}

/** The `n`th made-up X id (a post's or a person's), as X's snowflakes look. */
export const xId = (n: number): string => String(BigInt("1860000000000000000") + BigInt(n))
