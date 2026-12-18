# Recover on a replacement host

Use a blank [Linux host](quick-install.md#choose-the-host), your portable Console recovery kit (`.envoyos`), its passphrase and the off-site repository that holds the backup. The kit contains keys and configuration. The repository holds the data. Keep the kit and passphrase separate. The original Console can be offline. The new host needs access to the signed release, images and repository.

## Prepare the host

1. Stop the old host and its workers. Disable automatic restarts at your provider. If you cannot reach the machine, isolate it through the provider first. The wizard relies on your confirmation and cannot stop another VPS.
2. Prepare DNS or your existing proxy for the replacement. Allow space for the restored databases and files. Use a fresh directory and a Docker host without the old project or volumes.
3. [Verify the installer](publishing.md#verify-the-first-download) for the release saved in the kit. Run it from a private terminal. For a fresh supported host without Docker, add `--install-docker` to both commands. To change the destination, add `--dir /absolute/unused/path` to both.

```sh
sh install.sh --recover --check
sh install.sh --recover
```

Keep that terminal open. For a remote machine, open a second terminal on your computer and forward the private port.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:28443:127.0.0.1:28443 user@replacement
```

Open the exact private link printed by the installer. Keep the port off the public internet. If the link expires before approval, run `envoyos recover-browser` from the empty installation directory for a new 15-minute link.

## Approve recovery

Choose your kit and enter its passphrase. Review the workspace address, release, backup time and apps. The wizard only lists points matching the kit. Changes after the selected point will be missing. If no point matches, check the repository and try the matching kit.

Enter a new owner username and password. Type the workspace address and confirm the old machine is offline. Approval restores the selected point. If an active managed app is present, the installer checks one signed app before verifying the new login. A server app gets a temporary read-only database login on an internal network. Its private health route must answer while Core is offline. For a static app the installer checks the public files. The installer then starts the replacement with apps stopped. Leave the installer running until it reports the outcome.

If startup fails after recovery, keep the old host offline. When the terminal confirms the replacement is on disk, check DNS, Docker and port availability, then run `envoyos start` in the installation directory. After an interrupted restore, inspect the directory and Docker volumes before retrying. Never overwrite the only recovered copy.

Sign in as the new owner. Check files, generate fresh recovery codes and add passkeys. Reconnect providers and repair apps individually in Console. Reconfigure off-site backups, save a fresh kit and verify a new backup before removing the old recovery material.

## Terminal alternative

Use the verified CLI from an empty directory. Keep the kit outside that directory. Select a full snapshot ID and confirm the original host is offline before running the second command.

```sh
envoyos recover-points --kit /secure/kit.envoyos
envoyos recover --kit /secure/kit.envoyos --snapshot "$id" --fenced
envoyos recover-owner
envoyos start
```

For a copy of the local archive volume, use its known snapshot ID and add `--archive /path/to/archive` to the second command. See [host recovery](host-recovery.md) for storage checks before starting services and [Dokploy](dokploy.md) for a Dokploy installation.
