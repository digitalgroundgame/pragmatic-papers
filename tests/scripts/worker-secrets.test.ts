import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const workflow = readFileSync(resolve(__dirname, "../../.github/workflows/worker.yml"), "utf8")
const deploy = workflow.slice(workflow.indexOf("- name: Deploy"))

describe("worker.yml's Deploy step", () => {
  // The Worker answers /next/preview on the hostnames it serves, so without the Coolify
  // app's PREVIEW_SECRET every live preview there is refused.
  it("hands the Worker each site's PREVIEW_SECRET", () => {
    expect(deploy).toContain(
      "SITE_PREVIEW_SECRET: ${{ github.ref_name == 'main' && secrets.PRODUCTION_PREVIEW_SECRET || secrets.STAGING_PREVIEW_SECRET }}",
    )
    expect(deploy).toContain('--arg preview "$SITE_PREVIEW_SECRET"')
    expect(deploy).toContain('(if $preview == "" then {} else {PREVIEW_SECRET: $preview} end)')
  })

  it("documents both secrets in the setup notes", () => {
    expect(workflow).toMatch(/- secret +STAGING_PREVIEW_SECRET/)
    expect(workflow).toMatch(/- secret +PRODUCTION_PREVIEW_SECRET/)
  })
})
