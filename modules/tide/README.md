# Tide

Tide helps the envoyos owner track multiple X accounts, review posts and conversations, draft replies, plan posts and measure growth. The extension captures what X loads while you browse. You publish on X yourself.

## Run locally

- Run `pnpm preview:tide` from the workspace root and open [the preview](http://localhost:4005/?preview). Sample data and changes stay in the tab. Use `?preview=off` to leave. This mode is excluded from production builds.
- For real data, run `pnpm dev --valkey`, [enroll the owner](../../docs/identity.md) and open the printed Tide HTTPS host. Add the handles you track in Settings. The static router calls the API host directly under `/tide`.
- Run `pnpm build`. Load `modules/tide/extension/dist` as an unpacked Chromium extension. Set `ENVOYOS_TIDE_EXTENSION_ORIGIN` to `chrome-extension://` plus its exact ID in `.env.dev.local` and recreate the server. Create a pairing code in Tide and enter it with the API origin in the extension. Revoke lost devices in Tide.
- Use Console to issue a Tide MCP client with the minimum needed permissions. Save the token when shown. Use the existing envoyos MCP endpoint.

## Operations

The server runs the API, workers and scheduler. Apply the shared Drizzle migrations. Keep the private storage location available and include its `products/tide/` prefix in backups alongside PostgreSQL. Captures and media use product objects outside the managed file catalogue and count toward the app storage limit. Signed uploads reserve space and use temporary keys. Confirmation checks the bytes and writes a separate copy so a reused URL cannot change the approved image. Allow the exact Tide web origin for signed GET, HEAD and PUT requests with Content-Type in the storage CORS policy.

For Dokploy, stage the contents of `dist/products/tide` in `/srv/envoyos/products/tide` on the edge host. Publish hashed assets before replacing the index and retain older assets for open tabs. Route `tide.envoyos.xyz` to the edge. The release fixture command only rehearses fixture sites. Keep API, static bundle and extension revisions together.

Use the optional server file `/run/envoyos/tide.env` in production. Keep secrets out of the browser build.

- Set a stable random `ENVOYOS_TIDE_AUDIT_IP_SALT` for consistent audit hashes across restarts. Set `ENVOYOS_TIDE_TRUSTED_PROXY_HOPS` to the trusted proxy count. It defaults to one.
- AI starts off. Connect Anthropic, OpenAI or Google Gemini in the console. Assign priced profiles to Tide’s drafting and classification roles. Both need structured output. Drafting also needs tools, streaming and vision. Existing `tide-draft` and `tide-small` profiles remain fallbacks. Tide resolves the active profiles for each turn. Set spending limits before enabling `ENVOYOS_TIDE_AI_ENABLED=true`. Tide also applies daily and monthly defaults of USD 8 and 150 through `ENVOYOS_TIDE_AI_DAILY_USD` and `ENVOYOS_TIDE_AI_MONTHLY_USD`.
- Telegram is optional. Configure both `ENVOYOS_TELEGRAM_BOT_TOKEN` and `ENVOYOS_TELEGRAM_BOT_USERNAME` and link the bot from Tide. Development polls and production uses [authenticated webhooks](../../docs/notifications.md#telegram).
- Set `ENVOYOS_TIDE_SCHEDULES_ENABLED=false` to pause periodic sweeps. To stop Tide, include `tide` in `ENVOYOS_DISABLED` across roles and remove its static host. Preserve the database and object prefix.

## Verify

Run `pnpm check`, `pnpm test:database`, `pnpm test:tide`, `pnpm test:tide:browser` and `pnpm build`. The platform browser suite also exercises owner login, device pairing, capture processing and revocation against the disposable stack.
