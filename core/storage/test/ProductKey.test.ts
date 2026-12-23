/**
 * The one product-key rule that the S3, local and product object paths share.
 */
import { assert, it } from "@effect/vitest"

import { localFileKey } from "../src/provider/LocalFiles.ts"
import { productKey } from "../src/provider/ProductObjects.ts"

it.each([
  ["products/tasks/cover.v2.png", true],
  ["products/tasks/a/b-c_d", true],
  ["products/tasks//a", false],
  ["products/tasks/a/", false],
  ["products/tasks/../notes/a", false],
  ["products/tasks/./a", false],
  ["products/tasks/a b", false],
  ["objects/tasks/a.png", false]
])("productKey(%s) is %s, on every provider", (key, expected) => {
  assert.strictEqual(productKey(key), expected)
  assert.strictEqual(localFileKey(key), expected)
})
