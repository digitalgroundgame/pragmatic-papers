import type { User } from "@/payload-types"
import { mediaVariant } from "@/utilities/mediaVariant"
import { convertLexicalToPlaintext } from "@payloadcms/richtext-lexical/plaintext"
import React from "react"

import { AuthorLinks } from "@/components/Authors/AuthorLinks"
import { HoverPrefetchLink } from "@/components/Link/HoverPrefetchLink"
import { isMedia, Media } from "@/components/Media"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Card, CardContent } from "@/components/ui/card"
import { getInitials } from "@/utilities/getInitials"
import { truncate } from "@/utilities/truncate"

function extractBioSnippet(author: User, maxLength = 255): string | undefined {
  if (!author.biography) return
  const text = convertLexicalToPlaintext({ data: author.biography })
  return truncate(text, maxLength)
}

export interface AuthorCardProps {
  author: User
}

export const AuthorCard: React.FC<AuthorCardProps> = ({ author }) => {
  const { slug, name, affiliation } = author
  const initials = getInitials(name || "Author")
  const bioSnippet = extractBioSnippet(author)
  const profileImage = author.profileImage ?? undefined
  const profileImageUrl = isMedia(profileImage)
    ? (mediaVariant(profileImage, "square")?.url ?? undefined)
    : undefined

  return (
    <Card className="rounded-sm">
      <CardContent className="flex flex-col gap-4 sm:flex-row">
        {/* The name below is the card's link; this one is for pointers only. */}
        <HoverPrefetchLink href={`/contributors/${slug}`} aria-hidden="true" tabIndex={-1}>
          <Avatar
            size="xl"
            className="card-hover:brightness-[1.02] card-hover:contrast-[1.16] card-hover:saturate-[1.16] aspect-square border transition-[filter] duration-300 ease-out"
          >
            <AvatarImage
              src={profileImageUrl}
              render={<Media media={profileImage} sizes="96px" />}
            />
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
        </HoverPrefetchLink>
        <div className="flex flex-col justify-between space-y-2">
          <div className="flex-1 space-y-1">
            <div className="flex flex-col md:flex-row md:items-end">
              <h3 className="text-pretty md:text-2xl">
                <HoverPrefetchLink
                  href={`/contributors/${slug}`}
                  className="text-foreground card-hover:text-foreground/80"
                >
                  {name}
                </HoverPrefetchLink>
              </h3>
              {affiliation && (
                <span className="text-muted-foreground ml-1 line-clamp-1 text-sm font-normal">
                  {affiliation}
                </span>
              )}
            </div>
            {bioSnippet && (
              <p className="text-foreground line-clamp-2 font-serif text-sm">{bioSnippet}</p>
            )}
          </div>
          <AuthorLinks socials={author.socials} authorName={name} />
        </div>
      </CardContent>
    </Card>
  )
}
