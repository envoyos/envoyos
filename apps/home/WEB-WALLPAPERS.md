# Web wallpapers

Import a ZIP containing `index.html` to run a local HTML wallpaper. Include scripts, fonts, stylesheets and images in the archive. The player works offline.

Only install code you trust. The player runs scripts in a sandbox with an opaque origin. It has no Home cookie or storage access. The browser blocks external requests, forms, popups and WebRTC, and the player removes nested frames as soon as a script adds them. If a package tries to navigate away from the player, the browser blocks the request and Home turns the package off. Only a reinstall turns it back on. A script can still use CPU and memory. Keep private files and credentials out of the package.

## Create and preview

```sh
envoyos wallpaper create forest-rain
cd forest-rain
envoyos wallpaper dev
```

Open the URL the command prints. Stop the preview before packing.

```sh
envoyos wallpaper validate
envoyos wallpaper pack
envoyos wallpaper validate ../forest-rain.envoywall
```

Import `../forest-rain.envoywall` into Home. Use `--port` with `dev` to choose a port or `--output` with `pack` to choose a path.

## Add controls

Include `wallpaper.json` at the root to set the entry point and expose controls in Home. For example, save this beside `index.html`.

```json
{
  "schemaVersion": 1,
  "id": "forest-rain",
  "name": "Forest rain",
  "author": "Ari",
  "version": "1.0.0",
  "type": "web",
  "entry": "index.html",
  "settings": {
    "sky": { "type": "color", "label": "Sky", "default": "#285963" },
    "mist": { "type": "slider", "label": "Mist", "min": 0, "max": 100, "default": 35 }
  }
}
```

Optional `preview` and `poster` paths point to a PNG, JPEG, WebP or AVIF in the package. Home can show the poster if playback fails. Controls also support `toggle`, `select` with an `options` array, `text` and `image`. Set an image default to a local path or an empty string.

## Use the player API

The player supplies `@envoyos/wallpaper` at runtime through an import map. No package install is needed. Leave this import external if you use a bundler. Classic scripts can use `window.wallpaper`.

This `index.html` reads settings on the first draw and repaints when the user changes a control or theme.

```html
<!doctype html>
<script type="module">
  import { wallpaper } from "@envoyos/wallpaper"

  function draw() {
    const { sky, mist } = wallpaper.settings
    const fog = wallpaper.theme === "dark" ? "12 20 32" : "238 250 255"
    document.body.style.background = `linear-gradient(transparent, rgb(${fog} / ${mist}%)), ${sky}`
  }

  draw()
  wallpaper.onSettingsChange(draw)
  wallpaper.onThemeChange(draw)
</script>
```

- `wallpaper.settings` holds the current control values. Treat image control values as image sources. Use `wallpaper.asset("images/rain.png")` for packaged files referenced from JavaScript. Paths resolve from the HTML entry.
- `wallpaper.theme` is `"light"` or `"dark"`. The settings and theme callbacks receive the new value. Each subscription returns an unsubscribe function.
- `wallpaper.paused` reflects playback state. Use `wallpaper.onPause(fn)` and `wallpaper.onResume(fn)` to stop and restart your own timers. Draw an initial still for users who prefer reduced motion.
- Use `requestAnimationFrame` for animation. Its timestamp counts playing time in milliseconds and accounts for `wallpaper.speed`, where 100 is normal. The player caps callbacks at `wallpaper.fps` and pauses them when Home is hidden. It also drives CSS keyframes and inline SVG animations.

Use relative paths for script tags, static module imports, stylesheets and CSS `url()` references. Bundle dependencies locally. Use the player preview to test imports, motion and runtime errors. Archive validation checks the package structure without running scripts.
