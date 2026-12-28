import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"

import { Card } from "../../ui/card"
import { Button } from "../../ui/button"

describe("Card", () => {
  it("keeps the label at the top of the header instead of centring it against a 44px corner button", () => {
    render(
      <Card label="Khoản chi định kỳ" action={<Button size="sm">Thêm</Button>}>
        <p>Nội dung</p>
      </Card>
    )

    const header = screen.getByText("Khoản chi định kỳ").parentElement
    expect(header).toContainElement(screen.getByRole("button", { name: "Thêm" }))
    expect(header).toHaveClass("items-start")
    expect(header).not.toHaveClass("items-center")
  })

  it("renders no header when there is neither a label nor an action", () => {
    const { container } = render(
      <Card>
        <p>Nội dung</p>
      </Card>
    )

    expect(container.querySelector("section")?.firstElementChild).toHaveTextContent("Nội dung")
  })
})
