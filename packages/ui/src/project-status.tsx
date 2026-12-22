/**
 * Project state marks: backlog, planned, in progress, completed and canceled.
 * @stability unstable
 * @since 0.0.1
 */
const outline =
  "M2.95778 3.02069L5.70777 1.36023C6.50244 0.88041 7.49756 0.88041 8.29223 1.36024L11.0422 3.02074C11.7918 3.47336 12.25 4.2852 12.25 5.16086V8.84803C12.25 9.7251 11.7904 10.5381 11.0388 10.9902L8.29114 12.6433C7.49693 13.1211 6.50355 13.1203 5.71011 12.6412L2.95775 10.9792C2.20815 10.5266 1.75 9.7148 1.75 8.83911V5.16082C1.75 4.28516 2.20816 3.47332 2.95778 3.02069Z"
const cutouts = {
  completed:
    "M10.7803 5.28033C11.0732 4.98744 11.0732 4.51256 10.7803 4.21967C10.4874 3.92678 10.0126 3.92678 9.7197 4.21967L5.75 8.18934L4.28033 6.71967C3.98744 6.42678 3.51256 6.42678 3.21967 6.71967C2.92678 7.01256 2.92678 7.48744 3.21967 7.78033L5.21967 9.7803C5.51256 10.0732 5.98744 10.0732 6.28033 9.7803L10.7803 5.28033Z",
  canceled:
    "M3.73657 3.73657C4.05199 3.42114 4.56339 3.42114 4.87881 3.73657L5.93941 4.79716L7 5.85775L9.12117 3.73657C9.4366 3.42114 9.94801 3.42114 10.2634 3.73657C10.5789 4.05199 10.5789 4.56339 10.2634 4.87881L8.14225 7L10.2634 9.12118C10.5789 9.4366 10.5789 9.94801 10.2634 10.2634C9.94801 10.5789 9.4366 10.5789 9.12117 10.2634L7 8.14225L4.87881 10.2634C4.56339 10.5789 4.05199 10.5789 3.73657 10.2634C3.42114 9.94801 3.42114 9.4366 3.73657 9.12118L4.79716 8.06059L5.85775 7L3.73657 4.87881C3.42114 4.56339 3.42114 4.05199 3.73657 3.73657Z"
}
const colors = {
  backlog: "text-(--status-backlog)",
  planned: "text-(--status-planned)",
  progress: "text-(--status-progress)",
  completed: "text-(--status-completed)",
  canceled: "text-(--status-canceled)"
}

/**
 * A project's state. The check and cross are transparent so the parent surface shows through.
 * @category status
 * @stability unstable
 * @since 0.0.1
 */
export function ProjectStatus({ kind }: { readonly kind: keyof typeof colors }) {
  return (
    <svg width="16" height="16" viewBox="-1 -1 16 16" aria-hidden="true" fill="none" className={colors[kind]}>
      <path
        d={outline}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="bevel"
        strokeDasharray={kind === "backlog" ? "1.65 1.35" : undefined}
        strokeDashoffset="2.3"
      />
      {kind === "progress" && <path d="M7 3.5a3.5 3.5 0 0 1 0 7Z" fill="currentColor" />}
      {(kind === "completed" || kind === "canceled") && (
        <path fillRule="evenodd" d={outline + cutouts[kind]} fill="currentColor" />
      )}
    </svg>
  )
}
