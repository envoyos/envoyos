/**
 * Rebuild the search index through the owner's system API until the rebuild completes.
 */
import { type APIRequestContext, expect } from "@playwright/test"

import { origins } from "./Origins.ts"

/**
 * Run rebuild steps until the index reports `complete`, and return that final report. Another write may advance the
 * index during a rebuild and answer 409. A conflict leaves the cursor resumable, so the next step continues it.
 */
export async function rebuildIndex(request: APIRequestContext, csrf: string) {
  let report: { readonly phase: string; readonly failed: number } | undefined

  await expect.poll(async () => {
    const response = await request.post(origins.api + "/system/search/rebuild", {
      headers: { origin: origins.api, "x-csrf": csrf },
      data: { steps: 20 }
    })
    if (response.status() === 409) return "busy"

    expect(response.status()).toBe(200)
    report = await response.json()
    return report!.phase
  }).toBe("complete")

  return report!
}
