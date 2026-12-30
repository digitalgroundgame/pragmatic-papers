import { isMain } from "../../../scripts/is-main.ts"

process.stdout.write(String(isMain(import.meta.url)))
