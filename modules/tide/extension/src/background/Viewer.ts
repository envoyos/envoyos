// The X account signed in, from X's `twid` cookie: its value is `u=<user id>`, URL-encoded (`u%3D…`). The cookie holds
// only the account's id; it is read fresh for each record, so switching accounts is attributed at once.

/** The X user id in a `twid` cookie's value, or `null` when there is none (signed out). */
export const viewerIdOf = (twid: string | undefined): string | null => {
  if (twid === undefined) return null
  let value: string
  try {
    value = decodeURIComponent(twid)
  } catch {
    return null
  }
  return value.replace(/^"|"$/g, "").match(/^u=(\d{1,20})$/)?.[1] ?? null
}
