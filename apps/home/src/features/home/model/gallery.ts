import aurora from "../../../wallpapers/aurora.webp"
import blueHour from "../../../wallpapers/blue-hour.webp"
import canopy from "../../../wallpapers/canopy.webp"
import copper from "../../../wallpapers/copper.webp"
import current from "../../../wallpapers/current.webp"
import emberLake from "../../../wallpapers/ember-lake.webp"
import firstSnow from "../../../wallpapers/first-snow.webp"
import goldenGate from "../../../wallpapers/golden-gate.webp"
import graphite from "../../../wallpapers/graphite.webp"
import iris from "../../../wallpapers/iris.webp"
import alpineGlow from "../../../wallpapers/lake.png"
import midnight from "../../../wallpapers/midnight.svg"
import nightTrain from "../../../wallpapers/night-train.webp"
import orbit from "../../../wallpapers/orbit.webp"
import outrun from "../../../wallpapers/outrun.webp"
import pacific from "../../../wallpapers/pacific.webp"
import peony from "../../../wallpapers/peony.webp"
import venus from "../../../wallpapers/PIA00271.webp"
import orion from "../../../wallpapers/PIA01322.webp"
import milkyWay from "../../../wallpapers/PIA12348.webp"
import stardust from "../../../wallpapers/PIA15417.webp"
import magellanicCloud from "../../../wallpapers/PIA16884.webp"
import saturn from "../../../wallpapers/PIA17172.webp"
import porcelain from "../../../wallpapers/porcelain.webp"
import seaGlass from "../../../wallpapers/sea-glass.webp"
import silk from "../../../wallpapers/silk.svg"
import solstice from "../../../wallpapers/solstice.webp"
import stillwater from "../../../wallpapers/stillwater.webp"
import auroraPreview from "../../../wallpapers/thumb/aurora.webp"
import blueHourPreview from "../../../wallpapers/thumb/blue-hour.webp"
import canopyPreview from "../../../wallpapers/thumb/canopy.webp"
import copperPreview from "../../../wallpapers/thumb/copper.webp"
import currentPreview from "../../../wallpapers/thumb/current.webp"
import emberLakePreview from "../../../wallpapers/thumb/ember-lake.webp"
import firstSnowPreview from "../../../wallpapers/thumb/first-snow.webp"
import goldenGatePreview from "../../../wallpapers/thumb/golden-gate.webp"
import graphitePreview from "../../../wallpapers/thumb/graphite.webp"
import irisPreview from "../../../wallpapers/thumb/iris.webp"
import alpineGlowPreview from "../../../wallpapers/thumb/lake.webp"
import nightTrainPreview from "../../../wallpapers/thumb/night-train.webp"
import orbitPreview from "../../../wallpapers/thumb/orbit.webp"
import outrunPreview from "../../../wallpapers/thumb/outrun.webp"
import pacificPreview from "../../../wallpapers/thumb/pacific.webp"
import peonyPreview from "../../../wallpapers/thumb/peony.webp"
import venusPreview from "../../../wallpapers/thumb/PIA00271.webp"
import orionPreview from "../../../wallpapers/thumb/PIA01322.webp"
import milkyWayPreview from "../../../wallpapers/thumb/PIA12348.webp"
import stardustPreview from "../../../wallpapers/thumb/PIA15417.webp"
import magellanicCloudPreview from "../../../wallpapers/thumb/PIA16884.webp"
import saturnPreview from "../../../wallpapers/thumb/PIA17172.webp"
import porcelainPreview from "../../../wallpapers/thumb/porcelain.webp"
import seaGlassPreview from "../../../wallpapers/thumb/sea-glass.webp"
import solsticePreview from "../../../wallpapers/thumb/solstice.webp"
import stillwaterPreview from "../../../wallpapers/thumb/stillwater.webp"
import vermilionPreview from "../../../wallpapers/thumb/vermilion.webp"
import yosemitePreview from "../../../wallpapers/thumb/yosemite.webp"
import vermilion from "../../../wallpapers/vermilion.webp"
import yosemite from "../../../wallpapers/yosemite.webp"

/** @internal */
export type Layer =
  | "Hearth"
  | "Curtains"
  | "Smoke"
  | "Birds"
  | "Pines"
  | "Reflections"
  | "Fireflies"
  | "Snow"
  | "Stars"
  | "Meteors"
  | "Rain"
/** @internal */
export interface Wallpaper {
  name: string
  image: string
  thumbnail: string
  group: string
  layers: ReadonlyArray<Layer>
}
/** @internal */
export const gallery: ReadonlyArray<Wallpaper> = [
  {
    name: "Alpine glow",
    image: alpineGlow,
    thumbnail: alpineGlowPreview,
    group: "Scenes",
    layers: ["Smoke", "Birds", "Pines", "Reflections", "Fireflies", "Hearth"]
  },
  { name: "Midnight", image: midnight, thumbnail: midnight, group: "Abstract", layers: [] },
  { name: "Silk", image: silk, thumbnail: silk, group: "Abstract", layers: [] },
  { name: "Golden Gate", image: goldenGate, thumbnail: goldenGatePreview, group: "Nature", layers: ["Birds"] },
  { name: "Yosemite", image: yosemite, thumbnail: yosemitePreview, group: "Nature", layers: ["Snow"] },
  { name: "Pacific", image: pacific, thumbnail: pacificPreview, group: "Nature", layers: [] },
  {
    name: "Blue hour",
    image: blueHour,
    thumbnail: blueHourPreview,
    group: "Scenes",
    layers: ["Birds", "Reflections", "Fireflies"]
  },
  {
    name: "Stillwater",
    image: stillwater,
    thumbnail: stillwaterPreview,
    group: "Scenes",
    layers: ["Birds", "Reflections"]
  },
  {
    name: "Ember lake",
    image: emberLake,
    thumbnail: emberLakePreview,
    group: "Scenes",
    layers: ["Birds", "Reflections"]
  },
  {
    name: "Aurora",
    image: aurora,
    thumbnail: auroraPreview,
    group: "Scenes",
    layers: ["Curtains", "Stars", "Meteors", "Reflections"]
  },
  {
    name: "First snow",
    image: firstSnow,
    thumbnail: firstSnowPreview,
    group: "Scenes",
    layers: ["Snow", "Reflections"]
  },
  {
    name: "Night train",
    image: nightTrain,
    thumbnail: nightTrainPreview,
    group: "Scenes",
    layers: ["Rain", "Reflections"]
  },
  { name: "Iris", image: iris, thumbnail: irisPreview, group: "Abstract", layers: [] },
  { name: "Sea glass", image: seaGlass, thumbnail: seaGlassPreview, group: "Abstract", layers: [] },
  { name: "Copper", image: copper, thumbnail: copperPreview, group: "Abstract", layers: [] },
  { name: "Graphite", image: graphite, thumbnail: graphitePreview, group: "Abstract", layers: [] },
  { name: "Current", image: current, thumbnail: currentPreview, group: "Abstract", layers: [] },
  { name: "Peony", image: peony, thumbnail: peonyPreview, group: "Abstract", layers: [] },
  { name: "Vermilion", image: vermilion, thumbnail: vermilionPreview, group: "Prints", layers: ["Birds"] },
  { name: "Solstice", image: solstice, thumbnail: solsticePreview, group: "Prints", layers: ["Birds"] },
  { name: "Orbit", image: orbit, thumbnail: orbitPreview, group: "Prints", layers: ["Stars", "Meteors"] },
  { name: "Canopy", image: canopy, thumbnail: canopyPreview, group: "Prints", layers: ["Fireflies"] },
  { name: "Porcelain", image: porcelain, thumbnail: porcelainPreview, group: "Prints", layers: ["Snow"] },
  { name: "Outrun", image: outrun, thumbnail: outrunPreview, group: "Prints", layers: ["Stars", "Meteors"] },
  { name: "Venus", image: venus, thumbnail: venusPreview, group: "Space", layers: [] },
  { name: "Orion", image: orion, thumbnail: orionPreview, group: "Space", layers: ["Stars", "Meteors"] },
  { name: "Milky Way", image: milkyWay, thumbnail: milkyWayPreview, group: "Space", layers: ["Stars", "Meteors"] },
  { name: "Stardust", image: stardust, thumbnail: stardustPreview, group: "Space", layers: ["Stars", "Meteors"] },
  {
    name: "Magellanic cloud",
    image: magellanicCloud,
    thumbnail: magellanicCloudPreview,
    group: "Space",
    layers: ["Stars", "Meteors"]
  },
  { name: "Saturn", image: saturn, thumbnail: saturnPreview, group: "Space", layers: ["Stars", "Meteors"] }
]
