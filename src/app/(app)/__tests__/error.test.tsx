import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import AppSegmentError from "../error"

describe("(app)/error.tsx", () => {
  it("shows the shared error screen and hands Thử lại to Next's retry", () => {
    const retry = vi.fn()
    render(<AppSegmentError error={new Error("boom")} retry={retry} />)

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }))

    expect(screen.getByText("Trang này vừa gặp lỗi")).toBeInTheDocument()
    expect(retry).toHaveBeenCalledTimes(1)
  })
})
