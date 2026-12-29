import { createHash, timingSafeEqual } from "node:crypto"

/** Whether a request carries `Authorization: Bearer <secret>`. False when `secret` is unset. */
export function hasBearer(
  request: { headers?: Pick<Headers, "get"> },
  secret: string | undefined,
): boolean {
  const header = request.headers?.get("authorization")
  if (!secret || !header?.startsWith("Bearer ")) return false
  // Hashing first gives both sides the same length, which timingSafeEqual requires.
  const digest = (value: string) => createHash("sha256").update(value).digest()
  return timingSafeEqual(digest(header.slice("Bearer ".length)), digest(secret))
}
