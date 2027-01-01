import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import { formatMoney } from "@/lib/format"
import { AdjustSavingsFundModal } from "../../components/adjust-savings-fund-modal"
import type { SavingsFund } from "@/lib/finance/types"

const FUND: SavingsFund = { id: "legacy:Quỹ khẩn cấp", name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 }

describe("AdjustSavingsFundModal", () => {
  it("renders nothing when closed", () => {
    render(<AdjustSavingsFundModal open={false} fund={FUND} onOpenChange={vi.fn()} onConfirm={vi.fn()} />)

    expect(screen.queryByText(/Điều chỉnh số tiền quỹ/)).not.toBeInTheDocument()
  })

  it("renders the fund name, current amount and both direction buttons when open", () => {
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={vi.fn()} />)

    expect(document.getElementById("adjust-savings-fund-title")).toHaveTextContent(
      'Điều chỉnh số tiền quỹ "Quỹ khẩn cấp"'
    )
    expect(screen.getByText(`Hiện có: ${formatMoney(5_000_000)}`)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Cộng tiền" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Trừ tiền" })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Số tiền/)).toBeInTheDocument()
  })

  it("defaults to Cộng tiền active, and switches active styling when Trừ tiền is clicked", () => {
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={vi.fn()} />)

    const addBtn = screen.getByRole("button", { name: "Cộng tiền" })
    const subtractBtn = screen.getByRole("button", { name: "Trừ tiền" })

    expect(addBtn).toHaveClass("border-[var(--ob-color-income)]", "text-[var(--ob-color-income)]")
    expect(subtractBtn).toHaveClass("border-[var(--ob-color-border)]", "text-[var(--ob-color-text-muted)]")

    fireEvent.click(subtractBtn)

    expect(subtractBtn).toHaveClass("border-[var(--ob-color-expense)]", "text-[var(--ob-color-expense)]")
    expect(addBtn).toHaveClass("border-[var(--ob-color-border)]", "text-[var(--ob-color-text-muted)]")
  })

  it("confirms a deposit of the entered amount and closes once it is saved", () => {
    const onConfirm = vi.fn(() => true)
    const onOpenChange = vi.fn()
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={onOpenChange} onConfirm={onConfirm} />)

    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "1000000" } })
    expect(screen.getByText(formatMoney(6_000_000))).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onConfirm).toHaveBeenCalledWith("deposit", 1_000_000, undefined)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("confirms a withdrawal of the entered amount", () => {
    const onConfirm = vi.fn(() => true)
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByRole("button", { name: "Trừ tiền" }))
    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "2000000" } })
    expect(screen.getByText(formatMoney(3_000_000))).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onConfirm).toHaveBeenCalledWith("withdraw", 2_000_000, undefined)
  })

  it("sends the optional Ghi chú, trimmed, with the adjustment", () => {
    const onConfirm = vi.fn(() => true)
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={onConfirm} />)

    expect(screen.getByLabelText("Ghi chú", { exact: false })).toHaveValue("")
    fireEvent.click(screen.getByRole("button", { name: "Trừ tiền" }))
    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "500000" } })
    fireEvent.change(screen.getByLabelText("Ghi chú", { exact: false }), { target: { value: "  Sửa xe máy " } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onConfirm).toHaveBeenCalledWith("withdraw", 500_000, "Sửa xe máy")
  })

  it("sends no note when Ghi chú holds only spaces", () => {
    const onConfirm = vi.fn(() => true)
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={onConfirm} />)

    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "500000" } })
    fireEvent.change(screen.getByLabelText("Ghi chú", { exact: false }), { target: { value: "   " } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onConfirm).toHaveBeenCalledWith("deposit", 500_000, undefined)
  })

  it("blocks taking out more than the fund holds instead of clamping to 0", () => {
    const onConfirm = vi.fn(() => true)
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByRole("button", { name: "Trừ tiền" }))
    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "9000000" } })

    expect(screen.getByText(`Quỹ chỉ còn ${formatMoney(5_000_000)}`)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Xác nhận" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it("stays open when the change is refused", () => {
    const onOpenChange = vi.fn()
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={onOpenChange} onConfirm={vi.fn(() => false)} />)

    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "1000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("pressing Escape closes without confirming", () => {
    const onConfirm = vi.fn()
    const onOpenChange = vi.fn()
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={onOpenChange} onConfirm={onConfirm} />)

    fireEvent.keyDown(window, { key: "Escape" })

    expect(onConfirm).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("clicking the backdrop closes without confirming", () => {
    const onConfirm = vi.fn()
    const onOpenChange = vi.fn()
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={onOpenChange} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByTestId("adjust-savings-fund-backdrop"))

    expect(onConfirm).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("disables the confirm button while the amount field is empty", () => {
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={vi.fn()} />)

    expect(screen.getByRole("button", { name: "Xác nhận" })).toBeDisabled()

    fireEvent.change(screen.getByLabelText(/^Số tiền/), { target: { value: "100000" } })

    expect(screen.getByRole("button", { name: "Xác nhận" })).not.toBeDisabled()
  })
})
