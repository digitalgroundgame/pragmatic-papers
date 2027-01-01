import path from "path"
import { fileURLToPath } from "url"

import type { CollectionConfig, Condition, NumberField, TextField } from "payload"

import { admin } from "@/access/collections"
import { isEditor } from "@/access/roles"

import { setRewardsOnPublish } from "../OwnedPieces/defaultRewards"
import { keepOwnedPieces } from "../OwnedPieces/hooks"
import { editorOrPublisher, readPieces } from "./access"
import { revalidateCards, revalidateCardsDelete } from "./hooks/revalidateCards"

const dirname = path.dirname(fileURLToPath(import.meta.url))

type Kind = "paper" | "trim" | "corners" | "perforation" | "mark" | "pin"

const isKind =
  (...kinds: Kind[]): Condition =>
  (data) =>
    kinds.includes(data?.kind)

const isInk = (data: unknown): boolean => {
  const { kind, finish } = (data ?? {}) as { kind?: Kind; finish?: string }
  return kind === "mark" && finish === "ink"
}

/** Required on the kinds of piece that have the field, which is hidden on the others. */
const requiredFor =
  (kind: Kind, message: string) =>
  (value: unknown, { data }: { data: unknown }): true | string =>
    (data as { kind?: Kind }).kind !== kind ||
    (value !== null && value !== undefined && value !== "")
      ? true
      : message

/** These colors end up in a style attribute, so nothing but a hex color gets through. */
export const validateHexColor = (value: string | null | undefined): true | string =>
  !value || /^#[0-9a-f]{6}$/i.test(value) ? true : "Use a hex color with six digits, like #1f1c18."

export const validateKey = (value: string | null | undefined): true | string =>
  value && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
    ? true
    : "Use lowercase letters, numbers and single dashes, like gold-seal."

const colorField = (
  name: string,
  label: string,
  description: string,
  condition: Condition,
): TextField => ({
  name,
  label,
  type: "text",
  validate: validateHexColor,
  admin: { condition, description, placeholder: "#1f1c18", width: "50%" },
})

const pixelsField = (
  name: string,
  label: string,
  kind: Kind,
  description: string,
  required = false,
): NumberField => ({
  name,
  label,
  type: "number",
  min: 1,
  max: 2000,
  validate: (value: unknown, { data }: { data: unknown }) => {
    const given = required ? requiredFor(kind, "Say how many pixels.")(value, { data }) : true
    if (given !== true || typeof value !== "number") return given
    return value >= 1 && value <= 2000 ? true : "Use a number from 1 to 2000."
  },
  admin: { condition: isKind(kind), description },
})

/**
 * What a reader's card is put together from: papers, trims, corners, perforations, marks (seals,
 * stamps, stickers) and the pins of achievements. Not wear: how a fold or tear moves and grows is
 * drawn to fit its picture, so those stay together in the site's code.
 * The pictures are made in the private card-art repository, whose publish
 * script creates and updates the pieces it lists by `key`, over the REST API with `CARDS_PUBLISH_KEY`.
 */
export const CardPieces: CollectionConfig = {
  slug: "card-pieces",
  labels: { singular: "Card piece", plural: "Cards" },
  access: {
    create: editorOrPublisher,
    delete: admin,
    read: readPieces,
    update: editorOrPublisher,
  },
  admin: {
    group: "Content",
    useAsTitle: "name",
    defaultColumns: ["filename", "name", "kind", "availability", "updatedAt"],
    description:
      "The papers, trims, corners, perforations, marks and pins readers' cards are made of. Pieces from the card art repository are replaced each time it publishes, so change those there. Ones you add here are left alone.",
  },
  defaultSort: "name",
  hooks: {
    afterChange: [revalidateCards, setRewardsOnPublish],
    beforeDelete: [keepOwnedPieces],
    afterDelete: [revalidateCardsDelete],
  },
  fields: [
    { name: "name", type: "text", required: true, maxLength: 60 },
    {
      name: "key",
      type: "text",
      required: true,
      unique: true,
      validate: validateKey,
      access: { update: () => false },
      admin: {
        description:
          "What cards know this piece by, like gold-seal. Fixed once it's saved, so the piece can be renamed.",
      },
    },
    {
      name: "kind",
      type: "select",
      required: true,
      defaultValue: "mark",
      index: true,
      options: [
        { label: "Paper", value: "paper" },
        { label: "Trim", value: "trim" },
        { label: "Corners", value: "corners" },
        { label: "Perforation", value: "perforation" },
        { label: "Mark", value: "mark" },
        { label: "Pin", value: "pin" },
      ],
      access: { update: () => false },
      admin: {
        description:
          "Paper is what the card is made of, a trim runs along its edge, corners hold it from behind, over any trim, and a perforation is the line of holes between its two parts. A mark goes on top: a seal, stamp or sticker. A pin is an achievement's badge. Fixed once it's saved.",
      },
    },
    {
      name: "availability",
      label: "Who can use it",
      type: "select",
      required: true,
      defaultValue: "unreleased",
      index: true,
      options: [
        { label: "Not out yet", value: "unreleased" },
        { label: "Everyone", value: "open" },
        { label: "Given as a reward", value: "reward" },
        { label: "For sale", value: "sale" },
      ],
      // The publish script can't put a piece out: that's for a person to decide.
      access: {
        create: ({ req }) => isEditor(req.user),
        update: ({ req }) => isEditor(req.user),
      },
      admin: {
        // Not `isKind`: editing several at once has no kind, and this is how they're put out together.
        condition: (data) => data?.kind !== "pin",
        description:
          "Everyone can pick it when they design their card. A reward, or one for sale, is only for readers who have it, but anyone can find its picture. Only editors can see one that isn't out, and it comes off the cards that have it.",
      },
    },
    {
      name: "tone",
      type: "select",
      options: [
        { label: "Light, with dark text", value: "light" },
        { label: "Dark, with light text", value: "dark" },
      ],
      validate: requiredFor("paper", "Say whether the paper is light or dark."),
      admin: {
        condition: isKind("paper"),
        description: "A card looks the same in the site's light and dark themes.",
      },
    },
    pixelsField(
      "tileSize",
      "Repeats every",
      "paper",
      "Width in pixels. The picture should be twice this wide, so it stays sharp. Leave it empty for one picture that covers the whole card.",
    ),
    {
      type: "row",
      fields: [
        colorField("textColor", "Text color", "Names and numbers.", isKind("paper")),
        colorField("mutedColor", "Small text color", "Dates and labels.", isKind("paper")),
      ],
    },
    {
      name: "porous",
      label: "Soaks up ink",
      type: "checkbox",
      defaultValue: true,
      admin: {
        condition: isKind("paper"),
        description:
          "Paper and cloth do: print sinks in, holes can be punched, and it wears. Untick it for plastic.",
      },
    },
    {
      name: "punched",
      label: "Punched for a binder",
      type: "checkbox",
      defaultValue: false,
      admin: {
        condition: isKind("paper"),
        description:
          "Three holes and a margin line down the side, with the print moved clear of them.",
      },
    },
    {
      name: "finish",
      type: "select",
      options: [
        { label: "Ink, soaked into the paper", value: "ink" },
        { label: "Foil, pressed into the paper", value: "foil" },
        { label: "Embossed, the paper itself raised", value: "embossed" },
        { label: "Postage, a stamp stuck on", value: "postage" },
        { label: "Stuck on, like a sticker or label", value: "stuck" },
        { label: "Wax, thick and on top of everything", value: "wax" },
      ],
      validate: requiredFor("mark", "Say how the mark sits on the paper."),
      admin: {
        condition: isKind("mark"),
        description: "Wear runs over everything but wax, which is too thick.",
      },
    },
    {
      name: "ink",
      label: "Ink color",
      type: "select",
      options: [
        { label: "Black", value: "black" },
        { label: "Blue", value: "blue" },
        { label: "Red", value: "red" },
        { label: "Green", value: "green" },
        { label: "Purple", value: "purple" },
        { label: "White", value: "white" },
      ],
      validate: (value: unknown, { data }: { data: unknown }) =>
        value || !isInk(data) ? true : "Pick an ink.",
      admin: {
        condition: isInk,
        description:
          "Unless a card picks another. Only the picture's shape is used, so its own color doesn't matter. White is for dark paper.",
      },
    },
    pixelsField(
      "size",
      "Height",
      "mark",
      "In pixels on a computer. A phone shows it at half that. The picture should be twice as tall.",
      true,
    ),
    {
      name: "tilt",
      type: "number",
      min: -45,
      max: 45,
      defaultValue: 0,
      admin: {
        condition: isKind("mark"),
        description: "Degrees. Below zero leans left.",
      },
    },
    colorField(
      "totalsColor",
      "Number color on dark paper",
      "The reader's totals, to match the foil. Leave it empty for the paper's own.",
      isKind("trim"),
    ),
    {
      type: "row",
      fields: [
        {
          name: "paleBrightness",
          label: "Brightness on light paper",
          type: "number",
          min: 0.1,
          max: 2,
          admin: {
            condition: isKind("trim", "mark"),
            description: "Foil looks right a little darker there: 0.7, say. Empty is unchanged.",
            step: 0.01,
            width: "50%",
          },
        },
        {
          name: "paleSaturation",
          label: "Saturation on light paper",
          type: "number",
          min: 0,
          max: 3,
          admin: {
            condition: isKind("trim", "mark"),
            description: "Above 1 is stronger color. Empty is unchanged.",
            step: 0.01,
            width: "50%",
          },
        },
      ],
    },
    // The s3Storage plugin adds these two only where S3 is on. Declared here, the schema is the
    // same everywhere, as on Maps.
    {
      name: "prefix",
      type: "text",
      defaultValue: "card-pieces",
      admin: { readOnly: true, hidden: true },
    },
    {
      name: "_objectKey",
      type: "text",
      admin: { readOnly: true, hidden: true },
    },
  ],
  upload: {
    // Inside public/media, the folder a deployment with local storage keeps (dockerfiles/README.md).
    staticDir: path.resolve(dirname, "../../../public/media/card-pieces"),
    // No SVG: it can carry a script, and local storage serves uploads from the site's own origin.
    mimeTypes: ["image/webp", "image/png"],
    // Payload saves every WebP again, at sharp's default quality of 80 unless told otherwise,
    // which shows in the fine lines of the seals.
    formatOptions: { format: "webp", options: { quality: 90 } },
    crop: false,
    focalPoint: false,
    disableLocalStorage: process.env.USE_LOCAL_STORAGE !== "true",
  },
}
