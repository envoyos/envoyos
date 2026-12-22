import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"
import { page } from "vitest/browser"

import { Breadcrumb } from "../../src/breadcrumb.tsx"
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport
} from "../../src/carousel.tsx"
import { DatePicker, DatePickerClear, DatePickerInput, DatePickerTrigger } from "../../src/date-picker.tsx"
import { DisplayMenu, LayoutPicker, PropertyPicker } from "../../src/display-menu.tsx"
import { AddFilterMenu, FilterChip } from "../../src/filter-menu.tsx"
import { type UiLabels, UiLabelsProvider } from "../../src/labels.tsx"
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

  it("names date, breadcrumb, filter and display controls from the provider", async () => {
    const labels: Partial<UiLabels> = {
      chooseDate: "Choisir une date",
      clearDate: "Effacer la date",
      breadcrumb: "Fil d’Ariane",
      addFilter: "Ajouter un filtre",
      editFilter: (label) => "Modifier le filtre " + label,
      removeFilter: (label) => "Retirer le filtre " + label,
      filterIs: "est",
      displayOptions: "Affichage",
      layout: "Disposition",
      layoutBoard: "Tableau",
      displayProperties: "Propriétés"
    }
    await act(async () =>
      mount(document.createElement("div")).render(
        <UiLabelsProvider labels={labels}>
          <Breadcrumb />
          <DatePicker>
            <DatePickerInput aria-label="Starts" />
            <DatePickerClear />
            <DatePickerTrigger />
          </DatePicker>
          <AddFilterMenu>{null}</AddFilterMenu>
          <FilterChip label="Status" excluded={false} onExclude={() => {}} onRemove={() => {}} summary="Open">
            {null}
          </FilterChip>
          <DisplayMenu changed={false} onReset={() => {}}>{null}</DisplayMenu>
          <LayoutPicker value="Table" onValueChange={() => {}} />
          <PropertyPicker options={[]} hidden={[]} onValueChange={() => {}} />
        </UiLabelsProvider>
      )
    )
    const named = (role: "button" | "navigation" | "group", name: string) =>
      page.getByRole(role, { name, exact: true }).query() !== null

    assert.deepStrictEqual(
      [
        named("navigation", "Fil d’Ariane"),
        named("button", "Choisir une date"),
        // The clear button stays invisible while the field is empty, so it is not in the accessibility tree yet.
        document.querySelector("[aria-label='Effacer la date']") !== null,
        named("button", "Ajouter un filtre"),
        named("button", "Modifier le filtre Status"),
        named("button", "Retirer le filtre Status"),
        named("button", "est"),
        named("button", "Affichage"),
        named("group", "Disposition"),
        named("button", "Tableau"),
        named("group", "Propriétés")
      ],
      Array(11).fill(true)
    )
  })
})
