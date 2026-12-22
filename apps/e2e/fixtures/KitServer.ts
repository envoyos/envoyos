/**
 * Starts the UI kit catalog dev server for the specs that open it, so other spec runs never start it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { test as base } from "@playwright/test"
import { spawn } from "node:child_process"
import { stripVTControlCharacters } from "node:util"

import { environment } from "./Environment.ts"

/**
 * Where the catalog dev server listens.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const kit = "http://localhost:4167"

const ready = kit + "/controls.html"

async function reachable() {
  try {
    return (await fetch(ready)).ok
  } catch {
    return false
  }
}

/**
 * A test that has the catalog dev server running for its worker. A server left running from an earlier local run
 * serves the same pages, so outside CI the worker reuses it instead of starting another.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const test = base.extend<object, { kitServer: void }>({
  // oxlint-disable-next-line eslint/no-empty-pattern -- Playwright reads a fixture's dependencies from this pattern
  kitServer: [async ({}, use) => {
    if (!environment.ci && await reachable()) return use()

    // Detached, so stopping the group also stops the Vite process that pnpm starts.
    const server = spawn("pnpm", ["--filter", "@envoyos/uikit", "dev", "--port", "4167", "--strictPort"], {
      detached: true,
      stdio: ["ignore", "pipe", "pipe"]
    })
    const output: Array<string> = []
    await new Promise<void>((resolve, reject) => {
      server.stdout.on("data", (chunk: Buffer) => {
        output.push(chunk.toString())
        if (stripVTControlCharacters(chunk.toString()).includes(kit)) resolve()
      })
      server.stderr.on("data", (chunk: Buffer) => output.push(chunk.toString()))
      // Another worker may have taken the port first, and then its server serves this worker too.
      server.on("exit", async (code) => {
        if (await reachable()) return resolve()

        reject(new Error("The UI kit dev server exited with " + code + ":\n" + output.join("")))
      })
    })
    const stop = () => {
      if (server.exitCode === null) process.kill(-server.pid!, "SIGTERM")
    }
    if (!await reachable()) {
      stop()
      throw new Error("The UI kit dev server does not serve " + ready + ":\n" + output.join(""))
    }

    await use()

    stop()
  }, { scope: "worker", auto: true, timeout: 90_000 }]
})
