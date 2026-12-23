/**
 * Starts the UI kit catalog dev server once per run for the `kit` project, and stops it after the last kit test.
 * The `kit-server` setup project calls `start` and its teardown project calls `stop`, so no worker owns the server
 * and a worker that ends early never takes it away from the others.
 */
import { spawn } from "node:child_process"
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { environment } from "./Environment.ts"

/** Where the catalog dev server listens. */
export const kit = "http://localhost:4167"

const ready = kit + "/controls.html"

const results = join(import.meta.dirname, "..", "test-results")

// The setup and teardown projects run in different workers, so the server's process group id passes through a file.
const pidFile = join(results, "kit-server.pid")
const logFile = join(results, "kit-server.log")

async function reachable() {
  try {
    return (await fetch(ready)).ok
  } catch {
    return false
  }
}

/**
 * Starts the catalog and resolves once Vite listens. Outside CI a server left running from an earlier
 * local run serves the same pages, so it is reused and left running.
 */
export async function start() {
  if (!environment.ci && await reachable()) return

  mkdirSync(results, { recursive: true })
  const log = openSync(logFile, "w")
  // Detached, so the server outlives the setup worker and stopping the group stops it. The output goes to a file
  // because the worker's pipes close when it ends.
  const server = spawn(process.execPath, [join(import.meta.dirname, "KitCatalog.ts"), new URL(kit).port], {
    cwd: join(import.meta.dirname, "..", "..", "uikit"),
    detached: true,
    stdio: ["ignore", log, log, "ipc"]
  })
  closeSync(log)
  writeFileSync(pidFile, String(server.pid))

  const listening = new Promise<void>((resolve, reject) => {
    server.once("message", () => resolve())
    server.once("exit", (code) => {
      reject(new Error("The UI kit dev server exited with " + code + ":\n" + readFileSync(logFile, "utf8")))
    })
  })

  try {
    await listening
  } catch (error) {
    stop()
    throw error
  }
  server.removeAllListeners()
  server.unref()

  if (!await reachable()) {
    stop()
    throw new Error("The UI kit dev server does not serve " + ready + ":\n" + readFileSync(logFile, "utf8"))
  }
}

/** Stops the catalog this run started. A reused local server has no pid file and keeps running. */
export function stop() {
  let pid: number
  try {
    pid = Number(readFileSync(pidFile, "utf8"))
  } catch {
    return
  }
  rmSync(pidFile, { force: true })

  try {
    process.kill(-pid, "SIGTERM")
  } catch (error) {
    // The group is already gone when the server exited on its own.
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error
  }
}
