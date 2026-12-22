/**
 * The container hardening profiles and probe timing that every generated stack shares.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * How far a service is confined. `contained` services run read-only with no capabilities. `keys` adds the file
 * capabilities a root job needs to write and hand over credentials. `upstream` is for third-party images whose
 * entrypoint must start as root and drop to its own user, so only the privilege and log settings apply.
 * @stability unstable
 * @category hardening
 * @since 0.0.1
 */
export type Profile = "contained" | "keys" | "upstream"

/**
 * Log rotation from the owner's `OS_LOG_MAX_SIZE_MB` and `OS_LOG_MAX_FILES`, with the CLI defaults.
 * @stability unstable
 * @category hardening
 * @since 0.0.1
 */
export const logging = {
  options: {
    "max-size": "${OS_LOG_MAX_SIZE_MB:-10}m",
    "max-file": "${OS_LOG_MAX_FILES:-3}"
  }
}

const privileges = { security_opt: ["no-new-privileges:true"], logging }

const contained = {
  read_only: true,
  cap_drop: ["ALL"],
  tmpfs: ["/tmp:nosuid,nodev,noexec,size=128m"],
  ...privileges
}

/**
 * The Compose keys each profile sets. A service adds its own `cap_add` entries after the profile's.
 * @stability unstable
 * @category hardening
 * @since 0.0.1
 */
export const profiles = {
  contained,
  keys: { ...contained, cap_add: ["CHOWN", "FOWNER", "DAC_OVERRIDE"] },
  upstream: privileges
} satisfies Record<Profile, object>

/**
 * Probe timing. A ready service is probed once a minute, and a starting one every second until it first passes, so
 * `--wait` returns quickly without a steady probe cost (E13-04).
 * @stability unstable
 * @category hardening
 * @since 0.0.1
 */
export const probeTiming = { interval: "60s", start_period: "60s", start_interval: "1s" }
