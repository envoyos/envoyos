import { describe, it } from "@effect/vitest"
import { RuleTester } from "oxlint/plugins-dev"

import noAsyncFunction from "../lint/NoAsyncFunction.ts"
import noBareTry from "../lint/NoBareTry.ts"
import noCallProvide from "../lint/NoCallProvide.ts"
import noDecorativeSeparator from "../lint/NoDecorativeSeparator.ts"
import noModuleState from "../lint/NoModuleState.ts"
import noScatteredConfig from "../lint/NoScatteredConfig.ts"
import noStringFailure from "../lint/NoStringFailure.ts"
import noTaggedResponse from "../lint/NoTaggedResponse.ts"
import noUncheckedFailure from "../lint/NoUncheckedFailure.ts"
import requireDieReason from "../lint/RequireDieReason.ts"

// RuleTester only accepts its test runner through these static setters.
// oxlint-disable-next-line landmines/no-imported-mutation
RuleTester.describe = describe
// oxlint-disable-next-line landmines/no-imported-mutation
RuleTester.it = it

const unchecked = [{ messageId: "unchecked" }]

new RuleTester().run("no-unchecked-failure", noUncheckedFailure, {
  valid: [
    "function* f() { const error = yield* Effect.flip(run()) }",
    "function* f() { yield* run().pipe(expectFailure({ _tag: \"X\" })) }",
    "function* f() { assert.strictEqual((yield* Effect.flip(run()))._tag, \"X\") }",
    "function* f() { yield* run().pipe(Effect.flip, Effect.map(check)) }",
    "assert.isFalse(Exit.isFailure(exit))"
  ],
  invalid: [
    { code: "function* f() { yield* Effect.flip(run()) }", errors: unchecked },
    { code: "function* f() { yield* run().pipe(Effect.provide(layer), Effect.flip) }", errors: unchecked },
    { code: "function* f() { assert.isTrue(yield* Effect.isFailure(run())) }", errors: unchecked },
    { code: "function* f() { assert.ok(yield* Effect.isFailure(run())) }", errors: unchecked },
    { code: "assert.isTrue(Exit.isFailure(exit))", errors: unchecked },
    { code: "assertTrue(Result.isFailure(result))", errors: unchecked }
  ]
})

new RuleTester().run("no-async-function", noAsyncFunction, {
  valid: ["function load() { return library.fetch() }", "const load = () => library.fetch()"],
  invalid: [
    { code: "async function f() {}", errors: [{ messageId: "async" }] },
    { code: "const f = async () => {}", errors: [{ messageId: "async" }] },
    { code: "const o = { async m() {} }", errors: [{ messageId: "async" }] }
  ]
})

new RuleTester().run("no-decorative-separator", noDecorativeSeparator, {
  valid: ["const a = \"a, b\"", "const a = \"a - b\"", "const a = `${b} and ${c}`"],
  invalid: [
    { code: "const a = \"a \u00b7 b\"", errors: [{ messageId: "separator" }] },
    { code: "const a = `${b} \u2022 ${c}`", errors: [{ messageId: "separator" }] },
    { code: "const a = <span>A &middot; B</span>", filename: "Label.tsx", errors: [{ messageId: "separator" }] }
  ]
})

new RuleTester().run("no-tagged-response", noTaggedResponse, {
  valid: [
    "HttpServerResponse.jsonUnsafe({ id }, { status: 201 })",
    "HttpServerResponse.json(Schema.encodeSync(Missing)(new Missing()), { status: 404 })",
    "HttpServerResponse.text(\"_tag\")"
  ],
  invalid: [
    {
      code: "HttpServerResponse.jsonUnsafe({ _tag: \"Missing\" }, { status: 404 })",
      errors: [{ messageId: "tagged" }]
    },
    { code: "HttpServerResponse.json({ \"_tag\": tag, requestId })", errors: [{ messageId: "tagged" }] }
  ]
})

new RuleTester().run("no-string-failure", noStringFailure, {
  valid: ["Effect.fail(new Missing({ reason: \"Gone\" }))", "Effect.die(cause)"],
  invalid: [
    { code: "Effect.fail(\"missing\")", errors: [{ messageId: "string" }] },
    { code: "Effect.die(`missing ${id}`)", errors: [{ messageId: "string" }] },
    { code: "Effect.fail(\"missing \" + id)", errors: [{ messageId: "string" }] },
    { code: "Effect.die(new Error(\"missing\"))", errors: [{ messageId: "string" }] }
  ]
})

new RuleTester().run("no-bare-try", noBareTry, {
  valid: ["Effect.tryPromise({ try: () => load(), catch: (cause) => new LoadError({ reason: \"Read\", cause }) })"],
  invalid: [
    { code: "Effect.try(() => JSON.parse(text))", errors: [{ messageId: "bare" }] },
    { code: "Effect.tryPromise(load)", errors: [{ messageId: "bare" }] },
    { code: "Effect.tryPromise({ try: () => load() })", errors: [{ messageId: "bare" }] }
  ]
})

new RuleTester().run("no-call-provide", noCallProvide, {
  valid: [
    "const run = program.pipe(Effect.provide(NodeServices.layer))",
    "const f = () => program.pipe(Effect.provide(services))",
    "export const layer = Layer.effect(Store, Effect.gen(function*() { return yield* make.pipe(Effect.provide(Db.layer)) }))",
    "export const bot = (origin) => webhook(origin).pipe(Layer.provide(Chat.layer))",
    "export const server = () => Layer.unwrap(Effect.gen(function*() { return api.pipe(Layer.provide(auth)) }))"
  ],
  invalid: [
    {
      code: "const f = (id) => read(id).pipe(Effect.provide(FetchHttpClient.layer))",
      errors: [{ messageId: "provide" }]
    },
    { code: "const f = (c) => read().pipe(Effect.provide(Store.layer(c)))", errors: [{ messageId: "provide" }] },
    {
      code: "const f = Effect.fn(function*() { yield* Layer.build(a.pipe(Layer.provide(b))) })",
      errors: [{ messageId: "provide" }]
    }
  ]
})

const config = [{ messageId: "config" }]

new RuleTester().run("no-scattered-config", noScatteredConfig, {
  valid: [
    { code: "const port = Config.Port(\"PORT\")", filename: "core/cache/src/CacheConfig.ts" },
    { code: "const port = Config.Port(\"PORT\")", filename: "apps/server/src/config/Ports.ts" },
    "export const layer = Layer.effect(Port, Effect.gen(function*() { return yield* Config.Port(\"PORT\") }))",
    { code: "class Port { static readonly layer = Layer.effect(Port, Config.Port(\"PORT\")) }", filename: "Port.ts" },
    "const port = (yield* Settings).port.pipe(Config.withDefault(80))"
  ],
  invalid: [
    { code: "const port = Config.Port(\"PORT\")", filename: "core/cache/src/Valkey.ts", errors: config },
    {
      code: "const f = Effect.fn(function*() { return yield* Config.schema(Schema.Int, `SIZE`) })",
      errors: config
    }
  ]
})

const state = [{ messageId: "state" }]

new RuleTester().run("no-module-state", noModuleState, {
  valid: [
    { code: "const retried: ReadonlySet<string> = new Set([\"GET\"])", filename: "Http.ts" },
    "// Weakly keyed, so an entry lives only as long as its operation.\nexport const compiled = new WeakMap()",
    "const f = () => { let count = 0; const seen = new Set(); return [count, seen] }",
    "const limit = 4"
  ],
  invalid: [
    { code: "let observing = false", errors: state },
    { code: "export const guards = new Map<string, Guard>()", filename: "Guards.ts", errors: state },
    { code: "// oxlint-disable-next-line no-console\nconst seen = new Set()", errors: state }
  ]
})

new RuleTester().run("require-die-reason", requireDieReason, {
  valid: [
    "// The schema encodes its own output, so a failure is a defect.\nencode(value).pipe(Effect.orDie)",
    "encode(value).pipe(Effect.orDie) // The schema encodes its own output."
  ],
  invalid: [
    { code: "encode(value).pipe(Effect.orDie)", errors: [{ messageId: "reason" }] },
    { code: "// A note.\n\nencode(value).pipe(Effect.orDie)", errors: [{ messageId: "reason" }] },
    {
      code: "// oxlint-disable-next-line no-console\nconsole.log(Effect.orDie(run))",
      errors: [{ messageId: "reason" }]
    }
  ]
})
