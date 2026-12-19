# Check a change

Start in the repository root. The first three commands require no Docker services.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm build
```

`pnpm check` includes `pnpm conventions`, which counts missing module and export TSDoc and missing blank lines around import groups in non-test source. Each file may have at most the count in `scripts/ci/conventions.baseline.json`. A new break fails the check. A fix also fails until you run `pnpm conventions --update`, which only lowers counts, and commit the smaller baseline with it.

Run `pnpm test:consumer` with Docker to verify the [standalone starter](standalone.md) against isolated package archives. CI runs it in a separate job.

Run `pnpm test:database` and `pnpm db:rehearse` with Docker. Follow [CI](../../.github/workflows/ci.yml) for the disposable Chromium setup. It uses Valkey, a fresh owner bootstrap secret and a loopback model to test private links, recovery, event permissions, live updates, model spending and agent execution. Keep this stack separate from an enrolled workspace.

Pull requests, merge groups and pushes to main run the checks on Ubuntu. A new commit cancels the older run for that pull request. CI also validates host scripts, Compose definitions and the compiled CLI.

Only pushes to main can save the pnpm store. Every run can restore it. The key covers the runner OS and architecture, Node, pnpm, workspace manifests, lockfile, pnpm settings and patches. CI regenerates every build and test result from the checked out source.

## Measure the baseline

Run `node --conditions=workspace-source scripts/bin.ts ci-timings` with GitHub CLI authenticated against this repository. Set `GH_REPO=owner/name` to override the remote. The CI performance workflow runs this command each Monday at 04:27 UTC. You can also dispatch it manually.

The command reads up to 150 successful main pushes. Inspect the revision range, runner labels, store cache state and elapsed seconds. The wall time covers workflow start through completion. Job wait starts at job creation. Setup includes checkout and dependency installation. Work excludes post-job cleanup. The last job to finish identifies where to investigate first.

Keep the median below 60 seconds and p95 below 120 seconds. The separate performance workflow fails at either limit. No successful runs means there is no baseline. A GitHub API error fails the measurement.

## Check a proposed speedup

1. Compare at least five similar successful runs per revision on the same runner class. Separate cold and warm stores. Record the sample size, median and spread.
2. Check wait and setup before profiling work. Change one cause at a time. For cache changes compare the artifacts from cold and warm builds of the same commit.
3. Verify the same checks run. Never hide failures with retries, quarantine, ignored steps or extra timeouts. If selecting PR tests later, run the full suite when configuration, dependencies, fixtures or generated inputs change. Keep the full main and merge queue checks.

CI parses the deployment recipes, the private telemetry overlays and the independent uptime stack without secrets. These checks cover Compose structure. Live credentials, resource headroom and off-host alerts require a separate rehearsal.

The Compose check covers the backup-enabled project, retention job and isolated recovery profiles. Run `sh infrastructure/backup/postgres/rehearse.sh` on a Docker host for the encrypted archive outage and point-in-time restore drill. The separate [joint recovery rehearsal](../operations/recovery.md#rehearse-on-another-machine) needs the independent reader credentials.

The database suite limits concurrent test files to four or the available CPU count, whichever is lower. A global setup starts one PostgreSQL cluster per worker and migrates it once. Each file then gets a fresh `workspace` database cloned from that template, and storage files also get a fresh object store. A killed run leaves `envoyos-test-<pid>-<n>` Compose projects behind; the next run removes them. Tests retain their normal timeouts.
