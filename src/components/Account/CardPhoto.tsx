import React from "react"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { getInitials } from "@/utilities/getInitials"
import { cn } from "@/utilities/utils"

import { type CardDesign, INITIALS_COLORS, paperOf } from "./cardDesign"

interface CardPhotoProps {
  name: string
  image: string | null
  design?: CardDesign
}

/**
 * The reader's picture: a glossy print glued to a paper card, or printed into a plastic one. It
 * lies over the wear and brings its own white, so no paper or stain changes its colors.
 */
export const CardPhoto: React.FC<CardPhotoProps> = ({ name, image, design }) => {
  const glued = design && paperOf(design).porous
  const avatar = (
    <Avatar
      aria-hidden="true"
      className={cn(
        "size-20 md:size-24",
        design && "size-full rounded-[inherit] after:hidden md:size-full",
      )}
    >
      {image && !design?.photo ? (
        <AvatarImage
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          className={cn(design && "rounded-none")}
        />
      ) : null}
      <AvatarFallback
        className={cn(
          "font-display text-3xl font-bold md:text-4xl",
          design && "rounded-none text-[#f4f1ea]",
        )}
        style={design && { backgroundColor: INITIALS_COLORS[design.photo ?? "slate"].color }}
      >
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  )
  if (!design) return avatar
  return (
    <span
      data-photo={glued ? "glued" : "printed"}
      className={cn(
        "relative isolate z-6 block size-20 shrink-0 bg-[#fdfcf9] md:size-24",
        glued
          ? "-rotate-2 rounded-[2px] p-1 shadow-[0_0_1px_#0008,1px_1.5px_1.5px_#0007]"
          : "rounded-md shadow-[0_0_0_1px_#0003]",
      )}
    >
      {avatar}
      <span
        className={cn(
          "absolute inset-0 rounded-[inherit]",
          // The lamp in the gloss: across one corner only, so most of the picture is untouched.
          "bg-[linear-gradient(122deg,#fff7_0%,#fff3_20%,#fff1_30%,#fff0_30.5%)]",
          glued && "shadow-[inset_0.5px_0.5px_0_#fff,inset_-0.5px_-0.5px_0_#0002]",
        )}
      />
    </span>
  )
}
