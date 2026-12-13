import { isPrivatePage } from "@envoyos/tide-x/Pages"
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
  if (!unmount) return
  unmount()
  unmount = undefined

  // A new relay cannot reclaim the document-start channel. Leave unsent drafts intact.
  if (isPrivatePage(location.pathname)) return
  const refresh = document.createElement("button")
  refresh.type = "button"
  refresh.textContent = "Reload X to reconnect tide"
  refresh.style.cssText =
    "position:fixed;bottom:80px;left:50%;transform:translateX(-50%);z-index:2147483645;background:#1d9bf0;color:#fff;font:600 14px system-ui;padding:10px 16px;border-radius:24px;border:0;cursor:pointer"
  refresh.onclick = () => location.reload()
  document.body.append(refresh)
  const cleanup = window.setInterval(() => {
    if (refresh.isConnected && !isPrivatePage(location.pathname)) return
    refresh.remove()
    window.clearInterval(cleanup)
  }, 500)
}, 2000)
