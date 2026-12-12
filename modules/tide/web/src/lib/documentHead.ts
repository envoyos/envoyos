export const pageTitle = (page: string, count?: number): string =>
  `${page}${count === undefined || count === 0 ? "" : ` (${count})`} | tide`
