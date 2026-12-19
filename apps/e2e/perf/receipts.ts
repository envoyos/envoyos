import { NodeServices } from "@effect/platform-node"
import { expect } from "@playwright/test"
import { Effect } from "effect"
import assert from "node:assert/strict"

import { launch, origin, requireFixture, sql as query } from "./fixture.ts"
import { loadSettings } from "./Settings.ts"

const fixture = await loadSettings.pipe(
  Effect.flatMap(requireFixture),
  Effect.provide(NodeServices.layer),
  Effect.runPromise
)
const sql = (db: string, q: string) => query(fixture, db, q)

const id = sql("workspace", "SELECT id FROM workflows.runs WHERE job='sample.rebuild'")
assert.match(id, /^[a-f0-9-]{36}$/)
const db = sql("workspace", "SELECT 'app_'||replace(id::text,'-','') FROM core.installations WHERE slug='receipts'")
assert.match(db, /^app_[a-f0-9]{32}$/)
const status = () => sql("workspace", "SELECT status FROM workflows.runs WHERE id='" + id + "'")
const verify = () => {
  assert.equal(sql(db, "SELECT count(*) FROM documents"), "1")
  assert.equal(sql(db, "SELECT attempts,run_id FROM job_outbox"), "2|" + id)
  assert.equal(sql(db, "SELECT activity FROM observations ORDER BY activity"), "first\nsecond\nsend")
}

await expect.poll(status, { timeout: 120000 }).toBe("reconciling")
verify()
const browser = await launch(fixture)
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, storageState: fixture.dir + "/session.json" })
  const page = await context.newPage()
  await page.goto(origin("console") + "/runs/" + id)
  const name = "Mark delivered"
  await page.getByRole("button", { name }).click({ timeout: 10000 })
  const dialog = page.getByRole("dialog").or(page.getByRole("alertdialog")).last()
  await dialog.getByRole("button", { name }).click({ timeout: 5000 })
  await expect.poll(status, { timeout: 20000 }).toBe("completed")
  verify()
  assert.equal(sql("workspace", "SELECT output->>'text' FROM workflows.runs WHERE id='" + id + "'"), "recovered")
  process.stdout.write("One document, two delivery attempts, one run, two batches and one confirmed send.\n")
} finally {
  await browser.close()
}
