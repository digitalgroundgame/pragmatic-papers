/** How far the card leans, in degrees, however far the phone or the mouse goes. */
const MOST = 14
/** Degrees the card leans for each that the phone does. */
const GAIN = 0.7
/** How much of the way to where it's going the card gets in a 60th of a second. */
const EASE = 0.12
/** How much of a new way of holding the phone becomes level with each reading, so nobody has to hold still. */
const SETTLE = 0.003

/** How the card leans: `x` takes its top edge away from the reader, `y` its right edge. */
interface Lean {
  x: number
  y: number
}

const within = (degrees: number): number => Math.max(-MOST, Math.min(MOST, degrees))
const toDegrees = (radians: number): number => (radians * 180) / Math.PI
/** The short way round between two directions. */
const turn = (degrees: number): number => ((degrees + 540) % 360) - 180

/**
 * How a phone is held, as the screen's own up and right. It works from which way is down, because
 * the angles a phone reports jump when it's upright, which is how it's read.
 */
export function heldAt(
  { beta, gamma }: Pick<DeviceOrientationEvent, "beta" | "gamma">,
  screenTurned = 0,
): Lean | null {
  // A computer without the sensor sends one reading, with neither.
  if (beta === null || gamma === null) return null
  const [b, g, s] = [beta, gamma, screenTurned].map((degrees) => (degrees * Math.PI) / 180) as [
    number,
    number,
    number,
  ]
  const [right, up, out] = [Math.cos(b) * Math.sin(g), -Math.sin(b), -Math.cos(b) * Math.cos(g)]
  const across = right * Math.cos(s) - up * Math.sin(s)
  const along = right * Math.sin(s) + up * Math.cos(s)
  return {
    x: -toDegrees(Math.atan2(-along, -out)),
    y: toDegrees(Math.asin(Math.max(-1, Math.min(1, across)))),
  }
}

/**
 * Keeps a card that has landed in the air: it drifts, and leans with the phone or towards the
 * mouse, while its shadow stays below. Returns what stops it.
 *
 * iPhones only tell a page how they're held after a system prompt, which a popup nobody asked for
 * shouldn't open, so a card there only drifts.
 *
 * Without `drifts` it holds still until it's leaned: something that's always moving beside text
 * needs a way to stop it (WCAG 2.2.2), as closing a popup does.
 */
export function floatCard(
  card: HTMLElement,
  shadow: HTMLElement,
  landed: number,
  drifts = true,
): () => void {
  // Two lengths that rarely line up, so it never looks like a loop.
  const drift = { iterations: Infinity, direction: "alternate", easing: "ease-in-out" } as const
  const moves = [
    shadow.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], {
      duration: landed,
      fill: "both",
    }),
  ]
  if (drifts)
    moves.push(
      card.animate([{ translate: "0 0" }, { translate: "0 -12px" }], {
        ...drift,
        delay: landed,
        duration: 2600,
      }),
      shadow.animate([{ scale: "1" }, { scale: "0.95" }], {
        ...drift,
        delay: landed,
        duration: 2600,
      }),
      card.animate([{ rotate: "0deg" }, { rotate: "-1deg" }], {
        ...drift,
        delay: landed,
        duration: 3700,
      }),
    )

  const going: Lean = { x: 0, y: 0 }
  const at: Lean = { x: 0, y: 0 }
  let frame = 0
  let last = 0
  const step = (now: number): void => {
    const share = 1 - (1 - EASE) ** Math.min(6, (now - last) / (1000 / 60))
    last = now
    at.x += (going.x - at.x) * share
    at.y += (going.y - at.y) * share
    card.style.transform = `perspective(1200px) rotateX(${at.x.toFixed(2)}deg) rotateY(${at.y.toFixed(2)}deg)`
    shadow.style.transform = `translate(${(-at.y).toFixed(1)}px, ${at.x.toFixed(1)}px)`
    const close = Math.abs(going.x - at.x) + Math.abs(going.y - at.y) < 0.02
    frame = close ? 0 : requestAnimationFrame(step)
  }
  const lean = (x: number, y: number): void => {
    going.x = within(x)
    going.y = within(y)
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(step)
  }

  let level: Lean | null = null
  const onHeld = (event: DeviceOrientationEvent): void => {
    const held = heldAt(event, window.screen.orientation?.angle)
    if (!held) return
    level ??= held
    const [x, y] = [turn(held.x - level.x), held.y - level.y]
    level = { x: level.x + x * SETTLE, y: level.y + y * SETTLE }
    lean(x * GAIN, y * GAIN)
  }
  // Turning the screen changes which way is up, so what was level no longer is.
  const onTurned = (): void => {
    level = null
  }
  const onPointer = (event: PointerEvent): void => {
    if (event.pointerType === "touch") return
    const box = shadow.getBoundingClientRect()
    const across = (event.clientX - (box.left + box.right) / 2) / window.innerWidth
    const down = (event.clientY - (box.top + box.bottom) / 2) / window.innerHeight
    lean(-down * MOST * 2, across * MOST * 2)
  }
  window.addEventListener("deviceorientation", onHeld)
  window.addEventListener("orientationchange", onTurned)
  window.addEventListener("pointermove", onPointer)

  return () => {
    window.removeEventListener("deviceorientation", onHeld)
    window.removeEventListener("orientationchange", onTurned)
    window.removeEventListener("pointermove", onPointer)
    cancelAnimationFrame(frame)
    for (const move of moves) move.cancel()
    card.style.transform = ""
    shadow.style.transform = ""
  }
}
