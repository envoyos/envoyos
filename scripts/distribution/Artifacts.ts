/**
 * Sign the checksums for a release and generate the tap from the same files.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Config, Effect, FileSystem, Path, Redacted } from "effect"
import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto"

import { publisher } from "./Publisher.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const dir = yield* Config.NonEmptyString("RELEASE_DIR")
  const { installer, pem, repository, version } = yield* publisher
  const secret = yield* Config.Redacted("RELEASE_SIGNING_KEY")
  const key = yield* Effect.try({
    try: () => createPrivateKey(Redacted.value(secret)),
    catch: () => "Invalid signing key."
  })
  if (createPublicKey(key).export({ type: "spki", format: "pem" }).toString() !== pem) {
    return yield* Effect.fail("RELEASE_SIGNING_KEY does not match RELEASE_PUBLIC_KEY.")
  }

  yield* fs.writeFileString(join(dir, "install.sh"), installer)
  const checksums = ["# personal-os " + version]
  const url = "https://github.com/" + repository
  const sections: Array<string> = []
  for (const os of ["darwin", "linux"]) {
    const block = ["  on_" + (os === "darwin" ? "macos" : "linux") + " do"]
    for (const cpu of ["arm64", "amd64"]) {
      const file = "personal-os-" + os + "-" + cpu + ".tar.gz"
      const bytes = yield* fs.readFile(join(dir, file))
      const hash = createHash("sha256").update(bytes).digest("hex")
      checksums.push(hash + "  " + file)
      block.push(
        cpu === "arm64" ? "    if Hardware::CPU.arm?" : "    else",
        "      url \"" + url + "/releases/download/v" + version + "/" + file + "\"",
        "      sha256 \"" + hash + "\""
      )
    }
    sections.push([...block, "    end", "  end"].join("\n"))
  }
  for (const file of ["install.sh", "personal-os.tar.gz"]) {
    const bytes = yield* fs.readFile(join(dir, file))
    checksums.push(createHash("sha256").update(bytes).digest("hex") + "  " + file)
  }

  const content = Buffer.from(checksums.join("\n") + "\n")
  yield* fs.writeFile(join(dir, "checksums.txt"), content)
  yield* fs.writeFile(join(dir, "checksums.sig"), sign(null, content, key))
  yield* fs.writeFileString(
    join(dir, "personal-os.rb"),
    `class PersonalOs < Formula
  desc "Install and manage a self-hosted Personal OS workspace"
  homepage "${url}"
  version "${version}"
  license "Apache-2.0"

${sections.join("\n\n")}

  def install
    bin.install "personal-os"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/personal-os --version")
  end
end
`
  )
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
