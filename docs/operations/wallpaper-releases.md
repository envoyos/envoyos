# Release wallpaper packs

Use **Release wallpapers** to update the artwork and audio for existing scenes without releasing EnvoyOS. Changes to a renderer still require a Home release.

## Prepare a release

1. Update the source assets in `apps/home/src/wallpapers/`. Increase `version` in [WallpaperPacks.ts](../../scripts/web/WallpaperPacks.ts). All offers share one wallpaper release number.
2. Run `pnpm wallpapers:build --record`. Review the changed sizes and hashes in `apps/home/src/wallpapers/catalog.json`. Commit that file with the source changes. The ZIPs stay in `apps/home/dist/wallpapers/`.
3. Run `pnpm wallpapers:build` to verify the catalog. Test each changed quality in Home.
4. After merge, run `gh workflow run wallpapers.yml --ref main`. The default dry run builds every pack and verifies the signature with a temporary key.

## Publish

Use the same Ed25519 key pair as the OS release. Set the repository variable `RELEASE_PUBLIC_KEY`, the `release` environment secret `RELEASE_SIGNING_KEY` and the repository variable `RELEASE_ENABLED=true`. The workflow needs write access to the `wallpaper-assets` branch. The repository must allow public reads for browser downloads.

Run `gh workflow run wallpapers.yml --ref main -f dry_run=false` and approve the release environment. The workflow signs the catalog and attaches it and the ZIPs to `wallpapers-<version>`. The OS latest release stays unchanged.

Home reads [signed.json](https://raw.githubusercontent.com/envoyos/envoyos/wallpaper-assets/signed.json) and the ZIPs from the same branch. Each ZIP filename is its SHA-256 digest. Keep older files so a client with an older catalog can still download its packs.

If the branch update fails after publication, rerun the same workflow run. It checks that every released file matches before retrying the branch update. To correct a published pack, release a higher version.
