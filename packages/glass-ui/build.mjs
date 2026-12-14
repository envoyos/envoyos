import { copyFileSync, globSync, readFileSync, writeFileSync } from "node:fs"

for (const file of globSync("registry/**/*.css", { cwd: "src" })) {
  copyFileSync("src/" + file, "dist/" + file)
}

// MotionValue is a DOM type. Referencing motion/react here also loads its
// unrelated SVG declarations, which conflict with React 19's pathLength.
for (const file of globSync("dist/registry/**/*.d.ts")) {
  const source = readFileSync(file, "utf8")
  if (source.includes("\"motion/react\"")) writeFileSync(file, source.replaceAll("\"motion/react\"", "\"motion\""))
}
