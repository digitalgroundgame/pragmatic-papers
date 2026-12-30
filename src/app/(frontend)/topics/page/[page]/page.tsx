// A later page of the listing one level up, drawn by that route's own component.
export { default, generateMetadata } from "../../page"

export const revalidate = 3600

// Each page is rendered on its first request and kept, like the listing's first page.
export function generateStaticParams(): { page: string }[] {
  return []
}
