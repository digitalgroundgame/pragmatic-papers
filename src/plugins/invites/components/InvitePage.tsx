import React from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

import { MIN_PASSWORD_LENGTH } from "../state"
import type { InviteRole } from "../types"

import "./InvitePage.css"

/** "a writer", "an editor". */
export const withArticle = (label: string): string =>
  `${/^[aeiou]/i.test(label) ? "an" : "a"} ${label.toLowerCase()}`

export type InvitePageProps = {
  siteName: string
  /** Where the form posts: the accept endpoint. */
  action: string
  /** The admin's login, sending them back here once signed in. */
  loginHref: string
} & (
  | { kind: "closed"; message: string }
  | {
      kind: "open"
      token: string
      role: InviteRole
      /** The only address that can accept, when the invite names one. */
      email?: string | null
      /** Who's signed in, when someone is: they accept into that account. */
      signedInAs?: { name?: string | null; email?: string | null } | null
      error?: string | null
    }
)

/**
 * The page an invite link opens: what the role does, then a form that makes the account, or,
 * for someone signed in, a button that adds the role to theirs. A plain form posting to the
 * accept endpoint, so the page needs no client code of its own.
 */
export function InvitePage(props: InvitePageProps): React.JSX.Element {
  if (props.kind === "closed") {
    return (
      <div className="invite-page">
        <h1 className="invite-page__title">Invite unavailable</h1>
        <Alert>
          <AlertDescription>{props.message}</AlertDescription>
        </Alert>
      </div>
    )
  }

  const { siteName, action, loginHref, token, role, email, signedInAs, error } = props
  return (
    <div className="invite-page">
      <h1 className="invite-page__title">
        Join {siteName} as {withArticle(role.label)}
      </h1>
      <p className="invite-page__lede">{role.description}</p>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn&apos;t accept the invite</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <form method="post" action={action} className="invite-page__form">
        <input type="hidden" name="token" value={token} />
        {signedInAs ? (
          <>
            <input type="hidden" name="intent" value="accept" />
            <p className="invite-page__note">
              You&apos;re signed in as <strong>{signedInAs.name || signedInAs.email}</strong>
              {signedInAs.name && signedInAs.email ? ` (${signedInAs.email})` : null}. Accepting
              adds the {role.label.toLowerCase()} role to this account.
            </p>
            <Button type="submit" size="lg">
              Accept invite
            </Button>
          </>
        ) : (
          <>
            <input type="hidden" name="intent" value="create" />
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="invite-name">Name</FieldLabel>
                <Input id="invite-name" name="name" autoComplete="name" required />
                <FieldDescription>As it should appear on your byline.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="invite-email">Email</FieldLabel>
                <Input
                  id="invite-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  defaultValue={email ?? undefined}
                  readOnly={Boolean(email)}
                />
                {email ? (
                  <FieldDescription>This invite is for this address.</FieldDescription>
                ) : null}
              </Field>
              <Field>
                <FieldLabel htmlFor="invite-password">Password</FieldLabel>
                <Input
                  id="invite-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD_LENGTH}
                  required
                />
                <FieldDescription>
                  At least {MIN_PASSWORD_LENGTH} characters. You can link Google or Discord to sign
                  in with later, from your account.
                </FieldDescription>
              </Field>
            </FieldGroup>
            <Button type="submit" size="lg">
              Create account
            </Button>
            <p className="invite-page__note">
              Already have an account? <a href={loginHref}>Sign in</a>, then open this link again.
            </p>
          </>
        )}
      </form>
    </div>
  )
}
