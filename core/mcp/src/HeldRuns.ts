/**
 * Installed-app runs that waited for the owner: how a client waits for one, and collects its result once.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Missing } from "@envoyos/sdk/Errors"
import type { RunId } from "@envoyos/sdk/Identifiers"
import * as Approvals from "@envoyos/workflows/Approvals"
import * as Await from "@envoyos/workflows/Await"
import * as Jobs from "@envoyos/workflows/Installed"
import { type Run, runs } from "@envoyos/workflows/Schema"
import { and, desc, eq } from "drizzle-orm"
import { Effect, Option, Schema } from "effect"

import { Current, recheck } from "./Access.ts"
import type { Tool } from "./Installed.ts"
import { ApprovalPending, type Audit, ToolFailed } from "./Invocation.ts"
import { patiently, type Progress } from "./OwnerWait.ts"
import { invocations } from "./Schema.ts"

/**
 * The current MCP request: its audit record, its progress notifications and the Console that shows approvals.
 *
 * @internal
 */
export interface Request {
  readonly audit: Audit
  readonly progress: Progress
  readonly consoleOrigin: string
}

/**
 * The name an installed tool's calls are recorded under.
 *
 * @internal
 */
export const label = (tool: Tool) => tool.name + "@" + tool.job.version

const failureOf = (row: Run) => {
  if (row.failure === "Rejected") return "The owner declined this call."
  if (row.status === "failed") return row.failureMessage ?? "The tool failed."
  if (row.status === "timed_out") return "The tool run timed out."

  return "The tool run was cancelled."
}

/**
 * The output of a settled run, once the client is checked again. A run that ended without output fails `ToolFailed`.
 *
 * @internal
 */
export const outcome = Effect.fnUntraced(function*(
  tool: Tool,
  row: Run,
  settle: (state: string) => void,
  waited = false
) {
  if (row.status !== "completed") {
    settle(row.status === "cancelling" ? "cancelled" : row.status)

    return yield* new ToolFailed({ message: failureOf(row) })
  }

  settle("returned")
  yield* Jobs.validatePayload(tool.job.output, row.output)
  yield* recheck(yield* Current, waited)

  return yield* Schema.decodeUnknownEffect(Schema.JsonObject)(row.output)
})

// Only one request moves the held call out of `pending`, so a result is handed over once.
const release = Effect.fnUntraced(function*(run: RunId, state: string) {
  const client = yield* Current
  const db = yield* Database
  const released = yield* db.update(invocations).set({ state }).where(and(
    eq(invocations.client, client.id),
    eq(invocations.run, run),
    eq(invocations.state, "pending")
  )).returning({ id: invocations.id })

  if (!released.length) return yield* new ToolFailed({ message: "The result of this call was already returned." })
})

/**
 * Waits for the owner's decision on a held run and then for its result, as long as this request may wait. A request
 * that ends first fails `ApprovalPending` and leaves the run alone, so a lost connection or a renewed access token
 * never costs the owner an approved change.
 *
 * @internal
 */
export const collect = Effect.fnUntraced(
  function*(tool: Tool, run: RunId, listener: Await.Listener, { audit, progress, consoleOrigin }: Request) {
    const client = yield* Current
    const { owner } = client.principal

    const settled = yield* patiently(Await.settled(listener, owner, run, recheck(client, true)), progress)

    if (Option.isNone(settled)) {
      const approval = (yield* Approvals.list(owner)).find((item) => item.run === run)

      return yield* new ApprovalPending({
        run,
        approve: approval ? consoleOrigin + "/approvals?id=" + approval.id : null
      })
    }

    const row = settled.value
    // The generation moves with the owner's approval, so the first one timed out unanswered.
    if (row.status === "timed_out" && row.generation === 1) {
      audit.settle("expired")
      yield* release(run, "expired")

      return yield* new ToolFailed({ message: "The owner did not answer in time. Repeat the call to ask again." })
    }

    // The call stays collectable until every check on its result has passed.
    let state = "pending"
    const settle = (settled: string) => {
      state = settled
    }
    const result = yield* Effect.result(outcome(tool, row, settle, true))

    if (result._tag === "Failure" && !(result.failure instanceof ToolFailed)) return yield* Effect.fail(result.failure)

    audit.settle(state)
    yield* release(run, state)

    return yield* Effect.fromResult(result)
  }
)

/**
 * Collects the result of a run this client's own call left waiting. It waits like the call did. A run of another
 * client, an unknown run and a tool the client may no longer call are all `Missing`.
 *
 * @internal
 */
export const resume = Effect.fn("Mcp.resumeRun")(
  function*(run: RunId, tools: ReadonlyArray<Tool>, request: Request) {
    const client = yield* Current
    const db = yield* Database
    const [held] = yield* db.select({ operation: invocations.operation }).from(invocations).where(
      and(eq(invocations.client, client.id), eq(invocations.run, run))
    )
    const tool = tools.find((item) => label(item) === held?.operation)
    if (!tool) return yield* new Missing()

    request.audit.settle("pending")

    const data = yield* collect(tool, run, yield* Await.listen(tool.app), request)

    return { receipt: { id: run, state: "completed", reason: null }, data, next: null }
  },
  Effect.scoped
)

const states: Partial<Record<Run["status"], string>> = {
  waiting_approval: "pending",
  completed: "completed",
  failed: "failed",
  cancelled: "cancelled",
  timed_out: "expired"
}

/**
 * This client's latest 50 runs whose result it has not collected, among the tools it may still call.
 *
 * @internal
 */
export const list = Effect.fnUntraced(function*(tools: ReadonlyArray<Tool>) {
  if (!tools.length) return []

  const client = yield* Current
  const db = yield* Database
  const rows = yield* db.select({ id: runs.id, status: runs.status, operation: invocations.operation })
    .from(invocations).innerJoin(runs, eq(runs.id, invocations.run))
    .where(and(eq(invocations.client, client.id), eq(invocations.state, "pending")))
    .orderBy(desc(invocations.started)).limit(50)

  return rows.flatMap((row) => {
    const tool = tools.find((item) => label(item) === row.operation)

    return tool
      ? [{
        id: row.id,
        operation: tool.name,
        state: states[row.status] ?? "running",
        binding: null,
        revision: tool.revision,
        resume: "receipt" as const
      }]
      : []
  })
})
