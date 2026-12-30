import { hasBearer } from "@/utilities/hasBearer"

/**
 * Whether a request carries `Authorization: Bearer <PAYLOAD_SECRET>`, for the `/next/*`
 * routes that CI and the other deployment call. False when PAYLOAD_SECRET is unset.
 */
export function hasPayloadSecret(request: Request): boolean {
  return hasBearer(request, process.env.PAYLOAD_SECRET)
}
