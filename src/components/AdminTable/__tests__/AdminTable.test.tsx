import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { AdminMuted, AdminTable } from "../index"

describe("AdminTable", () => {
  it("wraps the table in Payload's table classes, named by its caption", () => {
    const { container } = render(
      <AdminTable caption="Installed plugins">
        <tbody>
          <tr>
            <th scope="row">Comments</th>
            <td>On</td>
          </tr>
        </tbody>
      </AdminTable>,
    )
    expect(container.firstChild).toHaveClass("table", "admin-table")
    expect(container.firstChild).not.toHaveClass("table--appearance-condensed")
    expect(screen.getByRole("table", { name: "Installed plugins" })).toBeInTheDocument()
    expect(screen.getByRole("rowheader", { name: "Comments" })).toBeInTheDocument()
  })

  it("uses Payload's condensed appearance on request, and passes props to the table", () => {
    const { container } = render(
      <>
        <h2 id="figures">Figures</h2>
        <AdminTable condensed aria-labelledby="figures" className="extra">
          <tbody>
            <tr>
              <td>1</td>
            </tr>
          </tbody>
        </AdminTable>
      </>,
    )
    const wrapper = container.querySelector(".table")
    expect(wrapper).toHaveClass("table--appearance-condensed", "extra")
    expect(screen.getByRole("table", { name: "Figures" })).toBeInTheDocument()
    expect(screen.queryByRole("caption")).not.toBeInTheDocument()
  })
})

describe("AdminMuted", () => {
  it("marks secondary text", () => {
    render(<AdminMuted className="x">None</AdminMuted>)
    expect(screen.getByText("None")).toHaveClass("admin-muted", "x")
  })
})
