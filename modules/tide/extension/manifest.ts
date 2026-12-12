// The extension's manifest (MV3), written to `dist/manifest.json` by the build with the version from package.json.

// mobile.x.com: X's mobile web on a phone (Orion on iPhone), which mostly redirects to x.com.
const X = ["https://x.com/*", "https://twitter.com/*", "https://mobile.x.com/*"]

export const manifest = (version: string) => ({
  manifest_version: 3,
  name: "tide",
  version,
  description:
    "Keeps what you see and do on X for tide. It reads what X already loaded, and never posts, likes or follows.",
  // `cookies` reads X's `twid` cookie only: the id of the account signed in. `alarms` wakes the uploader.
  permissions: ["storage", "unlimitedStorage", "cookies", "alarms"],
  host_permissions: X,
  // tide's own address is asked for when it is set in the popup or options, including a laptop on the phone’s local network.
  optional_host_permissions: ["http://*/*", "https://*/*"],
  // A classic script, not a module: built as one file, so browsers without module service workers (Orion) run it.
  background: { service_worker: "background.js" },
  content_scripts: [
    { matches: X, js: ["hook.js"], run_at: "document_start", world: "MAIN" },
    { matches: X, js: ["relay.js"], run_at: "document_start" },
    { matches: X, js: ["overlay.js"], run_at: "document_idle" }
  ],
  action: {
    default_popup: "popup.html",
    default_title: "tide",
    default_icon: { 16: "icon-16.png", 32: "icon-32.png" }
  },
  options_ui: { page: "options.html", open_in_tab: true },
  icons: { 16: "icon-16.png", 32: "icon-32.png", 48: "icon-48.png", 128: "icon-128.png" }
})
