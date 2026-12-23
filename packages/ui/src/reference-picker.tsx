/**
 * A searchable field for choosing a record in any app. The caller searches and passes the results in, so the picker
 * works with any search backend.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "./button.tsx"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxField,
  ComboboxInput,
  ComboboxItem,
  ComboboxList
} from "./combobox.tsx"
import { Spinner } from "./spinner.tsx"

/**
 * One search result. `key` identifies it, such as the reference's `envoyos://` text form.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ReferenceOption {
  readonly key: string
  readonly title: string
  readonly app: string
  readonly icon?: string | undefined
}

/**
 * Props for `ReferencePicker`. `query` and `onQueryChange` hold the typed text; run the search on change and pass
 * its results as `options`, already filtered. `loading` shows a spinner in place of the empty message. `error` says
 * why the search failed in place of the empty message, and `onRetry` adds a button that runs it again.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export interface ReferencePickerProps<A extends ReferenceOption> {
  readonly options: ReadonlyArray<A>
  readonly query: string
  readonly onQueryChange: (query: string) => void
  readonly onSelect: (option: A) => void
  readonly loading?: boolean | undefined
  readonly error?: string | undefined
  readonly onRetry?: (() => void) | undefined
  readonly label?: string | undefined
  readonly placeholder?: string | undefined
  readonly empty?: string | undefined
  readonly className?: string | undefined
}

/**
 * Picks one record from search results. Each option shows its app icon, title and app name. Choosing an option calls
 * `onSelect` and leaves the field as it was, so the picker can insert several references in a row.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ReferencePicker<A extends ReferenceOption>({
  options,
  query,
  onQueryChange,
  onSelect,
  loading = false,
  error,
  onRetry,
  label = "Link a record",
  placeholder = "Search records",
  empty = "No records match",
  className
}: ReferencePickerProps<A>) {
  return (
    <Combobox<A>
      filter={false}
      query={query}
      onQueryChange={onQueryChange}
      value={null}
      itemToValue={(option) => option.key}
      itemToLabel={(option) => option.title}
      onValueChange={(option) => {
        if (option) onSelect(option)
      }}
    >
      <ComboboxField {...(className ? { className } : {})}>
        <ComboboxInput aria-label={label} placeholder={placeholder} />
        {loading ? <Spinner size={14} label="Searching" className="me-1.5" /> : null}
      </ComboboxField>
      <ComboboxContent>
        <ComboboxList>
          {options.map((option) => (
            <ComboboxItem
              key={option.key}
              value={option}
              label={option.title}
              icon={option.icon ? <img src={option.icon} alt="" className="size-4 rounded-sm" /> : undefined}
            >
              {option.title}
              <span className="ms-2 text-fg-muted">{option.app}</span>
            </ComboboxItem>
          ))}
        </ComboboxList>
        {loading || error !== undefined ? null : <ComboboxEmpty>{empty}</ComboboxEmpty>}
        {error !== undefined && !loading ?
          (
            <div className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-fg-muted">
              <span>{error}</span>
              {onRetry ? <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button> : null}
            </div>
          ) :
          null}
      </ComboboxContent>
      <span role="status" className="sr-only">
        {loading
          ? "Searching"
          : error ?? (query === "" ? "" : options.length === 1 ? "1 result" : `${options.length} results`)}
      </span>
    </Combobox>
  )
}
