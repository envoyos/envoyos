# Home wallpapers

Open **Personalization → Wallpaper → Open wallpaper library**. Drop in a JPEG, PNG, WebP, AVIF, MP4, WebM, ZIP or `.envoywall` file. Select a thumbnail to preview it, then choose **Set wallpaper**. You can also [build a layered scene](SCENES.md) or [package an HTML animation](WEB-WALLPAPERS.md).

Use **Rotation** for a playlist, shuffle or a schedule. Schedule times follow the device clock. Before the first time of day, the last slot from yesterday still applies. Daily rotates through available wallpapers. Adaptive uses your dark wallpaper when the theme is dark.

## Built-in scenes

- **Alpine glow** looks across Lauterbrunnen toward Staubbach Falls. Paragliders bank over the village as cows graze above the brook. Toggle the waterfall, stream, paragliders, flag, cows, birds, breeze, butterflies and chimney smoke separately. Turn on sound for running water, cowbells and birdsong.
- **Kamakura crossing** looks downhill over Sagami Bay on a summer morning. Two alternating bell tones follow the flashing lights before the barriers lower. A local train passes every three minutes, changing direction each time. You can switch off the train, coastal traffic, boats, birds, breeze and sunlight separately. Raise the Music slider for an optional instrumental loop.
- **Orbital Dawn** follows sunrise over the Mediterranean. Toggle orbit, sunrise, clouds, lightning and starlight separately. Night lights come from [NASA Earth Observatory’s Black Marble](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/). The cloud layers use [NASA Worldview](https://worldview.earthdata.nasa.gov/) Terra MODIS imagery over the North Atlantic on June 3, 2024. The weather is simulated.
- **Gargantua** renders orbiting gas and a crescent moon with Three.js and WebGPU. Light bends around a non-rotating black hole. The disk follows a reference image. Its bright filaments move across the foreground and around the lensed arcs above and below the shadow. Toggle the disk, stars, glow and moon separately. Fill keeps the black hole near the upper right. Fit shows the entire scene.

Home paints the selected scene in a worker. Illustrated scenes render at up to 1920 × 1080. WebGPU scenes use the display’s pixel density up to 15360 × 8640 within GPU limits. Orbital Dawn loads more detailed maps on larger displays. Choose 15, 30 or 60 FPS in the library. The desktop pauses behind the library, in hidden tabs, with reduced motion or in low power mode. Without worker canvas support, Home shows stills. Orbital Dawn and Gargantua reduce resolution if playback falls behind. Both show a still in low power mode or without WebGPU.

## Sound

Turn on **Wallpaper sound** for the current tab. Reloading turns sound off. Music and effects play together on the desktop. They follow playback speed and pause with the wallpaper. The library preview stays silent. Videos play muted.

Select a local wallpaper, choose **Add sound**, then **Save audio**. Duplicate built-ins or synced wallpapers first. Choose a start time in seconds and play once, loop continuously or repeat at an interval. A repeat restarts the track even if the previous play hasn't finished. The master volume and temporary mix stay in this tab. Saved tracks travel with the package.

## Storage and sharing

Imports stay in this browser until the owner enables **Sync across devices**. Turning sync off keeps a local copy on this device and removes the server copy. Deleting a synced wallpaper removes it from all synced devices. Preview sessions have no server access.

**Duplicate** makes a local copy. **Export** saves a portable archive. **Share** uses the device share sheet where available. Check the contents before sharing. Packages can include personal images and sounds. Built-ins export as web wallpapers. They include the same canvas code and artwork as Home. Each receiving device must allow scripts before playback.

## Package format

Use a ZIP with at most 256 files and 64 MiB each for the archive and its total unpacked contents. Use relative paths from the package root. A web ZIP can start with just `index.html`. Other packages need `wallpaper.json`. Supported types are `image`, `video`, `dynamic`, `scene` and `web`.

This example changes images at local times. An optional `dark` image overrides the schedule in dark mode. Each file must be in the archive.

```json
{
  "schemaVersion": 1,
  "id": "river",
  "name": "River",
  "author": "Ari",
  "version": "1.0.0",
  "type": "dynamic",
  "entry": "morning.webp",
  "schedule": [
    { "at": "07:00", "entry": "morning.webp" },
    { "at": "18:00", "entry": "night.webp" }
  ],
  "soundtrack": [
    { "label": "Music", "entry": "music.mp3", "volume": 0.3, "at": 0, "loop": true },
    { "label": "Birds", "entry": "birds.wav", "volume": 0.5, "at": 12, "loop": false, "repeat": 32 }
  ]
}
```

Any package can include up to 12 tracks. Home accepts MP3, WAV, OGG, M4A, AAC and Opus when the browser can decode them. Volume ranges from 0 to 1. Start times range from 0 to 86,400 seconds. Set `repeat` between 0.25 and 86,400 seconds only when `loop` is false.
