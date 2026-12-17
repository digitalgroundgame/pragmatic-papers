import path from "node:path"
import { BaseSequencer, type TestSpecification } from "vitest/node"

/**
 * Seconds the slowest integration test files take on a CI runner (the time Vitest prints
 * beside each file). Vitest's own shards hold equal numbers of files, picked by a hash of
 * the path, which left most of these in one half. A file not listed counts as DEFAULT_SECONDS.
 */
export const INTEGRATION_SECONDS: Record<string, number> = {
  "tests/integration/seed.test.ts": 51,
  "tests/integration/collections/mediaReferences.test.ts": 27,
  "tests/integration/dropClosedPreviewDatabases.test.ts": 16,
  "tests/integration/comments.test.ts": 12,
  "tests/integration/sso.test.ts": 12,
  "tests/integration/access/media.test.ts": 11,
  "tests/integration/substackMapImages.test.ts": 11,
  "tests/integration/articleStats.test.ts": 8,
  "tests/integration/access/narrator.test.ts": 7,
  "tests/integration/access/articleAuthors.test.ts": 7,
  "tests/integration/access/publicProfile.test.ts": 7,
  "tests/integration/invites.test.ts": 6,
  "tests/integration/achievements.test.ts": 6,
}

export const DEFAULT_SECONDS = 2

/** What every file costs before its first test: importing the Payload config. */
const IMPORT_SECONDS = 4

const cost = (file: string): number =>
  (INTEGRATION_SECONDS[file] ?? DEFAULT_SECONDS) + IMPORT_SECONDS

/**
 * Splits the files into `count` shards of about equal cost: slowest first, each to the
 * shard that is lightest so far. Every shard works it out from the same list, so each
 * file lands in exactly one.
 */
export function balanceShards(files: string[], count: number): string[][] {
  const shards = Array.from({ length: count }, () => ({ files: [] as string[], cost: 0 }))
  const slowestFirst = [...files].sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))
  for (const file of slowestFirst) {
    const lightest = shards.reduce((min, shard) => (shard.cost < min.cost ? shard : min))
    lightest.files.push(file)
    lightest.cost += cost(file)
  }
  return shards.map((shard) => shard.files)
}

export const shardCost = (files: string[]): number =>
  files.reduce((sum, file) => sum + cost(file), 0)

const isIntegration = (spec: TestSpecification) => spec.project.name === "integration"

const fileOf = (spec: TestSpecification) =>
  path.relative(spec.project.config.root, spec.moduleId).split(path.sep).join("/")

/**
 * Vitest's sequencer, except for a run of the integration tests alone: `--shard` splits
 * them by cost, and the slowest files start first. Left to file size, the order of a run
 * with no cache, the seed's file started last and ran for a minute beside idle cores.
 */
export class ShardSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    if (!files.every(isIntegration)) return super.shard(files)
    const { index, count } = this.ctx.config.shard!
    const mine = new Set(balanceShards(files.map(fileOf), count)[index - 1])
    return files.filter((spec) => mine.has(fileOf(spec)))
  }

  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const sorted = await super.sort(files)
    if (!files.every(isIntegration)) return sorted
    const seconds = (spec: TestSpecification) => INTEGRATION_SECONDS[fileOf(spec)] ?? 0
    return sorted.sort((a, b) => seconds(b) - seconds(a))
  }
}
