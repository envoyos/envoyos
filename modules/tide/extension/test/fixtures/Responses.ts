// Responses as the background stamps them, from @envoyos/tide-x's fixtures (real X responses).
import { readFileSync } from "node:fs"
import * as Path from "node:path"
import type { CaptureRecord } from "../../src/background/Queue.ts"

const xFixtures = Path.join(import.meta.dirname, "../../../x/test/fixtures")

/** The response of @envoyos/tide-x's fixture for `operation`, as captured by X account 42. */
export const fixtureResponse = (operation: string): CaptureRecord => {
  const { body, variables } = JSON.parse(readFileSync(Path.join(xFixtures, operation, "1.json"), "utf8")) as {
    readonly body: unknown
    readonly variables?: Record<string, unknown>
  }
  return {
    kind: "response",
    operation,
    method: "GET",
    status: 200,
    body: JSON.stringify(body),
    ...(variables === undefined ? {} : { variables }),
    capturedAt: Date.UTC(2026, 11, 9, 10),
    viewerId: "42"
  } as CaptureRecord
}
