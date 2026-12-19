# Review a restored installation

Follow the [restore procedure](recovery.md#restore-for-real) on a new, isolated volume. Keep the original cluster offline. Use an empty cache namespace and block provider traffic and public routes.

Restrict the recovery terminal and migrator credentials to the operator. Recovery commands check the restore marker before changing a database.

## Verify the quarantine

Quarantine locks the installation row and moves it from `sealed` to `quarantined` in the same transaction that revokes access and fences unfinished work. A retry in that phase returns the saved result. If a check fails, keep the installation isolated.

- The old password, passkeys, recovery codes, sessions and authorization challenges are invalid. The owner keeps the same record ID. Issue a new bootstrap secret privately on the restored server and choose a new username and password. Store the new recovery codes offline. Check `ownerEnrolled` and test sign-in before cutover.
- Devices, machine grants, MCP clients, guest access and invitations remain revoked. Pair trusted devices again. Issue fresh invitations after reviewing recipients.
- Shares lose their secrets and listing permissions. Reports lose publication status. Review each resource before issuing a new link.
- Schedules and syncs are paused. Agent definitions are inactive and interrupted runs are cancelled. Inspect missed-run policies in the [scheduling guide](../execution/scheduling.md) before resuming.
- Every vault record is suspended. That covers the `agent`, `ai`, `api-client`, `approval`, `integrations`, `memory`, `notifications`, `program`, `sync`, `tool-flow`, `tool-input` and `webhooks` services and each app's own keys. Resume a reviewed record with `vault-resume`, as in [key rotation](../platform/identity.md#recover-and-rotate-keys). Resume an `api-client` record before reconnecting its OAuth account. `program` and `tool-input` records expire after 30 minutes and 24 hours, so a fresh run usually replaces them.
- Notification channels and webhook endpoints are disabled. Rotate signing keys, revalidate destinations and check provider receipts before allowing delivery. Replace restored AI keys. Reconcile unresolved charges against the provider ledger.

## Check accounts and receipts

After object verification, the installation enters `restored`. Review connections and workflow outcomes during this phase. The review report lists up to 100 held workflows and 100 accounts, with total counts. Refresh it after each batch.

Review each account against the provider's current authorizations. Only a previously active account with an eligible credential can resume. Selection reactivates that credential alone. Recreate bindings and grants explicitly. Leave revoked accounts disconnected. If a credential was changed or its status is uncertain, reconnect with a new credential.

For each workflow, compare the run ID and stored submission key with independent evidence. Supply a short, non-secret evidence reference. History stores its digest. Keep the original proof in the private recovery record.

| Provider evidence                    | Decision      | Effect                                                         |
| ------------------------------------ | ------------- | -------------------------------------------------------------- |
| Receipt confirms acceptance          | `accepted`    | Completes the run without sending again                        |
| Provider confirms no action occurred | `absent`      | Rechecks authority and queues a fresh generation when eligible |
| Missing, ambiguous or conflicting    | Leave on hold | Ordinary signals and automatic retries cannot release the run  |

After an `absent` decision, an eligible `image.checksum` run returns to `waiting_capacity`. Pair and authorize a worker before the original deadline to resume it.

A timeout alone cannot establish absence. Expired or unauthorized work and partially approved report publication stay held. Repeating a decision with identical evidence returns the saved result while the run remains at that decision. Resolve known outcomes before release. Confirm the remaining held count if you need to promote with unresolved work. Offline review closes at release. Those workflows stay inert.

## Restore external delivery

Review [subscriber state](../execution/events.md) and outstanding delivery IDs. Quarantine pauses the inbox and webhook subscribers. Search and live projections can rebuild after startup. Use the approved capacity for each reviewed subscriber. For example, after verifying the destination and backlog, run these commands from the configured operator environment.

```sh
pnpm events resume inbox --capacity 4 --reason "Reviewed restored notification policy"
pnpm events resume webhooks --capacity 4 --reason "Reviewed destination keys and receipts"
```

Resuming a subscriber leaves old unknown deliveries on hold. Verify a new fixture delivery once before admitting user traffic. Store the recovery report and the first successful post-restore backup independently.
