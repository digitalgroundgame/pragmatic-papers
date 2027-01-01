import type { CollectionConfig, JoinField } from "payload"

import { admin } from "@/access/collections"
import { adminFieldLevel } from "@/access/fields"
import type { OwnedPiece } from "@/payload-types"

import { recordOwnership } from "./hooks"

const never = (): boolean => false
const fixedOnceMade = { update: never }
const isRevoked = (data: Partial<OwnedPiece>): boolean => data?.revoked === true

/** For what the site fills in: code that gives a piece overrides access. */
const setBySite = { create: never, update: never }

/**
 * Which reader has which card piece, when they got it and why. Off the sidebar: admins reach it
 * from a user's record (`ownedPiecesField`). Nobody else can read it, since a piece can be a
 * thank-you for something private: `/api/card/owned` tells readers about their own.
 *
 * There's a row for each time a piece was given, since each can be taken back on its own: someone
 * has a piece while any of its rows isn't revoked. A row that's revoked stays.
 */
export const OwnedPieces: CollectionConfig = {
  slug: "owned-pieces",
  labels: { singular: "Owned piece", plural: "Owned pieces" },
  admin: {
    group: false,
    defaultColumns: ["user", "piece", "source", "givenAt", "revoked"],
  },
  access: { read: admin, create: admin, update: admin, delete: admin },
  // An achievement gives a piece once. Rows without one aren't covered: nulls are all different.
  indexes: [{ fields: ["user", "piece", "achievement"], unique: true }],
  hooks: { beforeChange: [recordOwnership] },
  fields: [
    {
      name: "user",
      type: "relationship",
      relationTo: "users",
      required: true,
      index: true,
      access: fixedOnceMade,
    },
    {
      name: "piece",
      type: "relationship",
      relationTo: "card-pieces",
      required: true,
      index: true,
      access: fixedOnceMade,
      // Achievements give pins out.
      filterOptions: { kind: { not_equals: "pin" } },
      admin: {
        description:
          "They can use it on their card unless it's Not out yet, whoever else it's open to.",
      },
    },
    {
      name: "note",
      label: "What it's for",
      type: "textarea",
      maxLength: 300,
      admin: { description: "Only admins see this. The reader doesn't." },
    },
    {
      name: "source",
      label: "How they got it",
      type: "select",
      required: true,
      defaultValue: "given",
      options: [
        { label: "Given by staff", value: "given" },
        { label: "Earned", value: "earned" },
        { label: "Bought", value: "bought" },
      ],
      access: setBySite,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "achievement",
      type: "relationship",
      relationTo: "achievements",
      access: setBySite,
      admin: {
        readOnly: true,
        position: "sidebar",
        condition: (data) => data?.source === "earned",
      },
    },
    {
      name: "givenAt",
      label: "Since",
      type: "date",
      access: setBySite,
      admin: {
        readOnly: true,
        position: "sidebar",
        description: "Empty when nobody wrote it down.",
        date: { pickerAppearance: "dayAndTime" },
      },
    },
    {
      name: "givenBy",
      type: "relationship",
      relationTo: "users",
      access: setBySite,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "revoked",
      label: "Taken back",
      type: "checkbox",
      defaultValue: false,
      admin: {
        description: "Takes the piece off their card too. Untick it to give it back.",
        condition: (_data, _siblingData, { operation }) => operation === "update",
      },
    },
    {
      name: "revokedReason",
      label: "Why it was taken back",
      type: "textarea",
      validate: (value: unknown, { siblingData }: { siblingData: Record<string, unknown> }) =>
        siblingData.revoked && !(typeof value === "string" && value.trim())
          ? "Give a reason for taking it back."
          : true,
      admin: { condition: isRevoked },
    },
    {
      name: "revokedAt",
      label: "Taken back on",
      type: "date",
      access: setBySite,
      admin: {
        readOnly: true,
        position: "sidebar",
        condition: isRevoked,
        date: { pickerAppearance: "dayAndTime" },
      },
    },
    {
      name: "revokedBy",
      label: "Taken back by",
      type: "relationship",
      relationTo: "users",
      access: setBySite,
      admin: { readOnly: true, position: "sidebar", condition: isRevoked },
    },
  ],
}

/** On Users: the pieces they have, where an admin gives one or takes one back. */
export const ownedPiecesField: JoinField = {
  name: "ownedPieces",
  label: "Card pieces",
  type: "join",
  collection: "owned-pieces",
  on: "user",
  defaultSort: "-givenAt",
  access: { read: adminFieldLevel },
  admin: {
    allowCreate: true,
    defaultColumns: ["piece", "source", "givenAt", "revoked"],
    description:
      "What they can use on their card besides the pieces everyone can. Give one with Add new, or open one to take it back.",
  },
}
