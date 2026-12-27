/**
 * Logs, traces and metrics from one Axiom token: datasets and region, tested and staged for the apply.
 *
 * @see https://axiom.co/docs/restapi/endpoints/createDataset for the dataset API.
 * @stability unstable
 * @since 0.0.1
 */
import { axiomPermissions, AxiomRegion, type AxiomResult, type ConnectAxiom } from "@envoyos/protocol/Setup"
import { Invalid, Unavailable } from "@envoyos/sdk/Errors"
import { Effect, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

import { ProviderCheckError } from "../../config/ProviderCheckError.ts"
import { refused } from "./Failure.ts"
import { testProvider } from "./ProviderTest.ts"

const endpoint = "https://api.axiom.co/v2/datasets"

const Dataset = Schema.Struct({
  name: Schema.String,
  kind: Schema.optionalKey(Schema.NullOr(Schema.String)),
  edgeDeployment: Schema.optionalKey(Schema.NullOr(Schema.String)),
  edgeDeploymentUrl: Schema.optionalKey(Schema.NullOr(Schema.String))
})

const signals = ["logs", "traces", "metrics"] as const

const unavailable = new Unavailable({ detail: "Axiom did not answer. Try again in a moment." })

const send = Effect.fnUntraced(
  function*(
    token: Redacted.Redacted<string>,
    request: HttpClientRequest.HttpClientRequest
  ) {
    const client = yield* HttpClient.HttpClient
    const response = yield* client.execute(HttpClientRequest.bearerToken(request, token))

    return { status: response.status, body: yield* response.text }
  },
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
  Effect.timeout("20 seconds"),
  Effect.mapError(() => unavailable)
)

const refusal = (status: number) => {
  if (status === 401) {
    return new Invalid({
      field: "token",
      detail: "Axiom does not accept this token. Create an API token, not a personal one, and copy all of it."
    })
  }
  if (status === 403) {
    return new Invalid({
      field: "token",
      detail: "The Axiom token needs the permission " + axiomPermissions.datasets + "."
    })
  }

  return unavailable
}

const decode = <A>(schema: Schema.Codec<A, unknown>, body: string) =>
  Schema.decodeUnknownEffect(Schema.fromJsonString(schema))(body).pipe(Effect.mapError(() => unavailable))

const regionOf = (dataset: typeof Dataset.Type) => {
  const place = [dataset.edgeDeploymentUrl, dataset.edgeDeployment].join(" ")

  return AxiomRegion.literals.find((region) => place.includes(region.split(".")[0]))
}

/**
 * Creates or reuses the three datasets, finds their region and sends a test event through them.
 *
 * @internal
 */
export const prepareAxiom = Effect.fnUntraced(function*(input: typeof ConnectAxiom.Type) {
  const { token } = input
  const listed = yield* send(token, HttpClientRequest.get(endpoint))
  if (listed.status !== 200) return yield* refusal(listed.status)

  const existing = yield* decode(Schema.Array(Dataset), listed.body)
  const regions = new Set<typeof AxiomRegion.Type>()
  const datasets: Array<typeof AxiomResult.Type["datasets"][number]> = []

  for (const signal of signals) {
    const name = input.datasets?.[signal] ?? "envoyos-" + signal
    let dataset = existing.find((item) => item.name === name)
    const reused = dataset !== undefined

    // Axiom stores metrics apart from events, so a dataset of another kind accepts none.
    if (dataset?.kind && (signal === "metrics") !== dataset.kind.includes("metrics")) {
      return yield* new Invalid({
        field: "datasets",
        detail: "The Axiom dataset " + name.slice(0, 60) + " holds another kind of data. Choose another name for " +
          signal + "."
      })
    }

    if (!dataset) {
      const answer = yield* send(
        token,
        HttpClientRequest.post(endpoint).pipe(
          HttpClientRequest.bodyJsonUnsafe({ name, kind: "otel:" + signal + ":v1", description: "EnvoyOS " + signal })
        )
      )
      if (answer.status === 400) {
        return yield* new Invalid({
          field: "datasets",
          detail: "Axiom refused to create a dataset. The plan may have reached its dataset limit."
        })
      }
      if (answer.status < 200 || answer.status >= 300) return yield* refusal(answer.status)
      dataset = yield* decode(Dataset, answer.body)
    }

    const region = regionOf(dataset)
    if (region) regions.add(region)
    datasets.push({ signal, name, created: !reused })
  }

  if (regions.size > 1) {
    return yield* new Invalid({ field: "datasets", detail: "The three Axiom datasets must be in the same region." })
  }

  // Without a reported region, the one that accepts the test event is the right one.
  const candidates = regions.size ? [...regions] : input.region ? [input.region] : AxiomRegion.literals
  const [logs, traces, metrics] = datasets.map(({ name }) => name)
  const secret = Redacted.value(token)
  const attempt = (region: typeof AxiomRegion.Type) => {
    const fields = { region, logs, traces, metrics, read: secret, ingest: secret }

    return Effect.as(testProvider({ provider: "axiom", fields }), { region, fields })
  }

  const { region, fields } = yield* Effect.firstSuccessOf(candidates.map(attempt)).pipe(
    Effect.mapError((error) =>
      error instanceof ProviderCheckError && error.reason === "Rejected"
        ? new Invalid({
          field: "token",
          detail: "Axiom refused the test event. The token needs the permission " + axiomPermissions.data + "."
        })
        : refused("axiom", "token")(error)
    )
  )

  return { fields, result: { region, datasets } satisfies typeof AxiomResult.Type }
})
