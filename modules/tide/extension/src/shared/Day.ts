// Days as the person lives them: local midnight, from the browser's offset to UTC (`Date#getTimezoneOffset`, in
// minutes, positive west of Greenwich), passed in so the rules don't depend on the machine they run on.

const DAY_MS = 86_400_000

/** When the local day holding `at` began, in epoch ms. */
export const startOfDay = (at: number, offsetMinutes: number): number => {
  const local = at - offsetMinutes * 60_000
  return local - (((local % DAY_MS) + DAY_MS) % DAY_MS) + offsetMinutes * 60_000
}

/** The local day holding `at`, as `YYYY-MM-DD`. */
export const dayOf = (at: number, offsetMinutes: number): string =>
  new Date(at - offsetMinutes * 60_000).toISOString().slice(0, 10)

/** The browser's offset to UTC at `at`, in minutes. */
export const offsetAt = (at: number): number => new Date(at).getTimezoneOffset()
