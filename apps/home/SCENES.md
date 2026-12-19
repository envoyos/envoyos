# Home scenes

Start with Afterglow or open a saved scene in the editor. Choose **Add artwork** to bring in a PNG, JPEG, WebP or AVIF. New artwork sits above existing pictures and below the effects at the top of the stack. The first frame fills the artwork mask. Use transparent images for cutouts. Raise **Pan speed** to move artwork gently inside its mask.

Add rain, snow, fog, fireflies, clouds, light or water from the strip below the preview. Select a layer to change its color, opacity, motion or pointer parallax. The eye toggles visibility. The arrows move the selected layer forward or back.

Choose **Place layer** to drag the mask or resize it from a corner. You can also set its left edge, top edge, width and height with the sliders. Try an ellipse for a patch of light. Place the top of a water layer at the shoreline. It reflects the layers behind it.

Open **Scene colors** to set the background, tint strength and lighting. Local time fades to daylight from 06:00 to 07:00 and back to night from 17:00 to 18:00. Home theme follows the desktop. Cycle takes 90 seconds at normal speed. Reduced motion stops animation and parallax.

**Save scene** captures the preview as a poster and keeps the layers editable. The editor reserves 1 MiB of the 64 MiB package for the poster and metadata when adding artwork.

## Package format

Set the wallpaper manifest type to `scene` and its entry to `scene.json`. This example paints a landscape with a reflection.

```json
{
  "version": 1,
  "background": "#18223d",
  "tint": "#db83c3",
  "strength": 0,
  "lighting": "day",
  "layers": [
    {
      "kind": "hills",
      "color": "#dd7997",
      "visible": true,
      "x": 0,
      "y": 0,
      "width": 100,
      "height": 100,
      "mask": "rectangle",
      "opacity": 100,
      "speed": 100,
      "depth": 10
    },
    {
      "kind": "water",
      "color": "#121e5d",
      "visible": true,
      "x": 0,
      "y": 72,
      "width": 100,
      "height": 28,
      "mask": "rectangle",
      "opacity": 100,
      "speed": 100,
      "depth": 0
    }
  ]
}
```

Use one to sixteen layers, ordered back to front. Coordinates and dimensions are whole percentages of a 16:9 frame. Keep each rectangle or ellipse inside the frame. Speed ranges from 0 to 200 percent. Depth, opacity and tint strength range from 0 to 100 percent. For an `image` layer, include a `source` path relative to the package root. The [scene schema](../../packages/protocol/src/WallpaperScene.ts) lists every supported value.
