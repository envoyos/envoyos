import { assert, it } from "@effect/vitest"
import { applicationEvents, register } from "@envoyos/events/Events"

it("keeps versions distinct and rejects ambiguous event routes at startup", () => {
  const definition = { name: "example.saved", resource: "example", version: 1, subscribers: ["search"] }
  const next = { ...definition, version: 2 }
  const registered = register([definition, next], ["search"])
  assert.strictEqual(registered.get("example.saved@1"), definition)
  assert.strictEqual(registered.get("example.saved@2"), next)
  assert.throws(() => register([definition, definition], ["search"]), /Invalid event/)
  assert.throws(() => register([definition], ["search", "search"]), /Duplicate/)
  assert.throws(() => register([definition], ["live"]), /Invalid event/)
})

it("keeps application events in their own namespace", () => {
  const event = { name: "studio.page.saved", resource: "page", version: 1, search: true }
  assert.deepStrictEqual(applicationEvents([{ id: "studio", events: [event] }]), [{ ...event, app: "studio" }])
  assert.throws(() => applicationEvents([{ id: "other", events: [event] }]), /Invalid event owner/)
})
