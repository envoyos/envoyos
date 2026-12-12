// When the agent's next cycle runs, as the palette's "Run a cycle" says it.

/** The next of the cycle times (`"HH:MM"`, local) after `now` in `timeZone`; the first of them tomorrow past the last. */
export const nextCycleTime = (cycleTimes: ReadonlyArray<string>, now: Date, timeZone: string): string | null => {
  if (cycleTimes.length === 0) return null
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(now)
  const sorted = [...cycleTimes].sort()
  return sorted.find((time) => time > parts) ?? sorted[0]!
}
