import { ESLint } from "eslint"
import path from "node:path"
import { describe, expect, it } from "vitest"

const root = path.resolve(import.meta.dirname, "../..")
const eslint = new ESLint({ cwd: root })

async function flagged(code: string, file = "src/collections/example.ts") {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, file) })
  return result!.messages.filter(({ ruleId }) => ruleId === "no-restricted-syntax")
}

describe("an upload's select", () => {
  it.each([
    "export const query = { select: { url: true, filename: true, prefix: true } }",
    "export const FIELDS = { url: true }",
    "export const FIELDS = { filename: true, updatedAt: true } as const",
  ])("is refused without _objectKey: %s", async (code) => {
    const messages = await flagged(code)
    expect(messages).toHaveLength(1)
    expect(messages[0]!.message).toContain("_objectKey")
  })

  it("is refused in utilities and plugins too", async () => {
    const code = "export const FIELDS = { url: true }"
    expect(await flagged(code, "src/utilities/example.ts")).toHaveLength(1)
    expect(await flagged(code, "src/plugins/example/index.ts")).toHaveLength(1)
  })

  it.each([
    "export const FIELDS = { url: true, filename: true, _objectKey: true }",
    "export const FIELDS = { name: true }",
    'export const image = { url: "/a.webp", filename: "a.webp" }',
  ])("is fine: %s", async (code) => {
    expect(await flagged(code)).toEqual([])
  })
})
