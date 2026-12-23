---
"@envoyos/cli": minor
---

Host commands cover setup, scheduled updates, off-site backups and disaster recovery.

- `install` sets up and deploys a fresh installation in one step. `init` gains `--https` and `--https-apps` for managed public certificates on ports 80 and 443, `--routing explicit|wildcard`, `--home-subdomain` to serve Home on `home.<domain>`, and `--browser-setup` to let the first visitor create the owner account.
- `setup` checks the HTTPS routes and prints the owner checklist. `setup --reopen` lets the first visitor claim an unowned workspace for 10 minutes.
- `update schedule <version> --hour <0-23> --zone <IANA zone>` approves a version for automatic update in a daily hour, and `update cancel <version>` withdraws it.
- `archive now`, `list`, `check` and `drill` send, list, check and test-restore off-site snapshots. `archive export <slug>` and `archive verify <slug>` write and check one app's data as an age-encrypted archive. `archive recover <snapshot>` restores Core from a snapshot into a new database volume, and `archive restore-files` publishes the file copies again after a kit recovery.
- `kit` encrypts the installation's secrets and host state for offline recovery. `recover --kit <file> --snapshot <id> --fenced` rebuilds a lost host in an empty directory, `recover-points --kit <file>` lists what a Console kit can restore, `recover-browser` runs the same rebuild as a local browser wizard, `recover-owner` enrolls the replacement owner, and `kit-tar` streams a Console kit to an isolated recovery job.
- `volumes list` shows Core database volumes, and `volumes prune` removes retired ones after a later backup or 7 days.
- `unlock --force` removes a host lock a crashed command left behind. A busy host now names the process that holds the lock.
