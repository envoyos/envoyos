# @envoyos/tide-extension

While you browse X, tide saves the feeds, posts, profiles, searches, notifications and analytics X already loaded.
It also tracks which posts you saw. You can ask about a post or check a draft inside X. Only you post, reply,
like, follow or send messages.

## Build and load

Run `pnpm --filter @envoyos/tide-extension build` at the workspace root.

- **Chrome or Helium.** Open `chrome://extensions` or `helium://extensions`. Turn on Developer mode, choose
  **Load unpacked** and pick `modules/tide/extension/dist`. After a rebuild, reload the extension and then your X tabs.
- **Orion on iPhone.** Zip the contents of `modules/tide/extension/dist` with `manifest.json` at the root of the ZIP.
  Save it to **On My iPhone** in Files. In Orion, open **Extensions**, tap **+**, choose **Install from file**
  and select that ZIP. Enable the extension for x.com. Open x.com in Orion or add it to the Home Screen from Orion.
  The native X app runs no extension.

## Pair a browser

1. In tide, open **Settings → Devices → Pair the extension**. Name this browser. The eight-character code works
   once and expires in ten minutes.
2. Open the extension popup or its options. Enter tide's server address and the code, then press **Pair**.
   Grant access to that server. Pair each browser separately. The device gets `ingest`, `read` and `ask`.
   The read scope covers your tide account, including your other X accounts.
3. Browse X. Watch the counters in the popup, then press **Upload now** and check **Settings → Extension**
   in tide for the last capture. Reload X and reopen the popup to check the pairing persisted.

Use the workspace API origin, normally `https://api.example.com`. Pair again after the device grant expires.

**Pair again** changes the connection. Captures already queued stay with their original connection. Revoke a
lost browser in **Settings → Devices**.

## tide in X

The popup has a main switch and four individual switches. **Pause** stops capture. **Offline** also removes
the overlay and stops uploads.

- **Dots** mark posts with an open suggestion or a match. Hover for the account and angle. With Ask enabled,
  press the dot to ask about that post.
- **Ask** adds a drop beside each post’s bookmark. When there is no bookmark, look at the end of the action row. If the extension reloads, save any draft before choosing **Reload X to reconnect tide**.
  If the connection fails, use **Try again**. After reloading the unpacked extension, refresh open X tabs.
  The panel reads account photos, the post and the latest chat for that account and post from tide.
  Reopen the drop to continue. **New chat** starts over. Find older chats in **Ask tide → From X**.
  For replies, tide follows up to 12 captured ancestors. A missing parent can leave gaps.
  Choose the account, then ask a question. The background attempts
  an upload first. It sends the post ID, account and your question to tide. **Keep** saves an angle on Home.
  **Edit** lets you change the text before keeping or using it. **Use** also keeps the angle and tries to fill
  X's new reply or quote composer. For other formats or if X refuses the insertion, paste the copied text.
  Check the account and draft in X before you press Post. Escape closes the panel.
- **Check** reads your draft only when you press **Check with tide**. It sends the text and account to
  `/tide/ask/check` and shows up to four notes. Dismiss a note to hide it.
- **Badges** show circles, reply rules and how long someone has waited, on profiles and hover cards.

The overlay sends visible post IDs and handles to `/tide/overlay`. It skips private pages and the messages
drawer. Its controls live in closed shadow roots. Keep X selectors in `src/overlay/Selectors.ts` and the shared
post readers in `src/shared/PostDom.ts`. Only the Check click may read composer text. Use must never click
a submit button. The lint rule blocks imports of capture readers into the overlay.

## What it captures, and never

- The same operation rules apply to desktop paths under `x.com/i/api` and mobile requests on `api.x.com`
  and `api.twitter.com`.
- The hook (`src/page/Hook.ts`, in X's page) wraps `fetch` and `XMLHttpRequest` and copies a response only when its
  operation is one `@envoyos/tide-x/Operations` parses or keeps, the same list the server applies; it decides before opening
  any body. Request headers, where cookies and tokens live, are never read. Direct messages, X's chat, tokens,
  settings, sign-in and payments are refused by that list. A response too large to keep (16 M characters) is recorded
  without its body, with its length, so tide knows what it missed.
- An operation of X's API that tide doesn't read is reported once per page as an `unknown` record: its name, method,
  status, declared size (`content-length`), X's query id, the names of its variables (never their values) and the
  page's path (never its query). Never its body, never an operation the list refuses, and nothing at all on a private
  page (messages, chat, settings, sign-in, verification, payments: `@envoyos/tide-x/Pages`). That is how an operation X renamed
  shows up in **Settings → Extension**. The popup warns only when the parser cannot read an item.
- Every record carries the extension's version and the record's version (`RECORD_VERSION`); a response carries X's
  query id and the request's path; a batch carries the browser's clock when sent, so tide can correct a clock that
  is off. The popup warns when today's responses held something it couldn't read, or pages tide reads made requests it
  doesn't know.
- The relay (`src/relay.ts`, the extension's isolated world) records posts on screen (half visible for 500 ms),
  clicks with the post and menu they were on, shortcuts, videos, and focus. Never on messages or settings pages, never
  what is typed, never what is copied (only a link X's "Copy link" writes).
- The background reads X's `twid` cookie, which holds only the signed-in account's id, to stamp each record.
- The hook and the relay talk over a private `MessagePort` the relay hands over before X's scripts run, so the page
  can't send records through it.

## Uploading

Records wait in IndexedDB (`src/background/Queue.ts`) until a sync: every 30 seconds, when 2 MB are queued, or from
the popup. A batch holds up to 5000 records or 16 MB of JSON, is gzipped and sent to `POST /tide/ingest`; its id is
fixed once formed, so a retry is stored once. A failed upload is tried again after 30 seconds, doubling to 30 minutes.
If tide refuses the token, pair again. Past 512 MB queued (tide away for days) the oldest
records go, counted in the popup.

## Offline, keeping and downloading

Every capture is counted (`src/background/Tally.ts`, read with `@envoyos/tide-x` in the background, never in X's tab) and,
for the time chosen under **Keep captures here** (off, 1, 7 or 30 days), kept on this computer
(`src/archive/Archive.ts`, IndexedDB `tide-archive`), whether or not it uploaded. **Offline** uploads nothing, not
even the token check, and keeps every capture until **Clear**; no token is needed.

**Download** (options page; the popup's download button opens it) saves the last hour, today, everything kept or a
custom range, for one account or all, as `tide-capture-<from>-<to>.ndjson.gz`: one record per line, gzipped.

## Layout

| Path                             | Holds                                                                 |
| -------------------------------- | --------------------------------------------------------------------- |
| `manifest.ts`                    | The manifest, written by the build with package.json's version        |
| `src/hook.ts`                    | The hook's entry (MAIN world, document_start)                         |
| `src/relay.ts`                   | The relay's entry (isolated world, document_start)                    |
| `src/overlay.ts`, `src/overlay/` | tide in X, in the isolated world at document idle                     |
| `src/capture/`                   | Which requests are read, and how a response becomes a record (pure)   |
| `src/page/`                      | The hook, the channel, posts on screen and interface events           |
| `src/background/`                | The service worker: recorder, tally, queue, batches and retries, tide |
| `src/archive/`                   | Captures kept on this computer, and their download as `.ndjson.gz`    |
| `src/popup/`, `src/options/`     | The popup and the options page (React, `@envoyos/tide-ui`)            |
| `src/shared/`                    | Settings, status, counts, messages and wording the parts share        |

## Tests

```sh
pnpm --filter @envoyos/tide-extension test --project unit            # the pure rules, in Node
pnpm --filter @envoyos/tide-extension test --project browser    # the hook, overlay and IndexedDB in Chromium
```

The browser project uses Playwright's Chromium (`npx playwright install chromium` once, if it isn't installed).
