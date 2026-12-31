import {
  CARD_CORNERS,
  CARD_FOLDS,
  CARD_INKS,
  CARD_MARKS,
  CARD_PAPERS,
  CARD_PERFORATIONS,
  CARD_PIECE_AGES,
  CARD_TRIMS,
  CARD_WEAR,
  type CardDesign,
  type CardWearName,
  markOf,
  MOST_MARKS,
  ownPiece,
  paperOf,
  trimOf,
} from "./cardDesign"
import { placeOf } from "./wearPictures"

const keys = <Name extends string>(list: Record<Name, unknown>) => Object.keys(list) as Name[]

/** Any mix of layers, for Storybook's randomize button. Wear is rarer, so most cards stay legible. */
export function randomCard(random: () => number = Math.random): CardDesign {
  const pick = <Item>(items: Item[]) => items[Math.floor(random() * items.length)]!
  const maybe = <Item>(chance: number, items: Item[]) =>
    random() < chance ? pick(items) : undefined
  const bag = keys(CARD_MARKS)
  const marks = Array.from(
    { length: pick([0, 1, 2, 2, 3, MOST_MARKS]) },
    () => bag.splice(Math.floor(random() * bag.length), 1)[0]!,
  )
  const paper = pick(keys(CARD_PAPERS))
  const wear = CARD_PAPERS[paper].porous
    ? keys(CARD_WEAR).filter((): boolean => random() < 0.25)
    : []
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
  const visible = keys(CARD_INKS).filter(
    (ink) => ink !== "white" || CARD_PAPERS[paper].theme === "dark",
  )
  const inks: CardDesign["inks"] = {}
  for (const mark of marks) if (markOf(mark).ink) inks[mark] = pick(visible)
  const ages: CardDesign["ages"] = {}
  for (const mark of marks)
    if (markOf(mark).kind === "stuck") ages[mark] = pick(keys(CARD_PIECE_AGES))
  return {
    paper,
    trim: maybe(0.7, keys(CARD_TRIMS)),
    corners: maybe(0.3, keys(CARD_CORNERS)),
    perforation: maybe(0.75, keys(CARD_PERFORATIONS)),
    marks,
    inks,
    ages,
    wear,
    placed,
    fold: wear.includes("folds") ? pick(keys(CARD_FOLDS)) : undefined,
  }
}

/** A card in words, to say which one looks wrong, with how far its wear moved across and down, and its size. */
export function describeCard(design: CardDesign): string {
  const { corners, perforation, marks, wear } = design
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
    corners && `${ownPiece(CARD_CORNERS, corners)?.label ?? corners} corners`,
    perforation && (ownPiece(CARD_PERFORATIONS, perforation)?.label ?? perforation),
    ...(marks ?? []).map((mark) => {
      const ink = design.inks?.[mark]
      const age = design.ages?.[mark]
      return (
        markOf(mark, design.pieces).label +
        (ink ? ` in ${CARD_INKS[ink].label.toLowerCase()}` : "") +
        (age ? `, ${CARD_PIECE_AGES[age].label.toLowerCase()}` : "")
      )
    }),
    ...(wear ?? []).map((name) => folded(name) + moved(name)),
  ]
    .filter(Boolean)
    .join(" · ")
}
