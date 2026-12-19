# Share

Share opens links on the recipient's host. It shows the file, document, or upload destination the owner shared. Open a named invitation with **Sign in**, then return to the original tab to open the item.

A fixed document stays on the published version. A live document follows the owner’s edits. If the owner allows comments, **Send comment** sends your words with the version you reviewed. An edit can interrupt a submission. Check the new text and image previews before sending again.

Share checks access when you return to the tab and every 30 seconds while it stays visible. If a check fails, **Retry access check** reuses your current session. Closing or leaving the page clears the preview. Opening the original link again can count as another use. Revoking access cannot recall a downloaded copy.

Run `pnpm preview:share` at the repository root. Open the [sample link](http://localhost:4003/?preview) to exercise the recipient view without a real share.

[share.ts](src/features/share/share.ts) reads the link fragment and redeems it through the same origin. Keep the fragment out of telemetry and screenshots. The edge serves the static build in `dist/web`. The [sharing service](../../core/sharing/README.md) checks grants on the server.

## Review a recipient journey

1. Open the sample link in a new tab. Check the item name and available actions before opening a preview.
2. Open the [sample collection](http://localhost:4003/?preview=collection) or [choose a file](http://localhost:4003/?preview=drop). In preview, downloads use sample text. Uploads and comments stay in the browser. Try **Pause upload** and **Resume upload** at phone width.
3. On a disposable HTTPS installation, issue a real link and open it in a separate browser profile. Verify the allowed action, revoke the grant, and retry in a fresh session.

## Resume a transfer

If the server no longer recognizes a saved upload, **Discard unfinished upload** clears the local checkpoint. This does not free a server reservation immediately.

Drag one file onto the upload area or choose **browse files**. Check its name and size, then choose **Send file**. Keep the tab open. Pause during transfer, then resume with the same file. Discard releases the unfinished upload. Closing a tab, clearing site storage or losing the grant can prevent resumption. Wait for **File sent** before closing the page.

If a read fails after opening a link, choose **Retry preview**. Share repeats the read with the current grant. Redeeming the original link again can use another allowance.

## Diagnose a link

When the site opens without its item, check whether the sender copied the complete URL including the fragment. When redemption returns HTML, inspect the [edge configuration](../../infrastructure/portable/Caddyfile) for a static fallback catching the API request. Share only the response status and request ID when reporting a failure.
