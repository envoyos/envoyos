/**
 * Stable record ids for generated preview rows. The same kind and index always give the same UUID, so a reload, a
 * replayed action and every page name the same record.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The kinds of generated record, one per id space. Add a kind rather than reuse one, so two kinds never share an id.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const idKinds = {
  app: 1,
  guest: 2,
  provider: 3,
  run: 4,
  notification: 5,
  // Domain A: platform, settings and overview
  machine: 16,
  receipt: 17,
  channel: 18,
  operation: 19,
  link: 20,
  // Domain B: execution, activity, access and data. Numbered from 0x20 so other domains can add kinds below it.
  event: 0x20,
  schedule: 0x21,
  approval: 0x22,
  session: 0x23,
  device: 0x24,
  share: 0x25,
  credential: 0x26,
  audit: 0x27,
  upload: 0x28,
  rule: 0x29,
  automationRun: 0x2a,
  delivery: 0x2b,
  resource: 0x2c,
  invitation: 0x2d,
  // Domain C: observability, intelligence and connections
  agent: 6,
  agentRun: 7,
  account: 8,
  binding: 9,
  webhook: 10,
  webhookDelivery: 11,
  aiRequest: 12,
  execution: 13,
  mcpClient: 14,
  mcpSession: 15,
  budget: 0x30,
  flow: 0x31,
  log: 0x32
} as const

/**
 * A version 4 UUID for the `index`th record of `kind`, for example
 * `previewId("run", 12)` is `00000004-0000-4000-8000-00000000000c`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const previewId = (kind: keyof typeof idKinds, index: number) =>
  idKinds[kind].toString(16).padStart(8, "0") + "-0000-4000-8000-" + index.toString(16).padStart(12, "0")

/**
 * A 32-digit hex trace id for the `index`th trace, for example `previewTraceId(3)` is
 * `c0d30000000000000000000000000003`. Logs, spans and tool requests that name the same index name the same trace.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const previewTraceId = (index: number) => "c0d3" + index.toString(16).padStart(28, "0")
