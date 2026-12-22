/// <reference types="node" />
import { assert, it } from "@effect/vitest"
import { globSync, readFileSync } from "node:fs"
import { parseSync } from "vite"

const root = new URL("../../", import.meta.url)

interface Node {
  readonly type: string
  readonly start: number
  readonly [key: string]: unknown
}

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string"

const isLiteral = (node: Node | undefined) =>
  node?.type === "Literal" || node?.type === "StringLiteral" || node?.type === "TemplateLiteral"

// A `code` attribute that holds a literal is a hand-typed snippet; one that holds an identifier is an example's source.
function literalSnippets(file: string, source: string): Array<string> {
  const found: Array<string> = []

  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit)
    if (!isNode(value)) return

    if (value.type === "JSXAttribute" && isNode(value.name) && value.name.name === "code") {
      const literal = isNode(value.value) && value.value.type === "JSXExpressionContainer"
        ? isLiteral(value.value.expression as Node)
        : isLiteral(value.value as Node)
      if (literal) found.push(file + ":" + (source.slice(0, value.start).split("\n").length))
    }

    for (const child of Object.values(value)) visit(child)
  }

  visit(parseSync(file, source).program)

  return found
}

it("every preview snippet comes from an example module", () => {
  const pages = globSync("pages/*/*.tsx", { cwd: root }).toSorted()
  const snippets = pages.flatMap((page) => literalSnippets(page, readFileSync(new URL(page, root), "utf8")))

  assert.deepStrictEqual(snippets, [])
})
