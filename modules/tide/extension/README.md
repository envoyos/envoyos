# Tide browser extension

The extension captures activity while you browse X. It can display suggestions, check drafts, and help prepare a reply. You review and submit posts yourself.

## Load and pair

1. Run `pnpm --filter @envoyos/tide-extension build` at the repository root. In Chromium's extension settings, enable **Developer mode**, choose **Load unpacked**, and select `modules/tide/extension/dist`.
2. Copy the extension ID. Set `TIDE_EXTENSION_ORIGIN=chrome-extension://<id>` on the server. On a managed installation, use `env/tide.env` and apply the change with [personal-os](../../../docs/operations/installation.md).
3. In Tide, open **Settings**, then **Devices**. Choose **Pair the extension**. Name the browser. The code works once and expires in ten minutes.
4. Open the extension popup. Enter the API origin, such as `https://api.example.com`, and the code. Choose **Pair** and grant access to that host. The device receives `ingest`, `read`, and `ask` permissions. Read access covers the owner's other X accounts too.
5. Browse X and select **Upload now**. Check the last capture in Tide's extension settings. Reload the extension and refresh your X tabs after each rebuild.

Revoke a lost browser under **Devices**. Pair each browser separately. Queued records stay with their original connection.

## Control capture

**Pause** stops new captures. **Offline** also disables uploads and the overlay. Offline captures remain on the computer until you clear them. Under **Keep captures here**, choose a retention period for the local archive. Use **Download** in the options page to save a compressed file with one JSON record per line. Treat exports as private.

[The hook](src/page/Hook.ts) checks [operation rules](../x/src/Operations.ts) before reading a response. Direct messages, credentials, and payments are excluded. The [relay](src/relay.ts) records visible posts and interface activity. The background reads the signed-in account ID from X's `twid` cookie.

[The queue](src/background/Queue.ts) stores batches in IndexedDB and preserves their IDs across retries. If the queue exceeds 512 MB, the oldest records expire. For an upload failure, check the API address, device status, and pending count before clearing local records.

## Keep or export captures

Open extension options and choose **Offline** to keep captures on this computer without pairing or uploading. Offline mode keeps records until you clear them. When uploads are enabled, **Keep captures here** controls how long the local archive retains a copy.

Choose **Download** to export one account or all accounts for a time range. The [export](src/archive/Export.ts) writes compressed newline-delimited JSON. Each line holds one capture. Treat the archive as private and check the download before clearing local records.

## Use the overlay

- **Dots** identify posts with suggestions or matches. **Badges** show relationship details on profiles.
- **Ask** sends your question, account, and post ID to Tide. **Keep** saves a suggestion. **Use** attempts to insert it into the composer. Check the account before posting.
- **Check** sends draft text when you request a review. Review the [composer integration](src/overlay/Composer.ts) and [selectors](src/overlay/Selectors.ts) when X changes its interface.

Run `pnpm --filter @envoyos/tide-extension test --project unit` for capture and queue rules. Run `pnpm test:tide:browser` for Chromium checks of the extension and Tide controls.
