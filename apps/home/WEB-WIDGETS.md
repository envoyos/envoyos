# Web widgets

Build a widget with HTML, CSS and JavaScript. To try the [Daylight clock](examples/daylight), run this from the repository root.

```sh
cd apps/home/examples/daylight
zip -q "$HOME/Downloads/daylight.zip" widget.json index.html app.js style.css
```

Open the widget gallery, select **Web widgets** and choose **Import ZIP**. Review the package before you choose **Install and add**. Click the clock to switch time formats. Use widget settings to save a format for each copy. The location label uses the device clock in every case.

Home stores the package in this browser under your Home profile. Export downloads the original ZIP. Your settings and layout stay separate. Removing a package also removes its widgets from the desktop.

## Packaging

Start with `index.html` and bundle the files it uses. Keep paths relative. Home accepts one enclosing directory. Each ZIP can contain up to 64 entries and must fit within 4 MiB both compressed and unpacked. The library holds up to 16 packages.

Include [widget.json](examples/daylight/widget.json) to supply a name, author, version and controls. Set `schemaVersion` to `1`. Optional fields include `description` (160 characters), `entry` (defaults to `index.html`) and `settings`. Keep the manifest within 16 KiB.

Each of up to 32 settings needs a `type`, a `label` and a `default`. Choose `text`, `toggle`, `color` (hex RGB), `select` (with `options`) or `slider` (with `min`, `max` and optional `step`).

## Runtime

Use `window.widget` or import the default export of `@envoyos/widget` in a module. Read `settings`, `theme` (light or dark), `size` (grid dimensions such as `2x1`) and `paused` at startup. Subscribe with `onSettingsChange`, `onThemeChange`, `onResize`, `onPause` and `onResume`. Each returns an unsubscribe function. Use `widget.asset(path)` for bundled files loaded by JavaScript. Use CSS to fit the available pixels.

Home limits animation frames to 24 fps and pauses animation for reduced motion. Pause your own timers when asked. Hidden widgets can unload and lose temporary state. Gallery previews run no package code.

Install code from trusted sources only. Home runs each widget in a sandbox with an opaque origin. It blocks network requests, forms, popups, WebRTC and nested frames. If a widget tries to navigate its frame, the browser blocks the request and Home turns the widget off. Only a reinstall turns it back on. Widgets can read their own settings and anything you enter into them. Keep secrets out of both. The browser provides no hard CPU or memory limit per widget.
