# Update managed apps

Open **Console → Updates**. The platform and apps have separate approvals. On a CLI host, [schedule the platform release](host-health.md#schedule-the-platform-update) first if an app needs a newer version. Dokploy owners deploy the signed platform template through Dokploy. Recheck apps after a platform change.

## Choose a policy

Start with **Ask first**. The host checks every six hours by default. Choose 1, 6, 12 or 24 hours and set a one-hour daily maintenance window in a time zone such as `Asia/Kolkata`. The default window starts at 03:00 UTC. A job can finish after the hour. A skipped local hour waits until the next day.

| Policy                              | What the host may install without another approval        |
| ----------------------------------- | --------------------------------------------------------- |
| Ask first                           | Nothing. Review a release or approve the eligible batch.  |
| Keep current version                | Nothing. The app also stays out of bulk approvals.        |
| Automatic patches                   | Stable releases in the installed major and minor version. |
| Automatic stable releases           | Newer stable releases, including new major versions.      |
| Include beta releases automatically | Newer stable, release candidate and beta releases.        |

Set a different policy for each app as needed. Tide uses the public `envoyos/tide` repository when its publisher matches the catalog. For another publisher, supply a public GitHub repository as `owner/name`. For a private release, use **Applications → Import signed release**. The agent sends no repository credentials. A feed error leaves the app in place.

## Review and install

1. Choose **Check app updates**. Check the target version, notes and platform range. Resolve any missing permissions, settings or health issues. A new optional permission stays off unless you grant it.
2. Choose **Review** for an individual app. For a batch, check the count and choose **Install** or **Schedule**. A batch includes every eligible app, including apps set to ask first. Cancel the schedule before replacing it. Changing the policy clears the schedule.
3. The host checks the installation revision and grants again, pulls the signed image by digest and takes an [app recovery point](application-recovery.md). It upgrades one app at a time. A failed step stops the batch. Earlier successful updates stay installed. Check **Applications → Operation history**, the public route and the [host diagnostics](host-health.md) before retrying.
4. Save a fresh encrypted kit and matching cluster snapshot. Keep both off the host. Console can report when a kit was generated. Only the operator can confirm the off-host copy.

## Return to a previous release

A change to the schema range, database limits, settings, network access or required permissions needs review. If startup or the public health check fails before activation, the agent restores the last working release and its database point. A failed reinstall leaves the retained app offline.

After a successful update, choose **Review rollback** in **Updates** to inspect the previous signed release from the same publisher. The agent keeps that image locally until another release replaces it or you purge the app. Changing permissions alone keeps the rollback choice. Start a paused app before updating it.

A later rollback runs the previous release against current data. Its migration checks must pass. To undo data changes, use a matching [recovery point](application-recovery.md) and review the writes you would lose first.

## Publish a compatible app

Attach the signed `release.json` to a GitHub release tagged `v<version>`. The agent reads the latest 30 entries, skips drafts, and compares the signed version, app ID and publisher with the tag and installation. It checks the database schema range separately.

Authors can add inclusive platform bounds and plain release notes to `envoyos app sign` with `--platform 0.1.0-beta.2 --through 0.2.0 --notes "Adds a calendar view."`. Omit the upper bound if there is none. Without declared bounds, the host checks the existing API and schema requirements. The CLI checks managed app ranges before changing the platform. Keep the matching signed release files with the recovery kit.
