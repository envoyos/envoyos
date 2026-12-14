import { assert, it } from "@effect/vitest"
import { inspectImports } from "../Imports.ts"

it("rejects forbidden imports through re-exports, relative paths and deferred imports", () => {
  const problems = inspectImports(
    new Map([
      ["packages/react/src/Owner.ts", "export * from \"@envoyos/client\""],
      ["packages/ui/src/Theme.ts", "import \"@envoyos/client\""],
      ["packages/sdk/src/Api.ts", "import type { User } from \"@envoyos/database/User\""],
      ["packages/runtime/src/Session.ts", "export * from \"../../protocol/src/Operator.ts\""],
      ["apps/share/src/client.ts", "import \"node:crypto\""],
      ["packages/telemetry-browser/src/Report.ts", "import 'node:fs'"],
      ["packages/telemetry-browser/src/Trace.ts", "import '@envoyos/worker/Task'"],
      ["apps/home/src/Shell.ts", "import '@envoyos/cli/Main'"],
      ["core/a/src/A.ts", "export * from \"../../../apps/home/src/App.ts\""],
      ["modules/a/web/src/App.ts", "import(\"@envoyos/database\")"],
      ["modules/b/server/src/B.ts", "import \"../../../a/server/src/A.ts\""],
      ["fixtures/apps/alpha/main.ts", "import \"@envoyos/client/Client\"; import \"@envoyos/database\""],
      ["fixtures/apps/Request.ts", "import \"../../apps/server/src/main.ts\""],
      ["apps/home/src/Worker.ts", "import \"../../worker/src/Main.ts\""],
      ["apps/home/src/Schema.ts", "import { Schema as Short } from \"effect\"; import * as E from \"effect/Effect\""],
      ["apps/home/src/Page.ts", "import \"@envoyos/client\""]
    ]),
    new Map([
      ["@envoyos/database", "core/database"],
      ["@envoyos/client", "packages/client"],
      ["@envoyos/cli", "apps/cli"],
      ["@envoyos/worker", "apps/worker"]
    ])
  )
  assert.deepStrictEqual(problems.map((p) => p.split(": ")[0]), [
    "packages/react/src/Owner.ts imports @envoyos/client",
    "packages/ui/src/Theme.ts imports @envoyos/client",
    "packages/sdk/src/Api.ts imports @envoyos/database/User",
    "packages/runtime/src/Session.ts imports ../../protocol/src/Operator.ts",
    "apps/share/src/client.ts imports node:crypto",
    "packages/telemetry-browser/src/Report.ts imports node:fs",
    "packages/telemetry-browser/src/Trace.ts imports @envoyos/worker/Task",
    "apps/home/src/Shell.ts imports @envoyos/cli/Main",
    "core/a/src/A.ts imports ../../../apps/home/src/App.ts",
    "modules/a/web/src/App.ts imports @envoyos/database",
    "modules/b/server/src/B.ts imports ../../../a/server/src/A.ts",
    "fixtures/apps/alpha/main.ts imports @envoyos/database",
    "fixtures/apps/Request.ts imports ../../apps/server/src/main.ts",
    "apps/home/src/Worker.ts imports ../../worker/src/Main.ts",
    "apps/home/src/Schema.ts imports Schema as Short",
    "apps/home/src/Schema.ts imports Effect as E"
  ])
})

it("reports runtime cycles but accepts type-only references", () => {
  const problems = inspectImports(
    new Map([
      ["a.ts", "import \"./b.ts\"; import \"./c.ts\""],
      ["b.ts", "export * from \"./a.ts\""],
      ["c.ts", "import type { A } from \"./a.ts\""]
    ]),
    new Map()
  )
  assert.deepStrictEqual(problems, ["Import cycle: a.ts -> b.ts -> a.ts"])
})
