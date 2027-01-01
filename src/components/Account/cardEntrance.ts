/**
 * A card coming together: thrown down, printed, punched, then each piece lands on it. Every move
 * ends where the card already is, so stopping one early leaves the finished card.
 */

/** How long the paper takes to land. Nothing lands on it before then. */
export const PAPER = 950
/** Between one piece's start and the next. They overlap, so the card comes together at once. */
const STAGGER = 70
/** How long to wait for pictures. Past this, a piece may appear after its place does. */
const PICTURES_WAIT = 2500

interface Stage {
  /** The side of the card that shows, which gives where it's hit. */
  front: HTMLElement
  move: (node: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => void
  /** Keeps a piece out of sight until its copy has landed. */
  hide: (node: Element, until: number) => void
  /** A copy of a piece in a layer over the card, which doesn't clip it. Gone once it has landed. */
  lift: (piece: HTMLElement, until: number) => HTMLElement
  thud: (piece: Element, at: number, force: number) => void
}

type Arrival = (stage: Stage, piece: HTMLElement, at: number) => void

/** Words, as if the press ran over them. */
const print: Arrival = ({ move }, piece, at) =>
  move(piece, [{ clipPath: "inset(-10% 100% -20% 0)" }, { clipPath: "inset(-10% 0 -20% 0)" }], {
    delay: at,
    duration: 480,
  })

/** When each letter of the site's animated logo is set, in 60ths of a second (`Logo/wordmark.json`). */
const LETTERS = [9, 11, 12, 17, 20, 23, 26, 29, 32, 35, 38, 41, 44, 47, 50, 51, 52, 53]
/** Where the logo's square starts and ends there, in the drawing's units, by 60ths of a second. */
const SQUARE: [frame: number, left: number, right: number][] = [
  [0, 0, 0],
  [7, 0, 22.8],
  [9, 0, 22.8],
  [14, 15.9, 22.8],
  [16, 15.9, 22.8],
  [17.5, 21, 27.95],
  [19, 21, 27.95],
  [20.5, 26, 32.95],
  [22, 26, 32.95],
  [23.5, 31.2, 38.15],
  [25, 31.2, 38.15],
  [26.5, 36.45, 43.4],
  [28, 36.45, 43.4],
  [29.5, 43.05, 50],
  [31, 43.05, 50],
  [32.5, 48.3, 55.25],
  [34, 48.3, 55.25],
  [35.5, 52.4, 59.35],
  [37, 52.4, 59.35],
  [38.5, 54.95, 61.9],
  [40, 54.95, 61.9],
  [42.5, 62.23, 69.18],
]
const FRAME = 1000 / 60

/** The logo draws itself as the site's animated one does: its square hops along, setting letters. */
const typeset: Arrival = ({ move, hide }, logo, at) => {
  const square = logo.querySelector(".fill-brand")
  if (!square) return
  const [end, left, right] = SQUARE.at(-1)!
  move(
    square,
    SQUARE.map(([frame, l, r]) => {
      const scale = (r - l) / (right - left)
      return {
        offset: frame / end,
        transform: `translateX(${l - left * scale}px) scaleX(${scale})`,
        easing: "cubic-bezier(.42,0,.4,1)",
      }
    }),
    { delay: at, duration: end * FRAME },
  )
  // They're drawn from the last to the first.
  const letters = [...square.parentElement!.children].filter((each) => each !== square).reverse()
  letters.forEach((letter, i) => hide(letter, at + (LETTERS[i] ?? 0) * FRAME))
}

/** A total rolls up like a number stamp's. */
const roll: Arrival = ({ move }, piece, at) =>
  move(
    piece,
    [
      { transform: "perspective(300px) translateY(45%) rotateX(-100deg)", opacity: 0 },
      { opacity: 1, offset: 0.35 },
      { transform: "perspective(300px) rotateX(12deg)", offset: 0.7 },
      { transform: "perspective(300px) rotateX(0)", opacity: 1 },
    ],
    { delay: at, duration: 460, easing: "ease-out" },
  )

/** The line is punched hole by hole. */
const punch: Arrival = ({ move, front }, piece, at) =>
  move(piece, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], {
    delay: at,
    duration: 760,
    easing: `steps(${Math.max(1, Math.round(front.offsetWidth / 14))})`,
  })

/** Ink presses in from edge to edge, wet and dark, then dries. */
const stamp: Arrival = ({ move, thud }, piece, at) => {
  move(piece, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], {
    delay: at,
    duration: 240,
  })
  move(piece, [{ scale: "1.05" }, { scale: "1" }], {
    delay: at,
    duration: 200,
    easing: "ease-in",
  })
  move(piece, [{ filter: "brightness(.45) blur(.6px)" }, { filter: "brightness(1) blur(0)" }], {
    delay: at + 240,
    duration: 560,
    easing: "ease-out",
  })
  thud(piece, at, 1)
}

/** The paper swells into a seal. */
const press: Arrival = ({ move, thud }, piece, at) => {
  move(
    piece,
    [
      { opacity: 0, transform: "scale(.93)", filter: "blur(5px) contrast(.6)" },
      { transform: "scale(1.045)", filter: "blur(.6px) contrast(1.9)", offset: 0.38 },
      { transform: "scale(1)", filter: "blur(0) contrast(1.35)", offset: 0.6 },
      { opacity: 1, transform: "scale(1)", filter: "blur(0) contrast(1)" },
    ],
    { delay: at, duration: 1000, easing: "ease-in" },
  )
  thud(piece, at + 180, 1.2)
}

/** A sticker, a stamp or wax flutters down and is pressed flat. */
const flutter: Arrival = ({ move, lift, thud }, piece, at) => {
  move(
    lift(piece, at + 1150),
    [
      {
        transform:
          "translate3d(-70px, -120px, 420px) rotateX(40deg) rotateY(-50deg) rotateZ(-30deg)",
        opacity: 0,
      },
      { opacity: 1, offset: 0.18 },
      {
        transform: "translate3d(46px, -50px, 250px) rotateX(-24deg) rotateY(38deg) rotateZ(14deg)",
        offset: 0.38,
        easing: "ease-in-out",
      },
      {
        transform: "translate3d(-22px, -10px, 90px) rotateX(16deg) rotateY(-24deg) rotateZ(-6deg)",
        offset: 0.68,
        easing: "ease-in",
      },
      { transform: "translate3d(0, 0, 0)", offset: 0.86 },
      { transform: "translate3d(0, 0, 0) scale(.965)", offset: 0.92 },
      { transform: "translate3d(0, 0, 0)", opacity: 1 },
    ],
    { delay: at, duration: 1150 },
  )
  thud(piece, at + 1000, 0.5)
}

/** The picture is dealt onto the card, then develops like an instant print. */
const deal: Arrival = ({ move, lift, thud }, piece, at) => {
  const photo = lift(piece, at + 1490)
  move(
    photo,
    [
      { transform: "translate3d(-320px, 60px, 240px) rotateZ(-70deg) rotateY(30deg)", opacity: 0 },
      { opacity: 1, offset: 0.2 },
      { transform: "translate3d(5px, 0, 0) rotateZ(4deg)", offset: 0.8, easing: "ease-out" },
      { transform: "translate3d(0, 0, 0)", opacity: 1 },
    ],
    { delay: at, duration: 620, easing: "cubic-bezier(.2,.8,.3,1)" },
  )
  move(
    photo.firstElementChild ?? photo,
    [
      { filter: "saturate(0) contrast(.35) brightness(1.7)" },
      { filter: "saturate(1) contrast(1) brightness(1)" },
    ],
    { delay: at + 480, duration: 1000, easing: "ease-in" },
  )
  thud(piece, at + 470, 0.4)
}

/** A pin is tossed like a coin, then pushed in. */
const toss: Arrival = ({ move, lift, thud }, piece, at) => {
  move(
    lift(piece, at + 860),
    [
      {
        transform: "translate3d(60px, 10px, 380px) rotateX(540deg) rotateY(80deg)",
        opacity: 0,
        easing: "ease-in",
      },
      { opacity: 1, offset: 0.15 },
      { transform: "translate3d(0, 0, 34px) rotateX(-18deg)", offset: 0.68, easing: "ease-in" },
      { transform: "translate3d(0, 0, 0) scale(.93)", offset: 0.8 },
      { transform: "translate3d(0, 0, 0)", opacity: 1 },
    ],
    { delay: at, duration: 860 },
  )
  thud(piece, at + 680, 0.25)
}

const LOGO = '[viewBox="0 0 100 12"]'

/**
 * What arrives, in order, by where the card draws it (`ReaderCard`, `CardLayers`). Foil edges and
 * leather corners aren't here yet: they come down with the paper.
 */
export const ARRIVALS: [name: string, pieces: string, arrive: Arrival][] = [
  ["stripe", "[data-stripe]", print],
  ["logo", LOGO, typeset],
  ["words", `svg:not(${LOGO}), p, h2, dt, li > span`, print],
  ["totals", "dd", roll],
  ["line", "[data-divider]", punch],
  ["photo", "[data-photo]", deal],
  ["ink", "[data-mark][data-ink]", stamp],
  ["stickers", "[data-mark][data-age]", flutter],
  ["seals", "img[data-mark]", press],
  ["pins", "li > img", toss],
]

/** Every picture drawn inside `root`, in an `<img>` or from CSS. */
export function picturesIn(root: HTMLElement): string[] {
  const found = new Set<string>()
  for (const node of root.querySelectorAll<HTMLElement>("*")) {
    if (node instanceof HTMLImageElement) found.add(node.currentSrc || node.src)
    const { backgroundImage, maskImage, borderImageSource } = getComputedStyle(node)
    for (const value of [backgroundImage, maskImage, borderImageSource]) {
      for (const [, url] of (value ?? "").matchAll(/url\("?([^")]+)"?\)/g)) found.add(url!)
    }
  }
  return [...found]
}

const decoded = async (src: string): Promise<void> => {
  const picture = new Image()
  // As the avatar asks for its picture.
  picture.referrerPolicy = "no-referrer"
  picture.src = src
  await picture.decode().catch(() => undefined)
}

const after = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** Once pictures can be drawn, or have taken too long. */
export const readyToDraw = (pictures: string[]): Promise<unknown> =>
  Promise.race([Promise.all(pictures.map(decoded)), after(PICTURES_WAIT)])

/** Where a piece is over the card, and how large, in the card's own pixels and without its tilt. */
function placeOver(piece: HTMLElement, root: HTMLElement) {
  const box = piece.getBoundingClientRect()
  const from = root.getBoundingClientRect()
  // The card can be shown smaller than it is (`zoom`).
  const scale = from.width / root.offsetWidth || 1
  const { offsetWidth: width, offsetHeight: height } = piece
  return {
    left: `${((box.left + box.right) / 2 - from.left) / scale - width / 2}px`,
    top: `${((box.top + box.bottom) / 2 - from.top) / scale - height / 2}px`,
    width: `${width}px`,
    height: `${height}px`,
  }
}

/** Starts every move at once, each waiting its turn. Returns what stops them. */
export function play(root: HTMLElement, front: HTMLElement): () => void {
  const moves: Animation[] = []
  const air = document.createElement("div")
  air.ariaHidden = "true"
  air.style.cssText = "position:absolute;inset:0;pointer-events:none;perspective:1500px;z-index:2"
  root.append(air)

  const move: Stage["move"] = (node, frames, options) => {
    moves.push(node.animate(frames, { fill: "backwards", ...options }))
  }
  const hide: Stage["hide"] = (node, until) =>
    move(node, [{ visibility: "hidden" }, { visibility: "hidden" }], { duration: until })
  const stage: Stage = {
    front,
    move,
    hide,
    lift: (piece, until) => {
      const copy = piece.cloneNode(true) as HTMLElement
      Object.assign(copy.style, { position: "absolute", margin: "0", ...placeOver(piece, root) })
      Object.assign(copy.style, { right: "auto", bottom: "auto" })
      air.append(copy)
      hide(piece, until)
      moves.at(-1)!.onfinish = () => copy.remove()
      return copy
    },
    thud: (piece, at, force) => {
      const [hit, card] = [piece.getBoundingClientRect(), front.getBoundingClientRect()]
      const lean = (middle: number, start: number, length: number) =>
        ((middle - start) / length - 0.5) * 2.4 * force
      const x = -lean((hit.top + hit.bottom) / 2, card.top, card.height)
      const y = lean((hit.left + hit.right) / 2, card.left, card.width)
      move(
        front,
        [
          { transform: "none" },
          {
            transform: `translateZ(${-9 * force}px) rotateX(${x}deg) rotateY(${y}deg)`,
            offset: 0.3,
          },
          { transform: `rotateX(${x * -0.25}deg) rotateY(${y * -0.25}deg)`, offset: 0.65 },
          { transform: "none" },
        ],
        { delay: at, duration: 320, composite: "add", fill: "none" },
      )
    },
  }

  let at = PAPER
  for (const [, selector, arrive] of ARRIVALS) {
    for (const piece of front.querySelectorAll<HTMLElement>(selector)) {
      // A phone leaves some out.
      if (!piece.getClientRects().length) continue
      arrive(stage, piece, at)
      at += STAGGER
    }
  }
  // Last, because the pieces measure where the card comes to rest.
  move(
    front,
    [
      {
        transform: "translate3d(-14%, 4%, 380px) rotateX(-26deg) rotateY(-22deg) rotateZ(-22deg)",
        opacity: 0,
        easing: "cubic-bezier(.45,.1,.8,.6)",
      },
      { opacity: 1, offset: 0.25 },
      {
        transform: "translate3d(-3%, -1%, 0) rotateX(3deg) rotateZ(-3deg)",
        offset: 0.62,
        easing: "cubic-bezier(.1,.7,.3,1)",
      },
      { transform: "none", opacity: 1 },
    ],
    { duration: PAPER },
  )
  return () => {
    for (const each of moves) each.cancel()
    air.remove()
  }
}

/**
 * Hides a card until its pictures are ready and the dialog it's in has opened, then plays it. A
 * reader who asked for less motion gets the finished card, and `onStart` is never called. Returns
 * what stops it.
 */
export function enterCard(root: HTMLElement, onStart?: () => void): () => void {
  const front = root.querySelector<HTMLElement>("section")
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  if (!front || still || typeof front.animate !== "function") return () => undefined

  let stopped = false
  let stop = (): void => undefined
  root.style.visibility = "hidden"
  const opened = (root.closest("[role=dialog]")?.getAnimations() ?? []).map(
    ({ finished }) => finished,
  )
  void Promise.allSettled([...opened, readyToDraw(picturesIn(front))]).then(() => {
    if (stopped) return
    root.style.visibility = ""
    stop = play(root, front)
    onStart?.()
  })
  return () => {
    stopped = true
    root.style.visibility = ""
    stop()
  }
}
