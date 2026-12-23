/**
 * Runs the UI kit catalog dev server from `apps/uikit`, and tells the process that started it over IPC once Vite
 * listens. `KitServer.start` runs it, because `vite dev` gives no signal a detached caller can wait on.
 */
import { createRequire } from "node:module"

interface Vite {
  readonly createServer: (options: {
    readonly server: { readonly port: number; readonly strictPort: boolean }
  }) => Promise<{ readonly listen: () => Promise<unknown> }>
}

const uikit = createRequire(process.cwd() + "/package.json")
const vite: Vite = await import(uikit.resolve("vite"))

const server = await vite.createServer({ server: { port: Number(process.argv[2]), strictPort: true } })
await server.listen()

process.send?.("listening")
process.disconnect?.()
