/**
 * The way from the new recovery codes to the rest of the setup, without a page load in between.
 * @stability unstable
 * @since 0.0.1
 */

// The address changes the page through the router. A reload then opens the setup again, and Back never returns to the
// used account form.
const open = () => history.replaceState(null, "", "/setup")

// Resolves once another setup window than the current one shows its step. A slow server gets the picture back after
// three seconds, and the window then loads in view.
const shown = () =>
  new Promise<void>((resolve) => {
    const before = document.querySelector("[data-setup]")
    const done = () => {
      observer.disconnect()
      clearTimeout(limit)
      resolve()
    }
    const observer = new MutationObserver(() => {
      const next = document.querySelector("[data-setup]")
      if (next && next !== before && !next.querySelector("[data-setup-loading]")) done()
    })
    const limit = setTimeout(done, 3000)

    observer.observe(document.body, { childList: true, subtree: true })
  })

/**
 * Open the setup's own page. The picture of the current one stays up until the new window is ready, so the setup
 * looks like one window. A browser without view transitions swaps them as they load.
 * @stability unstable
 * @category routing
 * @since 0.0.1
 */
export const enterSetup = () => {
  if (!("startViewTransition" in document)) return open()

  document.startViewTransition(() => {
    const ready = shown()
    open()

    return ready
  })
}
