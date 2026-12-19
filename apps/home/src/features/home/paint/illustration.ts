/**
 * Frame inputs in renderer order, shared by desktop workers and portable exports.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export function illustration(id: string, files: ReadonlyMap<string, Blob>) {
  switch (id) {
    case "garden":
      return {
        renderer: "prepareCrossing",
        modules: ["crossing.mjs", "coast.mjs"],
        images: ["kamakura.png", "carriage.png", "signal.png", "traffic.png"]
      }
    case "orbit":
      return {
        renderer: "prepareDawn",
        modules: ["orbital-dawn.mjs", "atmosphere.mjs", "webgpu.mjs"],
        images: files.has("black-marble-hd.webp")
          ? ["black-marble-hd.webp", "weather-hd.webp"]
          : ["black-marble.webp", "weather.webp"]
      }
    case "horizon":
      return {
        renderer: "prepareGargantua",
        modules: ["gargantua.mjs", "accretion.mjs", "webgpu.mjs"],
        images: ["gargantua.png"]
      }
  }
}
