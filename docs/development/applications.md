# Application lifecycle

Run `pnpm envoyos create app studio --preview` from the workspace root. The preview lists every file and registry edit. Omit `--preview` to write them. The default app owns its styles. Use `--system` to start with the system kit or `--headless` to skip React and Vite entirely.

After creating an app, run `pnpm install` and `pnpm dev`. Open the app on its registered HTTPS host. Run `pnpm envoyos dev studio` to rebuild the frontend. Restart the server after changing registrations. Inspect what a paired terminal can see with `pnpm envoyos apps inspect studio --json`.

## Browser boundary

- Create one runtime per router and grant through `@envoyos/react/Runtime`. Mount its boundary around protected content. Replace it when the principal, app or grant revision changes.
- Define each query once. Preload the same input the screen reads through `useAtomValue`. Pass resource revisions to `invalidate`. Repeated revisions do not trigger another fetch.
- Call `useLive` inside the boundary with the app's authorized resource. Refresh authoritative reads on a refresh hint. The hook discards the protected tree after a revocation event. If the stream closes without that event, it checks the session for lost access or a changed principal. Keep local drafts on transient failures.
- Use `useChoice` for account selection. Display the target, environment, expiry and scopes. Call `confirm()` immediately before submitting. Never fall back to another account.
- Give each upload a checkpoint slot unique to its principal, application and destination. Pause retains the selected file. Retry resumes the transfer. Cancel requests removal of the unfinished upload.

## Registration and recovery

The generator publishes the registry after writing new files. If it stops, compare the listed files with your changes. Inspect any pending registry before retrying. Existing files are never overwritten. Keep local notes under the module's research directory.

Widget, command, job and integration descriptors declare capabilities. Bind the implementation and permissions separately. Removing a registration removes discovery. It does not delete stored records or revoke provider grants.
