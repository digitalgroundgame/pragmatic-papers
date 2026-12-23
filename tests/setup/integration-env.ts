// Not vitest.setup.ts: its jsdom setup costs a node-environment test ~0.5s of imports, and an
// integration file only needs `.env`.
import "dotenv/config"

import { blockGravatar } from "./blockGravatar"

// Every Payload user create looks for a Gravatar.
globalThis.fetch = blockGravatar(globalThis.fetch)
