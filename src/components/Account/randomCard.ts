import {
  CARD_FOLDS,
  CARD_INKS,
  CARD_PIECE_AGES,
  CARD_WEAR,
  type CardDesign,
  type CardWearName,
  drawable,
  markOf,
  MOST_MARKS,
  paperOf,
  PLASTIC,
  trimOf,
} from "./cardDesign"
import { type CardPieces, pieceFor, type PublishedPiece } from "./cardPieces"
import { placeOf } from "./wearPictures"

const keys = <Name extends string>(list: Record<Name, unknown>) => Object.keys(list) as Name[]

export const keysOfKind = (pieces: CardPieces, kind: PublishedPiece["kind"]): string[] =>
  Object.keys(pieces).filter((key) => pieceFor(pieces, kind, key))

/** Any mix of the pieces, for Storybook's randomize button. Wear is rarer, so most cards stay legible. */
export function randomCard(pieces: CardPieces, random: () => number = Math.random): CardDesign {
  const pick = <Item>(items: Item[]) => items[Math.floor(random() * items.length)]!
  const maybe = <Item>(chance: number, items: Item[]) =>
    random() < chance ? pick(items) : undefined
  const bag = keysOfKind(pieces, "mark")
  const marks = Array.from(
    { length: pick([0, 1, 2, 2, MOST_MARKS]) },
    () => bag.splice(Math.floor(random() * bag.length), 1)[0]!,
  )
  const paper = pick([PLASTIC, ...keysOfKind(pieces, "paper")])
  const { porous, theme } = paperOf({ paper, pieces })
  const wear = porous ? keys(CARD_WEAR).filter((): boolean => random() < 0.25) : []
  const between = ([least, most]: readonly [number, number]) =>
    Math.round(least + random() * (most - least))
  const placed: CardDesign["placed"] = {}
  for (const name of wear) {
    const layer = CARD_WEAR[name]
    placed[name] = {
      ...("slides" in layer && { x: between(layer.slides.x), y: between(layer.slides.y) }),
      ...("scales" in layer && { scale: between(layer.scales) }),
    }
  }
  // White would vanish on pale paper.
  const visible = keys(CARD_INKS).filter((ink) => ink !== "white" || theme === "dark")
  const inks: CardDesign["inks"] = {}
  for (const mark of marks) if (markOf(mark, pieces).ink) inks[mark] = pick(visible)
  const ages: CardDesign["ages"] = {}
  for (const mark of marks)
    if (markOf(mark, pieces).kind === "stuck") ages[mark] = pick(keys(CARD_PIECE_AGES))
  return {
    paper,
    trim: maybe(0.7, keysOfKind(pieces, "trim")),
    corners: maybe(0.3, keysOfKind(pieces, "corners")),
    perforation: maybe(0.75, keysOfKind(pieces, "perforation")),
    marks,
    inks,
    ages,
    pieces,
    wear,
    placed,
    fold: wear.includes("folds") ? pick(keys(CARD_FOLDS)) : undefined,
  }
}

/** A card in words, to say which one looks wrong, with how far its wear moved across and down, and its size. */
export function describeCard(design: CardDesign): string {
  // A piece can be taken down after the card was put together.
  const { corners, perforation, marks, wear, pieces } = drawable(design)
  const named = (key: string | undefined) => key && (pieces?.[key]?.name ?? key)
  const moved = (name: CardWearName) => {
    const { x, y, scale } = placeOf(design, name)
    return (x || y ? ` (${x}, ${y})` : "") + (scale === 100 ? "" : ` at ${scale}%`)
  }
  const folded = (name: CardWearName) =>
    CARD_WEAR[name].label +
    (name === "folds" && design.fold ? ` ${CARD_FOLDS[design.fold].label}` : "")
  return [
    paperOf(design).label,
    trimOf(design)?.label,
    named(corners),
    named(perforation),
    ...(marks ?? []).map((mark) => {
      const ink = design.inks?.[mark]
      const age = design.ages?.[mark]
      return (
        markOf(mark, pieces).label +
        (ink ? ` in ${CARD_INKS[ink].label.toLowerCase()}` : "") +
        (age ? `, ${CARD_PIECE_AGES[age].label.toLowerCase()}` : "")
      )
    }),
    ...(wear ?? []).map((name) => folded(name) + moved(name)),
  ]
    .filter(Boolean)
    .join(" · ")
}
