import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import GlobalError from "../global-error"

describe("global-error.tsx", () => {
  it("renders its own Vietnamese document with the shared error screen and retries on Thử lại", () => {
    const retry = vi.fn()
    // global-error thay cả root layout nên tự trả về <html>/<body> — render thẳng vào document.
    render(<GlobalError error={new Error("boom")} retry={retry} />, { container: document })

    expect(document.documentElement).toHaveAttribute("lang", "vi")
    expect(screen.getByText("Trang này vừa gặp lỗi")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }))

    expect(retry).toHaveBeenCalledTimes(1)
  })
})
