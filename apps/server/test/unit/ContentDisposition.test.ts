/**
 * Tests that download filenames stay inside safe ASCII and UTF-8 header values.
 */
import { assert, it } from "@effect/vitest"
import { contentDisposition } from "@envoyos/storage/ContentDisposition"

it("keeps a hostile filename inside one quoted ASCII value and one encoded UTF-8 value", () => {
  const value = contentDisposition("attachment", "a\"; filename*=UTF-8''x.exe\r\n.txt")
  const [kind, ...parameters] = value.split("; ")

  assert.strictEqual(kind, "attachment")
  assert.deepStrictEqual(parameters.map((parameter) => parameter.split("=")[0]), ["filename", "filename*"])
  assert.notMatch(value, /[\r\n]/)
  assert.match(parameters[0], /^filename="[^"]*"$/)
  assert.match(parameters[1], /^filename\*=UTF-8''[A-Za-z0-9%._~!-]*$/)
})

it("keeps the exact UTF-8 name beside a readable ASCII fallback", () => {
  assert.strictEqual(
    contentDisposition("inline", "résumé (1).pdf"),
    "inline; filename=\"r_sum_ _1_.pdf\"; filename*=UTF-8''r%C3%A9sum%C3%A9%20%281%29.pdf"
  )
  assert.strictEqual(
    contentDisposition("attachment", ""),
    "attachment; filename=\"download\"; filename*=UTF-8''download"
  )
  assert.isTrue(contentDisposition("attachment", "a\uD800").endsWith("''a%EF%BF%BD"))
})
