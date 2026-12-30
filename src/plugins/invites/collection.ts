import { randomBytes } from "node:crypto"

import type {
  Access,
  CollectionBeforeChangeHook,
  CollectionConfig,
  DateFieldValidation,
  FieldHook,
  SelectFieldValidation,
} from "payload"

import { acceptEndpoint } from "./endpoints/accept"
import { expiryFrom, INVITES_SLUG, joinURL } from "./state"
import type { InviteDoc, InviteUser, ResolvedInvitesConfig } from "./types"

/** An invite's code: 32 random bytes, unguessable and safe in a URL. */
export const newToken = (): string => randomBytes(32).toString("base64url")

const userOf = (user: unknown): InviteUser | null => (user as InviteUser | null) ?? null

/** Whether `user` can invite to at least one role. */
const invitesAnyone = (config: ResolvedInvitesConfig, user: InviteUser | null): boolean =>
  config.roles.some((role) => config.canInvite(user, role.value))

/**
 * Anyone who can invite sees the invites they made. Managers also see everyone else's, but only
 * for roles they could invite to themselves, so nobody can revive or resend an invite above them.
 */
const ownOrManaged =
  (config: ResolvedInvitesConfig): Access =>
  ({ req }) => {
    const user = userOf(req.user)
    if (!user) return false
    const invitable = config.roles
      .map((role) => role.value)
      .filter((role) => config.canInvite(user, role))
    if (invitable.length === 0) return false
    const own = { createdBy: { equals: user.id } }
    if (!config.isManager(user)) return own
    if (invitable.length === config.roles.length) return true
    return { or: [own, { role: { in: invitable } }] }
  }

/** Stamps a new invite with its code and maker. The code never changes. */
const stampNew: CollectionBeforeChangeHook = ({ data, operation, req }) => {
  if (operation !== "create") return data
  return {
    ...data,
    token: newToken(),
    createdBy: req.user?.id ?? data.createdBy ?? null,
    acceptedAt: null,
    acceptedBy: null,
  }
}

/** An accepted invite is a record: only its note can change. */
const freezeAccepted: CollectionBeforeChangeHook = ({ data, originalDoc, operation }) => {
  if (operation !== "update" || !(originalDoc as InviteDoc | undefined)?.acceptedAt) return data
  const original = originalDoc as InviteDoc
  return {
    ...data,
    role: original.role,
    email: original.email ?? null,
    expiresAt: original.expiresAt,
    revoked: original.revoked ?? false,
  }
}

/**
 * The invites staff send to bring someone in with a role. Each is a link that works once,
 * until it expires or is revoked; the page it opens makes the account (or adds the role to
 * the one they're signed in to). Nobody can invite above what `canInvite` allows.
 */
export function invitesCollection(config: ResolvedInvitesConfig): CollectionConfig {
  const validateRole: SelectFieldValidation = (value, { req, previousValue }) => {
    if (typeof value !== "string" || !value) return "Choose a role."
    if (!config.roles.some((role) => role.value === value)) return "That role can't be invited."
    if (value === previousValue) return true
    if (!config.canInvite(userOf(req.user), value)) {
      return "You can't invite someone to that role."
    }
    return true
  }

  const validateExpiry: DateFieldValidation = (value) => {
    if (!value) return "Choose when it expires."
    const latest = expiryFrom(new Date(), config.maxExpiryDays)
    if (new Date(value).getTime() > new Date(latest).getTime()) {
      return `An invite can last at most ${config.maxExpiryDays} days.`
    }
    return true
  }

  const fillLink: FieldHook = ({ siblingData, req }) => {
    const invite = siblingData as Partial<InviteDoc>
    if (!invite.token || !invite.role) return null
    return joinURL(config, req.payload.config.routes.admin, invite.role, invite.token)
  }

  return {
    slug: INVITES_SLUG,
    labels: { singular: "Invite", plural: "Invites" },
    admin: {
      group: config.adminGroup,
      useAsTitle: "invitee",
      defaultColumns: ["invitee", "role", "email", "expiresAt", "acceptedBy"],
      description:
        "Links that create an account with a role. Each works once, until it expires or is revoked. Copy the link and send it yourself.",
    },
    access: {
      create: ({ req }) => invitesAnyone(config, userOf(req.user)),
      read: ownOrManaged(config),
      update: ownOrManaged(config),
      delete: ownOrManaged(config),
    },
    endpoints: [acceptEndpoint(config)],
    hooks: {
      beforeChange: [stampNew, freezeAccepted],
    },
    fields: [
      {
        name: "invitee",
        type: "text",
        label: "Who it's for",
        required: true,
        admin: { description: "A name or note, so you know who has the link." },
      },
      {
        name: "role",
        type: "select",
        required: true,
        options: config.roles.map(({ value, label }) => ({ value, label })),
        filterOptions: ({ options, req }) =>
          options.filter((option) =>
            config.canInvite(userOf(req.user), typeof option === "string" ? option : option.value),
          ),
        validate: validateRole,
      },
      {
        name: "email",
        type: "email",
        admin: {
          description: "Only this address can accept. Leave empty for whoever has the link.",
        },
      },
      {
        name: "link",
        type: "text",
        virtual: true,
        admin: {
          readOnly: true,
          condition: (data) => Boolean((data as Partial<InviteDoc>).token),
          description: "Copy this and send it. It works once.",
        },
        hooks: { afterRead: [fillLink] },
      },
      {
        name: "token",
        type: "text",
        unique: true,
        index: true,
        admin: { hidden: true },
        access: { update: () => false },
      },
      {
        name: "expiresAt",
        type: "date",
        required: true,
        label: "Expires",
        defaultValue: () => expiryFrom(new Date(), config.expiryDays),
        validate: validateExpiry,
        admin: {
          position: "sidebar",
          date: { pickerAppearance: "dayAndTime" },
        },
      },
      {
        name: "revoked",
        type: "checkbox",
        defaultValue: false,
        admin: {
          position: "sidebar",
          description: "Stops the link working.",
        },
      },
      {
        name: "createdBy",
        type: "relationship",
        relationTo: config.usersSlug,
        label: "Invited by",
        admin: { position: "sidebar", readOnly: true },
        access: { update: () => false },
      },
      {
        name: "acceptedBy",
        type: "relationship",
        relationTo: config.usersSlug,
        label: "Accepted by",
        admin: { position: "sidebar", readOnly: true },
        access: { create: () => false, update: () => false },
      },
      {
        name: "acceptedAt",
        type: "date",
        label: "Accepted",
        admin: {
          position: "sidebar",
          readOnly: true,
          date: { pickerAppearance: "dayAndTime" },
        },
        access: { create: () => false, update: () => false },
      },
    ],
  }
}
