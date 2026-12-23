import { describe, expect, it } from "vitest"

import { whipCountData } from "@/stories/fixtures/whipCount"

import { describeWhipCount } from "../snapshot"

describe("describeWhipCount", () => {
  it("doesn't count those who declined to comment as on the record", () => {
    const data = {
      ...whipCountData,
      members: whipCountData.members.map((m) =>
        m.name === "Sam Okafor" ? { ...m, stance: "declined" as const } : m,
      ),
    }
    expect(describeWhipCount(data)).toBe(
      `${data.members.length} voters · ${data.members.length - 3} on the record · as of ${data.asOf}`,
    )
  })
})
