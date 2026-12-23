import {
  Pagination as PaginationComponent,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { paginatedPath } from "@/utilities/pagination"
import { cn } from "@/utilities/utils"
import React from "react"

interface PaginationProps {
  /** The listing's path: its later pages are at `<basePath>/page/<n>`. */
  basePath?: string
  /** For a listing whose pages aren't paths, as search results keep theirs in the query. */
  buildHref?: (page: number) => string
  className?: string
  /** Payload's paginated `page`, which it leaves undefined for an empty result */
  page: number | undefined
  totalPages: number
}

export const Pagination: React.FC<PaginationProps> = (props) => {
  const { basePath = "", className, page, totalPages } = props
  const buildHref = props.buildHref ?? ((p: number) => paginatedPath(basePath, p))
  if (!page || totalPages <= 1) return null

  const hasNextPage = page < totalPages
  const hasPrevPage = page > 1

  const hasExtraPrevPages = page - 1 > 1
  const hasExtraNextPages = page + 1 < totalPages

  return (
    <div className={cn("my-12", className)}>
      <PaginationComponent>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              variant={!hasPrevPage ? "disabled" : "default"}
              href={buildHref(page - 1)}
            />
          </PaginationItem>

          {hasExtraPrevPages && (
            <PaginationItem>
              <PaginationEllipsis />
            </PaginationItem>
          )}

          {hasPrevPage && (
            <PaginationItem>
              <PaginationLink href={buildHref(page - 1)}>{page - 1}</PaginationLink>
            </PaginationItem>
          )}

          <PaginationItem>
            <PaginationLink isActive href={buildHref(page)}>
              {page}
            </PaginationLink>
          </PaginationItem>

          {hasNextPage && (
            <PaginationItem>
              <PaginationLink href={buildHref(page + 1)}>{page + 1}</PaginationLink>
            </PaginationItem>
          )}

          {hasExtraNextPages && (
            <PaginationItem>
              <PaginationEllipsis />
            </PaginationItem>
          )}

          <PaginationItem>
            <PaginationNext
              variant={!hasNextPage ? "disabled" : "default"}
              href={buildHref(page + 1)}
            />
          </PaginationItem>
        </PaginationContent>
      </PaginationComponent>
    </div>
  )
}
