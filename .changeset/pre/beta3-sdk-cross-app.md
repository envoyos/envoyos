---
"@envoyos/sdk": minor
---

Apps can now work with each other. The owner grants each link at install, and Core checks it on every call.

- **Provide operations.** `Operations.make` declares an operation and its job from one pair of schemas. Add `job` to `jobs` and `provided` to `provides`. Each operation names its `audiences` (`apps`, `mcp`, `agents`, `automations`, `home`), its `risk`, and optionally `approval: "always"`, a `resource` and `deprecated` with a `replacement`. A published `name@version` keeps its shape: publish a new version instead. `Operations.current` picks the newest version an audience sees.
- **Use operations.** List each provider in `uses` by manifest id, with the `operations` you call. A call is an `Operations.AppCall` (`call`, `inspect` or `cancel`) and answers an `AppCallReply` with a `status` such as `waiting_approval` or `succeeded`.
- **Typed clients.** `envoyos app contract` generates a provider's contract. `Contracts.client` binds it to an `apps.call` channel, so each call encodes its input and decodes its output. `Contracts.fake` and `Contracts.simulate` answer calls in tests and previews without Core.
- **References.** `Resource.format` and `Resource.parse` read and write the `envoyos://<app>/<kind>/<id>` form. Resolve up to 50 references with `References.ResolveRequest`, which answers `ok`, `missing`, `denied` or `unavailable` for each. Serve your frontend through the `References.references` group. A provider declares `resolve` on a resource and answers `References.ResolveQuery` at `/envoyos/resolve`.
- **Search and backlinks.** `Search.Query` searches the kinds another app granted you (`Search.Scope`) and returns `Search.Hits`. A projection can carry `links`, and `links.read` with `Search.BacklinkQuery` pages the records that link to yours.
- **Events.** Subscribe in `uses[].events` with one of your jobs, which receives an `Operations.EventDelivery`. Read missed events with `events.read`, `Operations.EventQuery` and `Operations.EventPage`.
- **Intents.** Declare `handles` (`Intents.Handler`) to open, edit, share or capture another app's records, text or files. Send an `Intents.IntentRequest` with `intents.create` and send the owner to the returned `url`, where Home lets them pick an app. A share or capture handler's job receives an `Intents.Delivery`.
- **Files.** `storage.objects.handoff` with `Storage.Handoff` gives a file to another app and returns a `Storage.HandoffToken`.
- **Live widgets.** A `desktop` widget of kind `live` (`Widgets.Definition`) lays out blocks and gets fresh values and actions from operations offered to `home`.
