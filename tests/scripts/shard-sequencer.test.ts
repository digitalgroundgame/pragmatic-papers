import { existsSync, globSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import {
  balanceShards,
  DEFAULT_SECONDS,
  INTEGRATION_SECONDS,
  shardCost,
  ShardSequencer,
} from "../setup/shard-sequencer"

const root = resolve(import.meta.dirname, "../..")
const files = globSync("tests/integration/**/*.test.ts", { cwd: root }).map((file) =>
  file.replaceAll("\\", "/"),
)

describe("balanceShards", () => {
  it("puts every file in exactly one shard", () => {
    for (const count of [1, 2, 3]) {
      const shards = balanceShards(files, count)
      expect(shards).toHaveLength(count)
      expect(shards.flat().sort()).toEqual([...files].sort())
    }
  })

  it("gives the same answer whatever order the files arrive in", () => {
    expect(balanceShards([...files].reverse(), 2)).toEqual(balanceShards(files, 2))
  })

  it("splits the integration tests into halves of about equal cost", () => {
    const [first, second] = balanceShards(files, 2).map(shardCost)
    expect(Math.abs(first! - second!)).toBeLessThan((first! + second!) * 0.05)
  })

  it("sends the slowest files to different shards", () => {
    const [slowest, next] = Object.entries(INTEGRATION_SECONDS)
      .sort(([, a], [, b]) => b - a)
      .map(([file]) => file)
    const shards = balanceShards(files, 2)
    expect(shards.find((shard) => shard.includes(slowest!))).not.toContain(next)
  })

  it("lists only test files that exist, each slower than the default", () => {
    for (const [file, seconds] of Object.entries(INTEGRATION_SECONDS)) {
      expect(existsSync(resolve(root, file)), file).toBe(true)
      expect(seconds).toBeGreaterThan(DEFAULT_SECONDS)
    }
  })
})

describe("ShardSequencer", () => {
  const spec = (project: string, file: string) =>
    ({ project: { name: project, config: { root } }, moduleId: resolve(root, file) }) as never
  const sequencer = (index: number, count: number) =>
    new ShardSequencer({ config: { root, shard: { index, count } } } as never)
  const names = (specs: { moduleId: string }[]) => specs.map((s) => s.moduleId).sort()

  it("hands each shard its balanced share of the integration tests", async () => {
    const specs = files.map((file) => spec("integration", file))
    const halves = await Promise.all([1, 2].map((index) => sequencer(index, 2).shard(specs)))
    expect(names(halves.flat())).toEqual(names(specs))
    expect(names(halves[0]!)).toEqual(
      balanceShards(files, 2)[0]!
        .map((file) => resolve(root, file))
        .sort(),
    )
  })

  it("leaves other projects to Vitest's own split", async () => {
    const specs = ["a", "b", "c", "d"].map((name) => spec("unit", `src/__tests__/${name}.test.ts`))
    const halves = await Promise.all([1, 2].map((index) => sequencer(index, 2).shard(specs)))
    expect(halves.map((half) => half.length)).toEqual([2, 2])
    expect(names(halves.flat())).toEqual(names(specs))
  })
})
