import { expect, type Page } from "@playwright/test"
import { randomUUID } from "node:crypto"

import { origins } from "./Origins.ts"

export async function workflowJourney(page: Page, guest: Page, csrf: string, admin: Record<string, string>) {
  const { request } = page
  const app = origins.api + "/alpha"
  const system = origins.api + "/system"
  const headers = { origin: origins.alpha, "x-csrf": csrf }
  const catalogue = system + "/integrations/operations"

  expect((await guest.request.get(catalogue)).status()).toBe(403)
  expect(await (await request.get(app + "/integrations")).json()).toEqual([])
  expect(await (await request.get(catalogue + "?q=calendar")).json()).toContainEqual(
    expect.objectContaining({ name: "google.calendar.events.create", approval: true })
  )

  const description = await request.get(catalogue + "/google.calendar.events.list")

  expect(await description.json()).toMatchObject({ input: expect.any(Object), output: expect.any(Object) })

  const submit = (resourceId: string, key: string) =>
    request.post(app + "/jobs/report.generate/run", { headers, data: { input: { resourceId }, key } })
  const key = randomUUID()
  const target = randomUUID()
  const accepted = await submit(target, key)
  expect(accepted.status()).toBe(200)
  const { id } = await accepted.json()

  expect((await (await submit(target, key)).json()).id).toBe(id)
  expect((await submit(randomUUID(), key)).status()).toBe(409)
  expect((await guest.request.get(system + "/runs/" + id)).status()).toBe(403)
  const status = async () => (await (await request.get(system + "/runs/" + id)).json()).status
  await expect.poll(status, { timeout: 12000 }).toBe("waiting_approval")
  const [pending] = await (await request.get(system + "/approvals")).json()
  expect(pending).toMatchObject({ run: id, target })

  const inbox = system + "/notifications"
  const approvals = async () => (await (await request.get(inbox + "?category=approval")).json()).items

  expect((await guest.request.get(inbox)).status()).toBe(403)

  await expect.poll(approvals, { timeout: 12000 }).toContainEqual(
    expect.objectContaining({ content: expect.objectContaining({ resource: { type: "approval", id: pending.id } }) })
  )

  const alert = (await approvals()).find((item: { content: { resource: { id: string } } }) =>
    item.content.resource.id === pending.id
  )
  const observer = await page.context().newPage()

  try {
    await observer.goto(origins.api + "/docs", { waitUntil: "domcontentloaded" })

    await observer.evaluate((itemId: string) => {
      const stream = new EventSource("/system/live?resource=notification")

      stream.onmessage = async (event) => {
        const message = JSON.parse(event.data)

        if (!message.refresh && message.id !== itemId) return

        const response = await fetch("/system/notifications/unread")
        const { count } = await response.json()

        document.body.dataset.unread = String(count)
      }
    }, alert.id)

    const count = (await (await request.get(inbox + "/unread")).json()).count
    const badge = observer.locator("body")

    await expect(badge).toHaveAttribute("data-unread", String(count))

    const read = () => request.post(inbox + "/" + alert.id + "/read", { headers: admin })

    expect(await (await read()).json()).toEqual({ count: 1 })
    expect(await (await read()).json()).toEqual({ count: 0 })

    await expect(badge).toHaveAttribute("data-unread", String(count - 1), { timeout: 12000 })
  } finally {
    await observer.close()
  }

  const decide = (digest: string) =>
    request.post(system + "/approvals/" + pending.id + "/approve", { headers: admin, data: { digest } })
  expect((await decide("wrong")).status()).toBe(403)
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
