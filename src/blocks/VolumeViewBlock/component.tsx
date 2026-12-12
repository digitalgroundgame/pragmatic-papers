import type { Volume, VolumeView as VolumeBlockProps } from "@/payload-types"

import RichText from "@/components/RichText"
import { getPayloadClient } from "@/data/payload"
import React from "react"

import { PageRange } from "@/components/PageRange"
import { PaginationVolumes } from "@/components/PaginationVolumes"
import { VolumesView } from "@/components/VolumesView"
import { isResolved } from "@/utilities/relationships"

export const VolumeViewBlock: React.FC<
  VolumeBlockProps & {
    id?: string | null
    pageNumber?: number
    /**
     * False on a page that can't read `?p=` (the home page, which is prerendered): it lists
     * the newest volumes without page links, which would only reload the same list.
     */
    paginated?: boolean
  }
> = async (props) => {
  const {
    id,
    introContent,
    populateBy,
    selectedDocs,
    pageNumber,
    paginated = true,
    limit: limitFromProps,
  } = props

  if (populateBy === "collection") {
    const payload = await getPayloadClient()

    const limit = limitFromProps || 6

    const { docs, page, totalDocs, totalPages } = await payload.find({
      collection: "volumes",
      depth: 1,
      limit,
      page: paginated ? pageNumber : 1,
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
      sort: "-volumeNumber",
    })

    return (
      <div className="container my-4 max-w-3xl space-y-8" id={id ?? undefined}>
        <RichText className="font-display" data={introContent} enableGutter={false} />
        <VolumesView volumes={docs} />
        {paginated && (
          <>
            <PageRange
              collection="volumes"
              currentPage={page}
              limit={limit}
              totalDocs={totalDocs}
            />
            <PaginationVolumes className="container" page={page} totalPages={totalPages} />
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
