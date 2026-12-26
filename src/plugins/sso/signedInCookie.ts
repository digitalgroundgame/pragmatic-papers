import { DEFAULT_SIGNED_IN_COOKIE } from "./constants"

/**
 * Whether the page's own scripts can see that someone is signed in through a provider. Staff
 * who logged in with a password don't get this cookie.
 */
export const hasSignedInCookie = (cookie: string = DEFAULT_SIGNED_IN_COOKIE): boolean =>
  document.cookie.split(";").some((pair) => pair.trim().startsWith(`${cookie}=`))
