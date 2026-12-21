# Install EnvoyOS on Dokploy

Use a release that includes `dokploy.yaml`. This beta starts with an empty database. Keep an older deployment separate. Use a new Compose project with its own volumes. Never reuse another project's network, credentials or storage.

## Start a workspace

Owner setup requires a private secret by default. Run `docker compose exec -T agent node /opt/agent.mjs bootstrap` privately to issue it. `OWNER_SETUP_MODE=browser` lets the first visitor who completes setup claim the workspace for 10 minutes, so use it only on a private network. In browser mode, after the window closes, verify the routes and run `docker compose exec -T agent node /opt/agent.mjs setup --reopen` to open another.

1. Download `dokploy.yaml`, `checksums.txt` and `checksums.sig` from the same release. [Verify the publisher key](publishing.md#verify-the-first-download) independently. With that public key in `publisher.pem`, run the checks below.
2. Create a Compose project with the verified YAML. Set `OS_DOMAIN=example.org` to your permanent domain. Add `OS_HOME_SUBDOMAIN=home` to leave the apex free. Set `OS_NAME` to change the workspace name. Choose the [routing method](setup.md#choose-the-addresses) with `OS_ROUTING=explicit` (default) or `wildcard`. Leave optional providers unset.
3. Route HTTPS for Home (the apex or `home`), `api`, `console`, `share` and `mcp` to **edge on port 8080**. Preserve the Host header and streaming. Only edge needs the proxy network. Keep database ports private.
4. Deploy. The keys, provision and migrate jobs exit successfully. PostgreSQL, server, edge, agent and backup stay running. The agent requires the local Docker socket and has administrative access to this host. The first backup and restore drill can take several minutes.

```sh
openssl pkeyutl -verify -pubin -inkey publisher.pem -rawin -in checksums.txt -sigfile checksums.sig
grep -E '^[a-f0-9]{64}  dokploy\.yaml$' checksums.txt | sha256sum -c -
```

Run these commands in a private terminal in the deployed Compose directory with the same project name, configuration and environment. Check `docker compose ps` before continuing. Use the [first installation checklist](setup.md). Check HTTPS, then open Home or Console. Run bootstrap privately only for protected enrollment. Choose a username and password and store recovery codes offline. In **Console** open **Backups** and choose **Create kit**. Set a unique passphrase of at least 16 characters. Download the `.envoyos` file once within ten minutes. Save it outside the host and keep the passphrase separately. Choose **Verify saved kit** and select the downloaded file. Console checks it locally and the host confirms that it matches this installation. Creating a replacement cancels any pending download. Retain older kits with their matching backups.

The terminal kit command is an alternative. Save its entire encrypted block as `kit.age` offline. Store the passphrase separately.

```sh
docker compose exec -T agent node /opt/agent.mjs setup
# Protected setup only
docker compose exec -T agent node /opt/agent.mjs bootstrap
# Terminal kit only
docker compose run --rm --no-deps keys kit
```

Open Console → Overview → Setup checklist → Open setup guide. Check the address and the restore result. The kit holds database, vault and backup keys plus application agent state. Save a fresh kit after [managing apps in Console](applications.md#install-from-console). Keep the matching Compose release, environment, app directories, provider settings and external files separately. A missing key stops startup. Never delete volumes to fix a failed start.

## Backups and optional providers

Read [automatic backups](installation.md#automatic-backups) for retention, disk usage and S3 settings. Choose a dedicated backup bucket in Console → Services. Only the advanced direct writer requires environment variables. Run the following commands for an immediate snapshot and a restore test.

```sh
docker compose run --rm -T --no-deps backup backup now
docker compose run --rm -T --no-deps backup backup drill
```

Use `list` to inspect snapshots and `check` to read the whole repository. Only one operation can run at a time. For [Axiom](monitoring.md), enable `COMPOSE_PROFILES=axiom`, set `TELEMETRY_PROVIDER=axiom`, `TELEMETRY_ENDPOINT=http://collector:4318`, `AXIOM_DOMAIN`, `AXIOM_LOGS`, `AXIOM_METRICS` and `AXIOM_TRACES`. Supply separate ingest and read credentials as `AXIOM_TOKEN` and `AXIOM_READ_TOKEN`. The Compose runtime must support secrets from the environment.

## Rotate Core database passwords

Take a backup and save the matching kit first. Pause deployments. Stop the server and backup scheduler, leaving PostgreSQL running. Use the actual Compose project name in place of `workspace`.

```sh
project=workspace
docker compose stop server backup
docker compose run --rm -T --no-deps -v "${project}_socket:/var/run/postgresql:ro" keys rotate
docker compose up -d
```

If interrupted, rerun the rotation with PostgreSQL still running. Save a fresh kit and snapshot together. Rotation leaves vault keys, backup encryption and app passwords unchanged.

## Recover into an empty project

Use the matching template and project name on a blank host. Disconnect the old server and workers. Block public routes. Leave environment-managed integrations disabled. Keep the kit and original archive intact.

Set `project` to the actual Compose project name. Use the matching CLI in a private terminal to stream a Console kit directly into the importer. Never save the decrypted output.

```sh
project=workspace
envoyos kit-tar ./recovery.envoyos | docker compose run --rm -T --no-deps \
  -v "${project}_files:/restore-files" keys restore-browser-kit
```

For a terminal kit, use the following command instead.

```sh
docker compose run --rm --no-deps -v "${project}_files:/restore-files" -v "$PWD/kit.age:/kit.age:ro" keys restore-kit
```

Use `remote=1` for the Console-managed backup bucket. For a direct writer, supply the original backup settings and set `remote=0`. For a local archive, copy the repository into the new archive volume and set `remote=0`.

```sh
remote=1
docker compose run --rm -T --no-deps -e RECOVERY_REMOTE="$remote" backup backup points
```

Set `SNAPSHOT` to the full 64-character ID of a matching recovery point. Run each step only after the previous one succeeds. An interrupted restore needs a fresh empty target.

```sh
docker compose run --rm -T --no-deps -v "${project}_database:/restore" -v "${project}_files:/restore-files" \
  -e RECOVERY_REMOTE="$remote" -e RECOVERY_LOCAL=1 backup backup recover "$SNAPSHOT"
docker compose up -d --wait postgres
docker compose run --rm -T --no-deps agent test-recovery "$SNAPSHOT"
docker compose run --rm --no-deps migrate node apps/server/bundle/RecoverOwner.js --interactive "$SNAPSHOT"
docker compose run --rm -T --no-deps -v "${project}_socket:/var/run/postgresql:ro" \
  -v "${project}_files:/restore-files" keys finish-recovery
docker compose up -d --wait
```

The restore places covered files in local storage. The agent checks one active managed app when available. Owner enrollment revokes copied access. Finishing recovery clears managed provider settings. Verify the new login and file reads, generate recovery codes, reconnect providers and repair each app. Check worker jobs before routing traffic. Save a new kit and test a new backup. Restore externally managed apps and workers separately.
