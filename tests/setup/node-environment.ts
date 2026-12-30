import type { Environment } from "vitest/runtime"
import { builtinEnvironments } from "vitest/runtime"

// Plain Node, with files transformed as the jsdom tests' are. Vitest transforms a `node`
// test's imports for the server and a `jsdom` test's for the browser, and the React Compiler
// writes the two differently, so a component both kinds of test import would be counted
// twice in the coverage report.
export default {
  ...builtinEnvironments.node,
  name: "node-client",
  viteEnvironment: "client",
} satisfies Environment
