# Home artwork

Home includes three [illustrated scenes](src/features/home/scenes). The picker uses a small rendered frame of each scene.

- **Alpine glow** uses an AI-generated pixel landscape. SVG sprites animate the flock, chimney smoke, pine branches, lake highlights, jumping trout and cabin light. The sun sets behind the ridge and rises again over a 118-second cycle.
- **Moss garden** is an original SVG illustration. Koi swim under a bridge as maple leaves fall across the pond. The waterfall, bamboo spout, ripples and light have separate controls.
- **Far orbit** is an original SVG illustration. A moon passes in front of and behind the gas giant as the cloud bands turn. Ice particles orbit in the rings, meteors break apart and a survey craft crosses the valley toward the relay.

Each scene uses a 1600 × 900 view box. Its entry in [the gallery](src/features/home/model/gallery.ts) sets the crop focus and lists the motion controls. Use seconds for animation durations and offsets. Give each moving element a resting pose for when its layer is disabled.
