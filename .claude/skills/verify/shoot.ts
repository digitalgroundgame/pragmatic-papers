// Screenshots a page of the running site, optionally signed in as a seeded user.
//
//   node .claude/skills/verify/shoot.ts <path> [--as <role>] [--out <file>] [--phone] [--dark] [--full]
//
// <path> is under the site (/, /articles/<slug>, /admin/collections/articles). --as signs in
// through Payload's REST login as a seeded user: admin, chiefeditor, editor, writer1 or
// narrator. Prints the final URL, the HTTP status and any console errors, so a redirect to
// the login page or a broken page shows without opening the picture.
import { existsSync } from "node:fs"
import { parseArgs } from "node:util"
import { chromium, devices } from "@playwright/test"

// A cloud session's preinstalled Chromium, which is older than the one this Playwright
// downloads. Elsewhere Playwright uses its own (`pnpm exec playwright install chromium`).
const CLOUD_CHROMIUM = "/opt/pw-browsers/chromium"

export const SEED_PASSWORD = "password123"

/** The options of one run, from its command line. Throws with the usage on misuse. */
export interface Shot {
  url: string
  base: string
  email: string | undefined
  out: string
  phone: boolean
  dark: boolean
  full: boolean
}

export function readArgs(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
): Shot {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      as: { type: "string" },
      out: { type: "string" },
      phone: { type: "boolean", default: false },
      dark: { type: "boolean", default: false },
      full: { type: "boolean", default: false },
    },
  })
  const [path] = positionals
  if (positionals.length !== 1 || !path?.startsWith("/")) {
    throw new Error(
      "Usage: shoot.ts <path starting with /> [--as <role>] [--out <file>] [--phone] [--dark] [--full]",
    )
  }
  const base = (env.VERIFY_URL ?? "http://localhost:8000").replace(/\/$/, "")
  const name = path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home"
  return {
    url: base + path,
    base,
    email: values.as ? `${values.as}@example.com` : undefined,
    out:
      values.out ??
      `/tmp/verify/${name}${values.phone ? "-phone" : ""}${values.dark ? "-dark" : ""}.png`,
    phone: values.phone,
    dark: values.dark,
    full: values.full,
  }
}

/* v8 ignore start -- drives a real browser */
async function main() {
  const options = readArgs(process.argv.slice(2))
  const executablePath =
    process.env.VERIFY_CHROMIUM ?? (existsSync(CLOUD_CHROMIUM) ? CLOUD_CHROMIUM : undefined)
  const browser = await chromium.launch({
    executablePath,
    args: executablePath ? ["--no-sandbox"] : [],
  })
  try {
    const context = await browser.newContext({
      ...(options.phone ? devices["iPhone 13"] : { viewport: { width: 1280, height: 900 } }),
      colorScheme: options.dark ? "dark" : "light",
    })
    if (options.email) {
      const login = await context.request.post(`${options.base}/api/users/login`, {
        data: { email: options.email, password: SEED_PASSWORD },
      })
      if (!login.ok()) {
        throw new Error(
          `Couldn't sign in as ${options.email}: ${login.status()}. Is the database seeded?`,
        )
      }
    }
    const page = await context.newPage()
    const errors: string[] = []
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()))
    page.on("pageerror", (error) => errors.push(String(error)))
    const response = await page.goto(options.url, { waitUntil: "networkidle", timeout: 120_000 })
    await page.screenshot({ path: options.out, fullPage: options.full })
    process.stdout.write(`${response?.status()} ${page.url()}\n`)
    process.stdout.write(`title: ${await page.title()}\n`)
    process.stdout.write(`saved: ${options.out}\n`)
    for (const error of errors.slice(0, 10)) process.stdout.write(`console error: ${error}\n`)
  } finally {
    await browser.close()
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main().catch((error: Error) => {
    console.error(error.message)
    process.exit(1)
  })
}
/* v8 ignore stop */
