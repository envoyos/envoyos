# Browser defaults

Set these optional values in the installation environment. Recreate the edge and server with the same settings. Each page receives the public settings at startup. Keep credentials out of them.

For example, open Console on the last six hours of warnings and errors, and pause wallpaper animation by default.

```dotenv
CONSOLE_DEFAULT_TIME_RANGE=6h
CONSOLE_DEFAULT_LOG_LEVEL=warning
HOME_DEFAULT_WALLPAPER_MOTION=false
```

## Home

Saved desktop preferences take precedence. Device settings can also reduce motion.

| Variable                      | Default | Values                         |
| ----------------------------- | ------- | ------------------------------ |
| HOME_DEFAULT_WALLPAPER        | alpine  | alpine, garden, orbit, horizon |
| HOME_DEFAULT_WALLPAPER_MODE   | fixed   | fixed, daily, adaptive         |
| HOME_DEFAULT_WALLPAPER_MOTION | true    | true, false                    |
| HOME_DEFAULT_DOCK_POSITION    | bottom  | bottom, left, right            |
| HOME_DEFAULT_DOCK_AUTO_HIDE   | false   | true, false                    |
| HOME_DEFAULT_ICON_SIZE        | medium  | small, medium, large           |
| HOME_DEFAULT_SHORTCUTS        | true    | true, false                    |
| HOME_DEFAULT_WIDGETS          | true    | true, false                    |

The `garden` setting selects Kamakura crossing. The `orbit` setting selects Orbital Dawn. The `horizon` setting selects Gargantua. Daily mode rotates available wallpapers by calendar day. Adaptive mode uses Orbital Dawn in dark mode until the owner chooses another wallpaper. See [installation](installation.md) for app names, artwork and sign-in branding.

### Wallpaper storage

Home keeps imported wallpapers on the device until the owner syncs them. Preview and guest sessions cannot sync. Each synced ZIP can contain up to 64 MiB and counts against the owner's `system` storage quota. Backups include these private objects. Removing a synced package frees its quota but leaves earlier backups intact.

## Console

| Variable                   | Default | Values                    |
| -------------------------- | ------- | ------------------------- |
| CONSOLE_DEFAULT_SIDEBAR    | open    | open, closed              |
| CONSOLE_DEFAULT_TIME_RANGE | 1h      | 5m, 15m, 1h, 6h, 24h      |
| CONSOLE_DEFAULT_LOG_LEVEL  | all     | all, info, warning, error |

A saved sidebar preference or explicit URL filter wins. Set `?level=all` to clear the minimum severity. Links to a specific trace or log record skip the default severity. This setting only filters the Console view. It does not change log collection, storage or export.

## Share

| Variable                 | Default | Effect                                                                                     |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------ |
| SHARE_INVITATION_HINT    | true    | Set false to hide the email sign-in hint.                                                  |
| SHARE_TEXT_PREVIEW_BYTES | 65536   | Maximum plain text file size for inline previews, up to 1048576 bytes. Zero disables them. |
| SHARE_REQUEST_TIMEOUT_MS | 15000   | Allow 1000 to 120000 ms for redemption and access requests.                                |
| SHARE_PREVIEW_TIMEOUT_MS | 20000   | Allow 1000 to 120000 ms for text files and collection listings.                            |

The server still enforces grants and upload limits. The browser handles media playback and file downloads separately.
