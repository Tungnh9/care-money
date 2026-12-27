import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import { AppError } from "@/components/app-error"

describe("AppError", () => {
  it("says the saved data is safe and retries the page on Thử lại", () => {
    const retry = vi.fn()
    render(<AppError retry={retry} />)

    expect(screen.getByRole("alert")).toHaveTextContent("Trang này vừa gặp lỗi")
    expect(screen.getByRole("alert")).toHaveTextContent("Dữ liệu đã lưu trên máy vẫn còn nguyên.")

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }))

    expect(retry).toHaveBeenCalledTimes(1)
  })

  it("links to the Dữ liệu card in Cài đặt", () => {
    render(<AppError retry={vi.fn()} />)

    expect(screen.getByRole("link", { name: "Mở thẻ Dữ liệu" })).toHaveAttribute("href", "/settings#data")
  })
})
