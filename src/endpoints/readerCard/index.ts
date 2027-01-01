import type { Endpoint, PayloadHandler, PayloadRequest } from "payload"

import {
  canUse,
  keysOf,
  parseDesign,
  type SavedDesign,
  withoutUnusable,
} from "@/collections/ReaderCards/design"
import type { CardPieces } from "@/components/Account/cardPieces"
import { findCardPieces } from "@/components/Account/findCardPieces"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import type { OwnedPiece, User } from "@/payload-types"
import { ssoOptions } from "@/plugins/signIn"
import { getSignedInUser } from "@/plugins/sso"
import { getSiteURL } from "@/utilities/getURL"
import { isResolved, relationshipId } from "@/utilities/relationships"

/** The signed-in reader's own card. */
export interface MyCard {
  /** Null until they design one. */
  design: SavedDesign | null
  pieces: CardPieces
}

const message = (text: string, status: number) => Response.json({ message: text }, { status })

const open = { availability: { equals: "open" } }

const ofUser = (user: User["id"]) => ({ user: { equals: user } })

const findOwned = async (req: PayloadRequest, user: User["id"], depth: 0 | 1) =>
  (
    await req.payload.find({
      collection: "owned-pieces",
      where: { and: [ofUser(user), { revoked: { not_equals: true } }] },
      depth,
      pagination: false,
      overrideAccess: true,
      req,
    })
  ).docs

const out = { availability: { not_equals: "unreleased" } }

/** What a reader can use: the pieces everyone can, and their own that are out. */
async function usablePieces(
  req: PayloadRequest,
  user: User["id"],
  keys?: string[],
): Promise<CardPieces> {
  const own = (await findOwned(req, user, 0)).map(({ piece }) => relationshipId(piece))
  return findCardPieces(
    req.payload,
    {
      and: [
        own.length ? { or: [open, { and: [out, { id: { in: own } }] }] } : open,
        keys ? { key: { in: keys } } : { kind: { not_equals: "pin" } },
      ],
    },
    req,
  )
}

/** A piece the signed-in reader has. */
export interface MyPiece {
  /** What `pieces` has it under. */
  key: string
  source: OwnedPiece["source"]
  /** Null when nobody wrote it down. */
  givenAt: string | null
  /** What gave it, for one they earned. */
  achievement: { id: number; name: string } | null
}

export interface MyPieces {
  /** The newest first. */
  owned: MyPiece[]
  pieces: CardPieces
}

/** Each piece once, from when they first got it. The note isn't in it: that's for admins. */
async function listOwned(req: PayloadRequest, user: User["id"]): Promise<Response> {
  const all = (await findOwned(req, user, 1)).flatMap(({ piece, source, givenAt, achievement }) => {
    if (!isResolved(piece) || piece.availability === "unreleased") return []
    return [
      {
        key: piece.key,
        source,
        givenAt: givenAt ?? null,
        achievement: isResolved(achievement)
          ? { id: achievement.id, name: achievement.name }
          : null,
      },
    ]
  })
  const owned = all
    // No date counts as the earliest.
    .sort((a, b) => (a.givenAt ?? "").localeCompare(b.givenAt ?? ""))
    .filter(({ key }, index) => all.findIndex((other) => other.key === key) === index)
    .reverse()
  const pieces = owned.length
    ? await findCardPieces(req.payload, { key: { in: owned.map(({ key }) => key) } }, req)
    : {}
  return Response.json({ owned, pieces } satisfies MyPieces)
}

/** Runs `act` for whoever is signed in. Nothing in a request can name anyone else. */
const mine =
  (
    act: (req: PayloadRequest, user: User["id"]) => Promise<Response>,
    { write }: { write: boolean },
  ): PayloadHandler =>
  async (req) => {
    if (!(await experimentOn({ payload: req.payload, req }, "cardDesigner"))) {
      return message("Not Found", 404)
    }
    // A browser always names the page's origin on a write.
    if (write && req.headers.get("origin") !== new URL(getSiteURL()).origin) {
      return message("Forbidden", 403)
    }
    const user = (await getSignedInUser(req, ssoOptions)) as unknown as User | null
    return user ? act(req, user.id) : message("Sign in first.", 401)
  }

const nothing: MyCard = { design: null, pieces: {} }

async function readCard(req: PayloadRequest, user: User["id"]): Promise<Response> {
  const { docs } = await req.payload.find({
    collection: "reader-cards",
    where: ofUser(user),
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const saved = parseDesign(docs[0]?.design)
  if (!saved) return Response.json(nothing)
  const pieces = await usablePieces(req, user, keysOf(saved))
  const design = withoutUnusable(saved, pieces)
  return Response.json(design ? ({ design, pieces } satisfies MyCard) : nothing)
}

async function saveCard(req: PayloadRequest, user: User["id"]): Promise<Response> {
  const design = parseDesign(await req.json?.().catch(() => null))
  if (!design) return message("That isn't a card we can save.", 400)
  const pieces = await usablePieces(req, user, keysOf(design))
  if (!canUse(design, pieces)) {
    return message("One of these pieces isn't available any more. Pick another.", 400)
  }
  const { docs } = await req.payload.update({
    collection: "reader-cards",
    where: ofUser(user),
    data: { design: { ...design } },
    depth: 0,
    overrideAccess: true,
    req,
  })
  if (!docs.length) {
    await req.payload.create({
      collection: "reader-cards",
      data: { user, design: { ...design } },
      depth: 0,
      overrideAccess: true,
      req,
    })
  }
  return Response.json({ design, pieces } satisfies MyCard)
}

async function removeCard(req: PayloadRequest, user: User["id"]): Promise<Response> {
  await req.payload.delete({
    collection: "reader-cards",
    where: ofUser(user),
    overrideAccess: true,
    req,
  })
  return Response.json(nothing)
}

/**
 * The signed-in reader's card, for the account page, and the pieces they can make it from.
 * Payload endpoints, since members aren't `req.user`.
 */
export const readerCardEndpoints: Endpoint[] = [
  { path: "/card/mine", method: "get", handler: mine(readCard, { write: false }) },
  { path: "/card/mine", method: "put", handler: mine(saveCard, { write: true }) },
  { path: "/card/mine", method: "delete", handler: mine(removeCard, { write: true }) },
  {
    path: "/card/pieces",
    method: "get",
    handler: mine(async (req, user) => Response.json(await usablePieces(req, user)), {
      write: false,
    }),
  },
  { path: "/card/owned", method: "get", handler: mine(listOwned, { write: false }) },
]
