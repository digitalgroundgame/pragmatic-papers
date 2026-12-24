import { embeddablePlatform } from "@/blocks/SocialEmbed/helpers/embeddableUrl"

export function validateURL(value: string | null | undefined): true | string {
  if (!value?.trim()) return "Paste the post's link."
  return embeddablePlatform(value)
    ? true
    : "We can't embed this link. Open the post itself and copy its address from the address bar."
}
