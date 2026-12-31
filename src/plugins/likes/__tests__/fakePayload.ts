import type { Payload } from "payload"
import { vi } from "vitest"

import { LIKES_SLUG } from "../constants"

type Row = Record<string, unknown> & { id: number }
type Where = Record<string, unknown>

/** Whether `doc` matches the few `where` shapes the plugin writes. */
const matches = (doc: Row, where: Where): boolean =>
  Object.entries(where).every(([key, condition]) =>
    key === "and"
      ? (condition as Where[]).every((part) => matches(doc, part))
      : "in" in (condition as Where)
        ? ((condition as Where).in as unknown[]).includes(doc[key])
        : "not_equals" in (condition as Where)
          ? doc[key] !== (condition as Where).not_equals
          : doc[key] === (condition as Where).equals,
  )

function makeFake({ articles = [] as Row[], likes = [] as Row[], showCounts = true } = {}) {
  const store: Record<string, Row[]> = { articles, [LIKES_SLUG]: likes }
  let nextId = 100
  const payload = {
    findGlobal: vi.fn(async () => ({ likes: { showCounts } })),
    count: vi.fn(async ({ collection, where }: { collection: string; where: Where }) => ({
      totalDocs: store[collection]!.filter((doc) => matches(doc, where)).length,
    })),
    find: vi.fn(async ({ collection, where }: { collection: string; where: Where }) => ({
      // The only sort asked for is the latest like first.
      docs: store[collection]!.filter((doc) => matches(doc, where)).sort((a, b) =>
        String(b.likedAt).localeCompare(String(a.likedAt)),
      ),
    })),
    create: vi.fn(async ({ collection, data }: { collection: string; data: Where }) => {
      const rows = store[collection]!
      if (rows.some((row) => row.user === data.user && row.article === data.article)) {
        throw new Error("duplicate key value violates unique constraint")
      }
      const row = { ...data, id: nextId++ }
      rows.push(row)
      return row
    }),
    delete: vi.fn(async ({ collection, where }: { collection: string; where: Where }) => {
      store[collection] = store[collection]!.filter((doc) => !matches(doc, where))
      return { docs: [] }
    }),
  }
  return { payload: payload as unknown as Payload & typeof payload, store }
}

type Fake = ReturnType<typeof makeFake>

/** A Payload that keeps articles and likes in memory. */
export const fakePayload = (rows: Parameters<typeof makeFake>[0] = {}): Fake => makeFake(rows)
