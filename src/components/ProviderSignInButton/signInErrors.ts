/** What Better Auth puts in `?error=` when a sign-in comes back without a session. */
const SIGN_IN_ERRORS: Record<string, string> = {
  email_not_found: "That provider didn't share an email address, so we can't sign you in with it.",
  signup_disabled: "New accounts can't be made right now.",
  unable_to_create_user:
    "We couldn't make an account with that sign-in. The provider needs to have verified your email address.",
  account_not_linked:
    "That address already signed in with another provider, which this one couldn't confirm. Use the one you signed in with before.",
}
export const SIGN_IN_FAILED = "Sign-in didn't complete. Try again."

/** What to tell someone a provider sent back with `?error=<code>`. */
export const signInErrorMessage = (code: string): string => SIGN_IN_ERRORS[code] ?? SIGN_IN_FAILED
