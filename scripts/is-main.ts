import { realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"

/**
 * Whether the module at `url` (its `import.meta.url`) is the script Node or tsx was started
 * with, so a test can import a script's functions without running it. `import.meta.main`
 * would do, but tsx leaves it unset.
 */
export function isMain(url: string): boolean {
  const entry = process.argv[1]
  if (!entry) return false
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(url))
  } catch {
    return false
  }
}
