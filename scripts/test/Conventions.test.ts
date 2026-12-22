import { assert, it } from "@effect/vitest"

import { compareBaseline, inspectConventions, shrinkBaseline } from "../ci/Conventions.ts"

const moduleDoc = "/**\n * Purpose.\n * @stability unstable\n * @since 0.0.1\n */\n"
const exportDoc = "/**\n * Value.\n * @stability unstable\n * @category models\n * @since 0.0.1\n */\n"

it("reports missing module docs, incomplete export docs and missing import group lines", () => {
  const violations = inspectConventions(
    new Map([
      ["a/Missing.ts", "export {}\n"],
      [
        "a/Category.ts",
        moduleDoc + "/**\n * Value.\n * @stability unstable\n * @since 0.0.1\n */\nexport const a = 1\n"
      ],
      ["a/List.ts", moduleDoc + "const a = 1\n\nexport { a }\n"],
      ["a/Groups.ts", moduleDoc + "import { x } from \"effect\"\nimport { y } from \"./y.ts\"\n\nx(y)\n"],
      ["a/After.ts", moduleDoc + "import { x } from \"effect\"\nx()\n"]
    ])
  )

  assert.deepStrictEqual(violations.map(({ rule, file, line }) => [rule, file, line]), [
    ["tsdoc-module", "a/Missing.ts", 1],
    ["tsdoc-export", "a/Category.ts", 11],
    ["tsdoc-export", "a/List.ts", 6],
    ["import-groups", "a/Groups.ts", 7],
    ["import-groups", "a/After.ts", 6]
  ])
})

it("reports inline programs that reach outside their functions", () => {
  const program = "export function run(src: string) {\n  return import(src)\n}\n"
  const violations = inspectConventions(
    new Map([
      [
        "a/inline/Value.ts",
        moduleDoc + "import { x } from \"./x.ts\"\n\n" + exportDoc + "export function run() {\n  x()\n}\n"
      ],
      ["a/inline/Dynamic.ts", moduleDoc + exportDoc + program]
    ])
  )

  assert.deepStrictEqual(violations.map(({ rule, file }) => [rule, file]), [
    ["inline-program", "a/inline/Value.ts"],
    ["inline-program", "a/inline/Dynamic.ts"]
  ])
})

it("reports display formatting outside the shared formatter and middle dots in interface copy", () => {
  const formatted = moduleDoc +
    "const a = (at: Date, n: number) => at.toLocaleTimeString() + n.toLocaleString() + Date.prototype.toString\n" +
    "const b = new Intl.NumberFormat()\nconst c = new Intl.ListFormat()\n"
  const dotted = moduleDoc + "const d = [\"Text · Tools\", \"a \\u00b7 b\", \"&middot;\", \"Done • 3\"]\n"
  const violations = inspectConventions(
    new Map([
      ["apps/console/src/Row.tsx", formatted],
      ["packages/ui/src/format.ts", formatted],
      ["apps/server/src/Report.ts", formatted],
      ["apps/home/src/Label.tsx", dotted],
      ["scripts/Label.ts", dotted]
    ])
  )

  assert.deepStrictEqual(violations.map(({ rule, file, line }) => [rule, file, line]), [
    ["local-formatter", "apps/console/src/Row.tsx", 6],
    ["local-formatter", "apps/console/src/Row.tsx", 6],
    ["local-formatter", "apps/console/src/Row.tsx", 7],
    ["middle-dot", "apps/home/src/Label.tsx", 6],
    ["middle-dot", "apps/home/src/Label.tsx", 6],
    ["middle-dot", "apps/home/src/Label.tsx", 6],
    ["middle-dot", "apps/home/src/Label.tsx", 6]
  ])
})

it("accepts documented, internal, overloaded and re-exported declarations", () => {
  const violations = inspectConventions(
    new Map([
      [
        "a/Clean.ts",
        moduleDoc +
        "import { x } from \"effect\"\n\nimport { y } from \"./y.ts\"\n\n" +
        exportDoc + "export const a = x\n\n" +
        "/** @internal */\nexport const b = y\n\n" +
        exportDoc + "export function f(a: string): string\nexport function f(a: unknown) {\n  return a\n}\n\n" +
        "export * from \"./z.ts\"\nexport { c } from \"./c.ts\"\nexport { y }\n\n" +
        exportDoc + "const rule = 1\n\nexport default rule\n"
      ]
    ])
  )

  assert.deepStrictEqual(violations, [])
})

it("adds counts above the baseline and new files, and reports a smaller count as stale", () => {
  const violations = [
    { rule: "tsdoc-module", file: "a/New.ts", line: 1 },
    { rule: "tsdoc-export", file: "a/Grown.ts", line: 3 },
    { rule: "tsdoc-export", file: "a/Grown.ts", line: 9 },
    { rule: "tsdoc-export", file: "a/Fixed.ts", line: 4 }
  ] as const
  const baseline = { "tsdoc-export": { "a/Grown.ts": 1, "a/Fixed.ts": 3, "a/Gone.ts": 2 } }

  const { added, stale } = compareBaseline(violations, baseline)

  assert.deepStrictEqual(added.map(({ file, line }) => file + ":" + line), [
    "a/New.ts:1",
    "a/Grown.ts:3",
    "a/Grown.ts:9"
  ])
  assert.deepStrictEqual(stale, [
    { rule: "tsdoc-export", file: "a/Fixed.ts", allowed: 3, found: 1 },
    { rule: "tsdoc-export", file: "a/Gone.ts", allowed: 2, found: 0 }
  ])
  assert.deepStrictEqual(shrinkBaseline(violations, baseline), { "tsdoc-export": { "a/Fixed.ts": 1, "a/Grown.ts": 1 } })
})
