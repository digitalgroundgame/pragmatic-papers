import {
  barGroups,
  majorityOf,
  publicGroups,
  refusalForecast,
  votingMembers,
  type PublicGroup,
  type RefusalForecast,
  type WhipCountCandidate,
  type WhipCountData,
  type WhipCountMember,
} from "./model"
import { candidateColor, groupPaint, type Paint } from "./paint"

/** A candidate's public backers and those leaning their way. */
export interface CandidateCount {
  candidate: WhipCountCandidate
  backs: number
  leans: number
  /** What they'd have if those who refused their rival hold to it (`refusalForecast`). */
  forecast: RefusalForecast | null
}

/** A candidate's end of the count, as every drawing of it shows them. */
export interface Side extends CandidateCount {
  /** Their colour, as a theme value (`candidateColor`). */
  color: string
  /** Under their total: "backing, plus 5 leaning" or "publicly backing". */
  detail: string
}

/** One voter's place in the bar. */
export interface Tick {
  member: WhipCountMember
  group: PublicGroup
  paint: Paint
  /** Undeclared: an empty place, which says nothing about which way they'll go. */
  unclaimed: boolean
}

/** What the page, the downloaded picture and the link preview all draw of a count. */
export interface WhipCountLayout {
  voters: WhipCountMember[]
  majority: number
  /** Where the line to win falls along the bar, from 0 to 1. */
  majorityAt: number
  /** The public positions, in legend order. */
  groups: PublicGroup[]
  sides: Side[]
  /** The bar, one tick a voter, in the order it is drawn. */
  ticks: Tick[]
  /** How many have publicly backed a candidate. */
  committed: number
  /** "21 of 40 votes to win". */
  winLine: string
}

export const backingDetail = (leans: number): string =>
  leans > 0 ? `backing, plus ${leans} leaning` : "publicly backing"

/** Lays out a count once, for each renderer to draw in its own medium. */
export function whipCountLayout(data: WhipCountData): WhipCountLayout {
  const voters = votingMembers(data)
  const groups = publicGroups(data)
  const majority = majorityOf(voters.length)
  const size = (stance: "backs" | "leans", candidate: WhipCountCandidate): number =>
    groups.find((g) => g.stance === stance && g.candidate?.id === candidate.id)?.members.length ?? 0
  const sides = data.candidates.map((candidate): Side => {
    const leans = size("leans", candidate)
    return {
      candidate,
      backs: size("backs", candidate),
      leans,
      forecast: refusalForecast(data, candidate),
      color: candidateColor(data, candidate),
      detail: backingDetail(leans),
    }
  })
  const ticks = barGroups(groups).flatMap((group) => {
    const paint = groupPaint(data, group)
    const unclaimed = group.stance === "undeclared"
    return group.members.map((member): Tick => ({ member, group, paint, unclaimed }))
  })
  return {
    voters,
    majority,
    majorityAt: majority / Math.max(voters.length, 1),
    groups,
    sides,
    ticks,
    committed: sides.reduce((sum, side) => sum + side.backs, 0),
    winLine: `${majority} of ${voters.length} votes to win`,
  }
}

/** Ticks of equal width across `width` with `gap` between them, and the line to win's centre. */
export function barGeometry(
  count: number,
  majority: number,
  width: number,
  gap: number,
): { tick: number; x: (index: number) => number; line: number } {
  const tick = (width - gap * (count - 1)) / count
  return { tick, x: (index) => index * (tick + gap), line: majority * (tick + gap) - gap / 2 }
}
