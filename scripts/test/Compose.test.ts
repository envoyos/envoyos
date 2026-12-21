import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem } from "effect"

const seconds = (value: string) => {
  const units: Record<string, number> = { h: 3600, m: 60, s: 1, ms: 0.001 }
  const parts = [...value.matchAll(/(\d+)(ms|h|m|s)/g)]
  assert.strictEqual(parts.map(([part]) => part).join(""), value, "Unreadable duration " + value)

  return parts.reduce((sum, [, amount, unit]) => sum + Number(amount) * units[unit], 0)
}

// Each block maps its top-level keys to their scalar values. The compose files keep one key per line.
const healthchecks = (text: string) => {
  const blocks: Array<{ line: number; keys: Map<string, string> }> = []
  const lines = text.split("\n")

  for (const [index, line] of lines.entries()) {
    const start = line.match(/^( *)healthcheck:\s*$/)
    if (!start) continue

    const keys = new Map<string, string>()
    let indent: number | undefined
    for (const next of lines.slice(index + 1)) {
      if (!next.trim()) continue
      const depth = next.search(/\S/)
      if (depth <= start[1].length) break
      indent ??= depth
      const pair = next.match(/^ *([a-z_]+):\s*(.*)$/)
      if (depth === indent && pair) keys.set(pair[1], pair[2])
    }
    blocks.push({ line: index + 1, keys })
  }

  return blocks
}

it.effect("probes every compose service slowly once it is ready", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const files = (yield* fs.readDirectory("infrastructure", { recursive: true }))
      .filter((name) => /\.ya?ml$/.test(name))
      .map((name) => "infrastructure/" + name)
    let checked = 0

    for (const file of files) {
      const text = yield* fs.readFileString(file)
      if (!/^services:/m.test(text)) continue

      for (const { line, keys } of healthchecks(text)) {
        const where = file + ":" + line
        const interval = keys.get("interval")
        const startInterval = keys.get("start_interval")
        const startPeriod = keys.get("start_period")

        assert.isDefined(interval, where + " needs an interval")
        assert.isAtLeast(seconds(interval!), 30, where + " probes more than twice a minute")
        // Without a start period, Docker never uses start_interval and the first probe waits a full interval.
        assert.isDefined(startInterval, where + " needs a start_interval")
        assert.isDefined(startPeriod, where + " needs a start_period")
        checked++
      }
    }

    assert.isAtLeast(checked, 11)
  }).pipe(Effect.provide(NodeServices.layer)))
