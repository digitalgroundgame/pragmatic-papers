import type { Volume, VolumeView as VolumeBlockProps } from "@/payload-types"

import RichText from "@/components/RichText"
import { getPayloadClient } from "@/data/payload"
import { notFound } from "next/navigation"
import React from "react"

import { PageRange } from "@/components/PageRange"
import { Pagination } from "@/components/Pagination"
import { VolumesView } from "@/components/VolumesView"
import { isResolved } from "@/utilities/relationships"

export const VolumeViewBlock: React.FC<
  VolumeBlockProps & {
    id?: string | null
    pageNumber?: number
    /**
     * The page's path, when it has a route for later pages. Without one (the home page) the
     * block lists the newest volumes without page links.
     */
    basePath?: string
  }
> = async (props) => {
  const {
    id,
    introContent,
    populateBy,
    selectedDocs,
    pageNumber,
    basePath,
    limit: limitFromProps,
  } = props

  if (populateBy === "collection") {
    const payload = await getPayloadClient()

    const limit = limitFromProps || 6

    const { docs, page, totalDocs, totalPages } = await payload.find({
      collection: "volumes",
      depth: 1,
      limit,
      page: basePath !== undefined ? pageNumber : 1,
      overrideAccess: false,
      select: {
        title: true,
        slug: true,
        description: true,
        volumeNumber: true,
        publishedAt: true,
        updatedAt: true,
        createdAt: true,
      },
      sort: "-publishedAt",
    })
    // A page past the last one would be an empty listing that names itself as canonical.
    if (basePath !== undefined && pageNumber && pageNumber > 1 && pageNumber > totalPages) {
      notFound()
    }

    return (
      <div className="container my-4 max-w-3xl space-y-8" id={id ?? undefined}>
        <RichText className="font-display" data={introContent} enableGutter={false} />
        <VolumesView volumes={docs} />
        {basePath !== undefined && (
          <>
            <PageRange
              collection="volumes"
              currentPage={page}
              limit={limit}
              totalDocs={totalDocs}
            />
            <Pagination
              basePath={basePath}
              className="container"
              page={page}
              totalPages={totalPages}
            />
          </>
        )}
      </div>
    )
  } else {
    if (selectedDocs?.length) {
      // An unpopulated volume is an id, and a trashed one null.
      const volumes = selectedDocs.map((post) => post.value).filter(isResolved<Volume>)

      return (
        <div className="my-4" id={`block-${id}`}>
          {introContent && (
            <div className="container mb-16">
              <RichText className="ms-0 max-w-3xl" data={introContent} enableGutter={false} />
            </div>
          )}
          <VolumesView volumes={volumes} />
        </div>
      )
    }
  }
}
