/**
 * Single consumer for the installation's private queue. The web process has no access to Docker or deployment state.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { unseal } from "@envoyos/applications/Envelope"
import { secretHex } from "@envoyos/crypto/Random"
import { Agent, type Receipt, Ticket } from "@envoyos/protocol/Agent"
import { Clock, Config, ConfigProvider, Effect, FileSystem, Schedule, Schema } from "effect"

import { operatorHost } from "./AppOperator.ts"
import { catalog, inspectManaged, perform } from "./ManagedApps.ts"

const inbox = "/exchange/in/request"
const out = "/exchange/out/"
const keyFile = out + "key"
const status = out + "status.json"
const initial = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const project = yield* Config.NonEmptyString("PROJECT")
  const domain = yield* Config.NonEmptyString("OS_DOMAIN")
  yield* fs.chmod("/exchange/in", 0o733)
  yield* fs.chmod(".", 0o700)
  if (!(yield* fs.exists(keyFile))) yield* fs.writeFileString(keyFile, secretHex(), { flag: "wx", mode: 0o644 })
  const key = yield* fs.readFileString(keyFile)
  const apps = yield* catalog
  let state: typeof Agent.Type = (yield* fs.exists(status))
    ? yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Agent))(yield* fs.readFileString(status))
    : { at: 0, domain, catalog: apps, review: null, managed: [], capacity: 0, history: [] }
  if (state.domain !== domain) return yield* Effect.fail("The installation domain changed.")
  const publish = Effect.fnUntraced(function*(receipt?: typeof Receipt.Type) {
    const at = yield* Clock.currentTimeMillis
    const history = receipt
      ? [receipt, ...state.history.filter((row) => row.id !== receipt.id)].slice(0, 100)
      : state.history
    state = { ...state, at, history, catalog: apps }
    yield* fs.writeFileString(status + ".tmp", JSON.stringify(state), { mode: 0o644 })
    yield* fs.rename(status + ".tmp", status)
  })
  const refresh = Effect.gen(function*() {
    const host = yield* operatorHost(project, domain, true)
    const info = yield* inspectManaged(host)
    state = { ...state, ...info }
  })
  let next = 0
  const tick = Effect.gen(function*() {
    const now = yield* Clock.currentTimeMillis
    if (!(yield* fs.exists(inbox))) {
      if (now >= next) {
        next = now + 60000
        yield* refresh.pipe(Effect.catch(() => Effect.logWarning("Waiting for the enrolled installation.")))
        yield* publish()
      } else if (now - state.at > 20000) yield* publish()
      return
    }
    const info = yield* fs.lstat(inbox)
    const decoded = yield* Effect.gen(function*() {
      if (info.type !== "File" || info.size > 500000n) return yield* Effect.fail("Invalid file.")
      const encrypted = yield* fs.readFileString(inbox)
      const text = yield* Effect.try(() => unseal(key, encrypted))
      return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Ticket))(text, { onExcessProperty: "error" })
    }).pipe(Effect.result)
    if (decoded._tag === "Failure") {
      yield* Effect.logWarning("Rejected invalid application request.")
      return yield* fs.remove(inbox)
    }
    const ticket = decoded.success
    const { id, owner, request, at } = ticket
    const previous = state.history.find((row) => row.id === id)
    if (previous && previous.phase !== "running") return yield* fs.remove(inbox)
    const action = request.action +
      ("slug" in request ? " " + request.slug : request.action === "apply" ? " " + (state.review?.slug ?? "") : "")
    const receipt = { id, at, owner, action }
    const progress = (message: string) => publish({ ...receipt, phase: "running", message })
    const result = yield* Effect.gen(function*() {
      if (!previous && (now - at > 90000 || at > now + 5000)) {
        return yield* Effect.fail("Request expired. Review again.")
      }
      // Rejecting a replacement descriptor must not leave the previous approval on screen.
      if (request.action === "review") state = { ...state, review: null }
      yield* progress("Checking the installation")
      const host = yield* operatorHost(project, domain, true)
      const instrumented = {
        ...host,
        request: Effect.fnUntraced(function*(body: object) {
          if ("action" in body && body.action === "progress" && "step" in body) {
            yield* progress(
              body.step === 1
                ? "Applying migrations and starting the app"
                : body.step === 2
                ? "Checking the public address"
                : "Activating the app"
            )
          }
          return yield* host.request(body)
        })
      }
      const review = yield* perform(instrumented, request, state, !!previous)
      state = { ...state, review }
    }).pipe(Effect.result)
    const failed = result._tag === "Failure"
    const message = failed
      ? typeof result.failure === "string"
        ? result.failure
        : "The host could not complete this operation. Check the application and host logs."
      : "Completed"
    yield* refresh.pipe(Effect.catch(() => Effect.logWarning("Application inventory refresh failed.")))
    yield* publish({ ...receipt, phase: failed ? "failed" : "complete", message })
    yield* fs.remove(inbox)
  })
  yield* publish()
  yield* tick.pipe(
    Effect.catch(() => Effect.logWarning("Host operation interrupted. Retrying.")),
    Effect.repeat(Schedule.spaced("2 seconds"))
  )
})
initial.pipe(Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]), NodeRuntime.runMain)
