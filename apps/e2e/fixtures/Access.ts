/**
 * The owner's access changes under `/system/access`, called the way Console calls them.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { expect, type Page } from "@playwright/test"

import { origins } from "./Origins.ts"

/**
 * Sends one owner access request with the system session's CSRF proof and returns its JSON body. The page must hold
 * a Console session.
 *
 * @stability unstable
 * @category browser
 * @since 0.0.1
 */
export async function access(page: Page, method: "GET" | "POST", path: string, data?: object) {
  const session = await page.request.get(origins.api + "/system/session")
  expect(session.status(), "system session").toBe(200)
  const { csrf } = await session.json()
  const response = await page.request.fetch(origins.api + "/system/access" + path, {
    method,
    headers: { origin: origins.api, "x-csrf": csrf },
    ...(data === undefined ? {} : { data })
  })
  expect(response.status(), method + " " + path).toBe(200)

  return response.json()
}
