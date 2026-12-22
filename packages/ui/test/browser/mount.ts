// Gives each test's tree its own host and takes every host back out after the test, so assertions that read
// `document` never see an earlier test's tree.
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"

const mounted: Array<{ readonly host: HTMLElement; readonly root: Root }> = []

/** Appends `host` to the page and returns its React root. Pair with `afterEach(unmountAll)`. */
export const mount = (host: HTMLElement): Root => {
  document.body.append(host)
  const root = createRoot(host)
  mounted.push({ host, root })
  return root
}

/** Unmounts every root `mount` made and removes its host. */
export const unmountAll = () =>
  act(() => {
    for (const { host, root } of mounted.splice(0)) {
      root.unmount()
      host.remove()
    }
  })
