---
"@envoyos/react": minor
---

Grant queries, mutations and live streams share one HTTP client, and a preview can feed the same live code.

- **Breaking:** `session` is gone from `@envoyos/react/Runtime`. Call `session` from `@envoyos/sdk/Client` and provide an `HttpClient`.
- **Breaking:** `useLive` moved from `@envoyos/react/Runtime` to `@envoyos/react/Live`.
- **Breaking:** `subscribe` from `@envoyos/react/Live` needs an `HttpClient` for its session recheck. Mount the stream through the new `httpRuntime` from `@envoyos/react/Runtime`, which builds the fetch client once per registry. `useLive` already does.
- `liveSourceAtom` and `LiveSource` in `@envoyos/react/Live` set where live messages come from. A preview puts its simulated stream there, and the code that reads the stream stays the same.
- A live stream no longer forces a refresh every 30 seconds. The server sends one after registration, after each reconnect and after any gap. A session recheck that answers 403 now ends access, as 401 does.
- `createRuntime` takes optional `initialValues`, to seed atoms the launch already read so their first mount makes no request.
- `@envoyos/react/Runtime` re-exports `useAtomMount` and `useAtomSet`, and adds `launchMark`, which marks a launch stage once per navigation.
- `readInstallation` in `@envoyos/react/Branding` decodes the embedded installation text. Malformed text is reported through `reportError` and read as missing, so the page still boots. Without installation data, `origins` keep the page's scheme and include a `uikit` origin.
- The update from `usePreference` returns a `Result`. In JSON mode, text that is not JSON leaves the stored value unchanged and fails with the `SchemaError` instead of throwing.
- `replica` from `@envoyos/react/Sync` reads paged pulls. Its `pull` transport receives a `Pull` with an optional `page` and must send it on. A reset replaces the local documents only after its last page. The replica now keeps one record per document and queued edit in `envoyos.sync` version 2, and opening it drops a beta.2 replica, including edits still queued there. The `State` type is exported.
- The `effect` and `@effect/atom-react` peers accept any `4.2` patch from `4.2.1`.

Affected: `@envoyos/react/Runtime#session`, `@envoyos/react/Runtime#useLive`, `@envoyos/react/Live#subscribe`, `@envoyos/react/Runtime#createRuntime`, `@envoyos/react/Preferences#usePreference`, `@envoyos/react/Sync#replica`.
