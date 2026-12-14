#!/usr/bin/env bash
# Check tracked content without logging any credentials in CI.
set -euo pipefail
while IFS= read -r -d '' path; do
  case "/$path" in
    */.env.example|*/.env.template) ;;
    */.env|*/.env.*|*/.personal-os/*|*/.envoyos/*|*/mascot.*|*.key|*.p12)
      echo "Personal deployment file in distribution: $path" >&2
      exit 1 ;;
  esac
done < <(git ls-files -z)
git ls-files -z | xargs -0 node --input-type=module -e '
  import { readFileSync } from "node:fs"
  const personal = /\benvoyos\.xyz\b|github\.com\/envoy1084\.png|avatars\.githubusercontent\.com\/u\/\d+|-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/i
  for (const path of process.argv.slice(1)) {
    const bytes = readFileSync(path)
    if (!bytes.includes(0) && personal.test(bytes.toString())) {
      console.error("Remove personal branding or private key from " + path)
      process.exitCode = 1
    }
  }
' --
