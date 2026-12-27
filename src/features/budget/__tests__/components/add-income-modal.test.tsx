import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, render, screen, within } from "@testing-library/react"

import { AddIncomeModal } from "../../components/add-income-modal"

const amountField = () => screen.getByLabelText("Số tiền", { exact: false })
const noteField = () => screen.getByLabelText("Ghi chú", { exact: false })
const submit = () => screen.getByRole("button", { name: "Ghi khoản thu" })
const sourceGroup = () => screen.getByRole("group", { name: "Nguồn thu" })
const sourceChip = (name: string) => within(sourceGroup()).getByRole("button", { name })

describe("AddIncomeModal", () => {
  beforeEach(() => window.localStorage.clear())

  it("shows its title and offers the five sources in order, none picked at first", () => {
    render(<AddIncomeModal onOpenChange={vi.fn()} onAdd={vi.fn()} />)

    expect(screen.getByRole("dialog")).toHaveTextContent("Ghi khoản thu khác")
    const chips = within(sourceGroup()).getAllByRole("button")
    expect(chips.map((chip) => chip.textContent)).toEqual([
      "🎉Thưởng",
      "💼Làm thêm",
      "📈Lãi/cổ tức",
      "🎁Được cho/tặng",
      "💰Khác",
    ])
    for (const chip of chips) expect(chip).toHaveAttribute("aria-pressed", "false")
    // Emoji chỉ để nhìn: tên nút là đúng nhãn nguồn.
    expect(sourceChip("Thưởng")).toBe(chips[0])
  })

  it("keeps Ghi khoản thu locked until both an amount and a source are chosen", () => {
    render(<AddIncomeModal onOpenChange={vi.fn()} onAdd={vi.fn()} />)

    expect(submit()).toBeDisabled()
    fireEvent.change(amountField(), { target: { value: "500000" } })
    expect(submit()).toBeDisabled()
    fireEvent.click(sourceChip("Làm thêm"))
    expect(sourceChip("Làm thêm")).toHaveAttribute("aria-pressed", "true")
    expect(submit()).not.toBeDisabled()

    // Bấm lại nguồn đang chọn là bỏ chọn — nút ghi khoá lại.
    fireEvent.click(sourceChip("Làm thêm"))
    expect(sourceChip("Làm thêm")).toHaveAttribute("aria-pressed", "false")
    expect(submit()).toBeDisabled()
  })

  it("sends the amount, source and trimmed note, and closes only once saved", () => {
    const onAdd = vi.fn(() => false)
    const onOpenChange = vi.fn()
    render(<AddIncomeModal onOpenChange={onOpenChange} onAdd={onAdd} />)

    fireEvent.change(amountField(), { target: { value: "2000000" } })
    fireEvent.click(sourceChip("Thưởng"))
    fireEvent.change(noteField(), { target: { value: "  Thưởng quý  " } })
    fireEvent.click(submit())

    expect(onAdd).toHaveBeenCalledWith({ amount: 2_000_000, source: "bonus", note: "Thưởng quý" })
    // Chưa ghi được (vd. bộ nhớ đầy): hộp vẫn mở, giữ nguyên ô nhập để bấm lại.
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(amountField()).toHaveValue("2.000.000")
    expect(sourceChip("Thưởng")).toHaveAttribute("aria-pressed", "true")
    expect(noteField()).toHaveValue("  Thưởng quý  ")

    onAdd.mockReturnValue(true)
    fireEvent.click(submit())

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("sends no note when the note is left blank", () => {
    const onAdd = vi.fn(() => true)
    render(<AddIncomeModal onOpenChange={vi.fn()} onAdd={onAdd} />)

    fireEvent.change(amountField(), { target: { value: "120000" } })
    fireEvent.click(sourceChip("Lãi/cổ tức"))
    fireEvent.change(noteField(), { target: { value: "   " } })
    fireEvent.click(submit())

    expect(onAdd).toHaveBeenCalledWith({ amount: 120_000, source: "interest", note: undefined })
  })

  it("blocks an amount above 999.999.999.999 đ", () => {
    render(<AddIncomeModal onOpenChange={vi.fn()} onAdd={vi.fn()} />)

    fireEvent.change(amountField(), { target: { value: "1000000000000" } })
    fireEvent.click(sourceChip("Khác"))

    expect(screen.getByText("Tối đa 999.999.999.999 đ")).toBeInTheDocument()
    expect(submit()).toBeDisabled()
  })

  it("closes without recording anything on Huỷ", () => {
    const onAdd = vi.fn(() => true)
    const onOpenChange = vi.fn()
    render(<AddIncomeModal onOpenChange={onOpenChange} onAdd={onAdd} />)

    fireEvent.change(amountField(), { target: { value: "500000" } })
    fireEvent.click(sourceChip("Khác"))
    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onAdd).not.toHaveBeenCalled()
  })
})
