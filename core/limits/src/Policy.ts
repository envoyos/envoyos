/**
 * Single-unit decisions shared by service ledgers. Only the service can authorize a reservation.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Amounts must be integers in the indicated unit. Held amounts include uncertain charges. `unresolved` reports
 * those charges and does not change `assess`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Balance {
  readonly scope: string
  readonly unit: "microdollars" | "tokens" | "requests" | "bytes" | "pages" | "jobs" | "deliveries" | "concurrency"
  readonly enforcement: "enforced" | "observed" | "provider" | "unmeasured"
  readonly limit: number
  readonly settled: number
  readonly held: number
  readonly unresolved: number
  readonly notifyAt?: number | undefined
  readonly resetsAt: number | null
}

/**
 * Resolve the half-open UTC calendar window. Weeks begin on Monday.
 * @stability unstable
 * @category calculations
 * @since 0.0.1
 */
export function calendar(period: "day" | "week" | "month", now: number) {
  const day = new Date(now)

  day.setUTCHours(0, 0, 0, 0)

  if (period === "month") day.setUTCDate(1)
  if (period === "week") day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7)

  const start = day.getTime()

  if (period === "month") day.setUTCMonth(day.getUTCMonth() + 1)
  else day.setUTCDate(day.getUTCDate() + (period === "week" ? 7 : 1))

  return { start, resetsAt: day.getTime() }
}

/**
 * Compare one proposed reservation with the current balance. Observed limits can warn but cannot block.
 * @stability unstable
 * @category calculations
 * @since 0.0.1
 */
export function assess(balance: Balance, requested: number) {
  const used = balance.settled + balance.held
  const projected = used + requested
  const exceeded = projected > balance.limit

  return {
    ...balance,
    requested,
    projected,
    remaining: Math.max(0, balance.limit - used),
    exceeded,
    blocked: exceeded && balance.enforcement === "enforced",
    warning: exceeded || balance.limit > 0 && projected * 100 >= balance.limit * (balance.notifyAt ?? 100)
  }
}

/**
 * Check a hard ceiling without a warning policy or uncertain charges.
 * @stability unstable
 * @category calculations
 * @since 0.0.1
 */
export function capacity(
  balance: Pick<Balance, "scope" | "unit" | "limit"> & Partial<Pick<Balance, "settled" | "held" | "resetsAt">>,
  requested: number
) {
  return assess({
    settled: 0,
    held: 0,
    resetsAt: null,
    ...balance,
    enforcement: "enforced",
    unresolved: 0
  }, requested)
}
