/**
 * The settings an installed application process reads: its installation identity, issuer, database and listener.
 * Each key has one definition here, and every runtime module reads it from this module.
 * @stability unstable
 * @since 0.0.1
 */
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Config, Schema } from "effect"

const httpsOrigin = Schema.NonEmptyString.check(
  Schema.makeFilter(
    (value) => URL.canParse(value) && value.startsWith("https://") && new URL(value).origin === value,
    { expected: "an https:// origin" }
  )
)

/**
 * `ENVOYOS_ISSUER`, the public HTTPS origin of the Core API that issued this installation. It starts with
 * `https://api.`, because the runtime derives the apex and Home origins from it.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const issuer = Config.schema(
  httpsOrigin.check(
    Schema.makeFilter((value) => value.startsWith("https://api."), { expected: "an origin starting with https://api." })
  ),
  "ENVOYOS_ISSUER"
)

/**
 * `ENVOYOS_ISSUER` when it is set. A process outside an installation has none.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const optionalIssuer = Config.option(issuer)

/**
 * `ENVOYOS_ORIGIN`, the public HTTPS origin of this application.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const origin = Config.schema(httpsOrigin, "ENVOYOS_ORIGIN")

/**
 * `ENVOYOS_ORIGIN` when it is set.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const optionalOrigin = Config.option(origin)

/**
 * `ENVOYOS_INSTALLATION`, the id of this installation.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const installation = Config.schema(InstallationId, "ENVOYOS_INSTALLATION")

/**
 * `ENVOYOS_CREDENTIAL`, the installation credential that signs calls to the issuer: 32 to 256 word characters, dots
 * or dashes. A rejected value never appears in the error.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const credential = Config.schema(
  Schema.Redacted(Schema.String.check(Schema.isPattern(/^[\w.-]{32,256}$/))),
  "ENVOYOS_CREDENTIAL"
)

/**
 * `ENVOYOS_TRANSPORT`. `private` dials the issuer on the private installation network. The issuer in proofs and
 * replies stays public.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const transport = Config.Literals(["public", "private"], "ENVOYOS_TRANSPORT").pipe(Config.withDefault("public"))

/**
 * `ENVOYOS_PROBE_FILE`, whether the host reads readiness from a probe file.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const probeFile = Config.Boolean("ENVOYOS_PROBE_FILE").pipe(Config.withDefault(false))

/**
 * `HOST` and `PORT`, where the application server listens.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const listener = Config.all({
  host: Config.NonEmptyString("HOST").pipe(Config.withDefault("127.0.0.1")),
  port: Config.Port("PORT").pipe(Config.withDefault(4100))
})

/**
 * `DATABASE_URL`, the application's dedicated database.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const databaseUrl = Config.Redacted("DATABASE_URL")

/**
 * `DATABASE_POOL_MAX`, an optional pool size from 1 to 64.
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const poolMax = Config.option(Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 64 })),
  "DATABASE_POOL_MAX"
))
