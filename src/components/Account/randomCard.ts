import {
  CARD_CORNERS,
  CARD_MARKS,
  CARD_PAPERS,
  CARD_PERFORATIONS,
  CARD_TRIMS,
  CARD_WEAR,
  type CardDesign,
} from "./cardDesign"

const keys = <Name extends string>(list: Record<Name, unknown>) => Object.keys(list) as Name[]

/** Any mix of layers, for Storybook's randomize button. Wear is rarer, so most cards stay legible. */
export function randomCard(random: () => number = Math.random): CardDesign {
  const pick = <Item>(items: Item[]) => items[Math.floor(random() * items.length)]!
  const maybe = <Item>(chance: number, items: Item[]) =>
    random() < chance ? pick(items) : undefined
  const bag = keys(CARD_MARKS)
  const marks = Array.from(
    { length: pick([0, 1, 2, 2, 3]) },
    () => bag.splice(Math.floor(random() * bag.length), 1)[0]!,
  )
  const paper = pick(keys(CARD_PAPERS))
  return {
    paper,
    trim: maybe(0.7, keys(CARD_TRIMS)),
    corners: maybe(0.3, keys(CARD_CORNERS)),
    perforation: maybe(0.75, keys(CARD_PERFORATIONS)),
    marks,
    wear: CARD_PAPERS[paper].porous ? keys(CARD_WEAR).filter((): boolean => random() < 0.25) : [],
  }
}

/** A card in words, to say which one looks wrong. */
export function describeCard({
  paper,
  trim,
  corners,
  perforation,
  marks,
  wear,
}: CardDesign): string {
  return [
    CARD_PAPERS[paper].label,
    trim && CARD_TRIMS[trim].label,
    corners && `${CARD_CORNERS[corners].label} corners`,
    perforation && CARD_PERFORATIONS[perforation].label,
    ...(marks ?? []).map((mark) => CARD_MARKS[mark].label),
    ...(wear ?? []).map((name) => CARD_WEAR[name].label),
  ]
    .filter(Boolean)
    .join(" · ")
}
