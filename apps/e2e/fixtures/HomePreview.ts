/**
 * Helpers for Home preview journeys.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Page } from "@playwright/test"

/**
 * Opens Home's desktop window `id` (`gallery`, `wallpapers` or `launcher`) on every load of `page`, as a reviewer who
 * left it open would find it. Home restores open windows from session storage.
 *
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export async function openOnLoad(page: Page, id: "gallery" | "wallpapers" | "launcher") {
  await page.addInitScript((window) => sessionStorage.setItem("home.preview.windows", window), id)
}
