import { expect, type Page } from "@playwright/test"
import { randomUUID } from "node:crypto"

import { origins } from "./Origins.ts"

export async function workflowJourney(page: Page, guest: Page, csrf: string, admin: Record<string, string>) {
  const { request } = page
  const app = origins.api + "/alpha"
  const system = origins.api + "/system"
  const headers = { origin: origins.alpha, "x-envoyos-csrf": csrf }
  const submit = (resourceId: string, key: string) =>
    request.post(app + "/jobs/report.generate/run", { headers, data: { input: { resourceId }, key } })
  const key = randomUUID()
  const target = randomUUID()
  const accepted = await submit(target, key)
  expect(accepted.status()).toBe(200)
  const { id } = await accepted.json()

  expect((await (await submit(target, key)).json()).id).toBe(id)
  expect((await submit(randomUUID(), key)).status()).toBe(409)
  expect((await guest.request.get(system + "/runs/" + id)).status()).toBe(401)
  const status = async () => (await (await request.get(system + "/runs/" + id)).json()).status
  await expect.poll(status, { timeout: 12000 }).toBe("waiting_approval")
  const [pending] = await (await request.get(system + "/approvals")).json()
  expect(pending).toMatchObject({ run: id, target })
  const decide = (digest: string) =>
    request.post(system + "/approvals/" + pending.id + "/approve", { headers: admin, data: { digest } })
  expect((await decide("wrong")).status()).toBe(401)
  expect((await decide(pending.digest)).status()).toBe(200)
  expect((await decide(pending.digest)).status()).toBe(200)
  await expect.poll(status, { timeout: 10000 }).toBe("completed")
  const attempts = await (await request.get(system + "/runs/" + id + "/attempts")).json()
  expect(attempts.map((entry: { outcome: string }) => entry.outcome)).toEqual(["waiting_approval", "completed"])

  const schedules = await (await request.get(system + "/schedules")).json()
  expect(schedules).toContainEqual(expect.objectContaining({ job: "search.repair" }))
  const waiting = await request.post(app + "/jobs/demo.echo/run", {
    headers,
    data: { input: { message: "stop", wait: true }, key: randomUUID() }
  })
  const waitingUrl = system + "/runs/" + (await waiting.json()).id
  await expect.poll(async () => (await (await request.get(waitingUrl)).json()).status, { timeout: 10000 }).toBe(
    "waiting_signal"
  )
  const cancel = waitingUrl + "/cancel"
  const stopped = await request.post(cancel, { headers: admin })
  expect((await stopped.json()).status).toBe("cancelled")
}
