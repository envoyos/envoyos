import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport
} from "../../src/carousel.tsx"
import { UiLabelsProvider } from "../../src/labels.tsx"
import { Pagination } from "../../src/pagination.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

describe("UiLabelsProvider", () => {
  it("reads labels from the provider", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <UiLabelsProvider labels={{ nextPage: "Suivant" }}>
          <Pagination pageCount={5} defaultPage={2} />
        </UiLabelsProvider>
      )
    )

    assert.isNotNull(page.getByRole("button", { name: "Suivant", exact: true }).query())
    assert.isNotNull(page.getByRole("button", { name: "Previous page", exact: true }).query())
  })

  it("lets a caller's label win over the kit default", async () => {
    await act(async () =>
      mount(document.createElement("div")).render(
        <UiLabelsProvider labels={{ previous: "Précédent" }}>
          <Carousel aria-label="Photos">
            <CarouselViewport>
              <CarouselContent>
                <CarouselItem>One</CarouselItem>
                <CarouselItem>Two</CarouselItem>
              </CarouselContent>
            </CarouselViewport>
            <CarouselPrevious aria-label="Earlier photos" />
            <CarouselNext />
          </Carousel>
        </UiLabelsProvider>
      )
    )

    assert.isNotNull(page.getByRole("region", { name: "Photos", exact: true }).query())
    assert.isNotNull(page.getByRole("button", { name: "Earlier photos", exact: true }).query())
    assert.isNull(page.getByRole("button", { name: "Précédent", exact: true }).query())
    assert.isNotNull(page.getByRole("button", { name: "Next", exact: true }).query())
  })
})
