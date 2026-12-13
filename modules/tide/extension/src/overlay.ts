import { mount } from "./overlay/Mount.tsx"
import { onSettingsChanged, readSettings, type Settings } from "./shared/Settings.ts"

let unmount: (() => void) | undefined
const configure = (settings: Settings) => {
  unmount?.()
  unmount = settings.offline || !settings.overlay.on || settings.token === null ? undefined : mount(settings.overlay)
}

onSettingsChanged(configure)
void readSettings().then(configure)

const contextCheck = window.setInterval(() => {
  if (chrome.runtime?.id) return

  window.clearInterval(contextCheck)
  unmount?.()
  unmount = undefined
}, 2000)
