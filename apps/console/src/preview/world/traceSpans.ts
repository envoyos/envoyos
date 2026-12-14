const timings: ReadonlyArray<readonly [string, number | null, number, number]> = [
  ["Sync account", null, 0, 1260],
  ["Bindings.resolve", 0, 1, 14],
  ["Read account", 0, 16, 28],
  ["Google.fetchMessages", 0, 48, 1120],
  ["Events.publish", 0, 1180, 42],
  ["PostgreSQL SELECT", 1, 3, 9.24],
  ["PostgreSQL SELECT", 2, 17, 12],
  ["PostgreSQL SELECT", 2, 30, 4],
  ["PostgreSQL SELECT", 2, 35, 3],
  ["Credentials.use", 3, 50, 31.6],
  ["PostgreSQL SELECT", 9, 52, 16.8],
  ["Google.listThreads", 3, 84, 427.5],
  ["Google.getThread", 3, 520, 233.25],
  ["Google.getThread", 3, 525, 589.78],
  ["Google.getThread", 3, 532, 426.9],
  ["Messages.parse", 3, 1119, 42.67],
  ["Messages.normalize", 15, 1120, 22.1],
  ["Messages.classify", 15, 1143, 17.04],
  ["PostgreSQL INSERT", 4, 1182, 14.82],
  ["PostgreSQL UPDATE", 4, 1198, 11.01],
  ["Events.dispatch", 0, 1224, 31.65],
  ["PostgreSQL SELECT", 20, 1225, 9.17]
]

/** @stability unstable */
export function traceSpans(trace: string, start: number) {
  return timings.map(([operation, parent, offset, durationMs], i) => ({
    id: String(i),
    operation,
    app: "tide",
    service: i === 20 ? "scheduler" : "server",
    requestId: "4e0fa7b0-4668-4819-89d2-724e17837d5b",
    ...i === 3 ? { provider: "google", reason: "Timeout", attempt: 2 } : {},
    trace,
    span: "span-" + i,
    parent: parent === null ? null : "span-" + parent,
    durationMs,
    at: start + offset,
    database: i === 2 ? { count: 3, totalMs: 19, maxMs: 12, failed: 0 } : null,
    outcome: i === 3 ? "failed" : "completed"
  }))
}
