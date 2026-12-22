# Release images. `docker buildx bake --print` shows the plan; `docker buildx bake` loads every role locally.
# The release sets REGISTRY to push by digest and CACHE=gha to reuse layers per role and architecture.

variable "ARCH" { default = "amd64" }
variable "VERSION" { default = "development" }
variable "REVISION" { default = "development" }
variable "SOURCE" { default = "https://github.com/envoyos/envoyos" }
variable "REGISTRY" { default = "" }
variable "CACHE" { default = "" }
variable "RELEASE_PUBLIC_KEY" { default = "" }

function "cache_from" {
  params = [role]
  result = CACHE == "" ? [] : ["type=${CACHE},scope=${role}-${ARCH}"]
}

function "cache_to" {
  params = [role]
  result = CACHE == "" ? [] : ["type=${CACHE},mode=max,scope=${role}-${ARCH}"]
}

function "output" {
  params = [role]
  result = REGISTRY == "" ? ["type=docker,name=envoyos/${role}:local"] : ["type=image,name=${REGISTRY}/${role},push-by-digest=true,name-canonical=true,push=true"]
}

group "default" {
  targets = ["server", "maintenance", "agent", "collector", "web"]
}

target "bundle" {
  context = "."
  dockerfile = "infrastructure/bundle.Dockerfile"
  platforms = ["linux/${ARCH}"]
  cache-from = cache_from("bundle")
  cache-to = cache_to("bundle")
  output = ["type=cacheonly"]
}

target "_role" {
  context = "."
  platforms = ["linux/${ARCH}"]
  labels = {
    "org.opencontainers.image.version" = VERSION
    "org.opencontainers.image.revision" = REVISION
    "org.opencontainers.image.source" = SOURCE
  }
}

target "server" {
  inherits = ["_role"]
  dockerfile = "infrastructure/server.Dockerfile"
  args = { REVISION = REVISION }
  cache-from = cache_from("server")
  cache-to = cache_to("server")
  output = output("server")
}

target "maintenance" {
  inherits = ["_role"]
  dockerfile = "infrastructure/maintenance/Dockerfile"
  contexts = { bundle = "target:bundle" }
  cache-from = cache_from("maintenance")
  cache-to = cache_to("maintenance")
  output = output("maintenance")
}

target "agent" {
  inherits = ["_role"]
  dockerfile = "infrastructure/agent.Dockerfile"
  contexts = { bundle = "target:bundle" }
  cache-from = cache_from("agent")
  cache-to = cache_to("agent")
  output = output("agent")
}

target "collector" {
  inherits = ["_role"]
  dockerfile = "infrastructure/maintenance/collector.Dockerfile"
  cache-from = cache_from("collector")
  cache-to = cache_to("collector")
  output = output("collector")
}

target "web" {
  inherits = ["_role"]
  dockerfile = "infrastructure/portable/web.Dockerfile"
  contexts = { bundle = "target:bundle" }
  args = { REVISION = REVISION, RELEASE_PUBLIC_KEY = RELEASE_PUBLIC_KEY }
  cache-from = cache_from("web")
  cache-to = cache_to("web")
  output = output("web")
}
