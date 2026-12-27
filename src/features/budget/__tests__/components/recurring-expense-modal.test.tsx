import { describe, it, expect, beforeEach, vi } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { RecurringExpenseModal } from "../../components/recurring-expense-modal"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense } from "@/lib/budget/types"

const TAGS: BudgetTag[] = [
  { label: "Tiền trọ", emoji: "🏠", desc: "", tint: "#FFF0B8", on: true },
  { label: "Trả nợ thẻ", emoji: "🏦", desc: "", tint: "#FFE0C7", on: true },
  { label: "Điện thoại", emoji: "📱", desc: "", tint: "#E4E9F2", on: true },
  { label: "Quẹt thẻ", emoji: "🧾", desc: "", tint: "#F0ECFE", on: true },
]

const RENT: RecurringExpense = {
  id: 1,
  name: "Tiền nhà",
  amount: 3_000_000,
  tag: { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" },
  dueDay: 5,
}

function fill(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } })
}

describe("RecurringExpenseModal", () => {
  beforeEach(() => window.localStorage.clear())

  it("adds a template with a name, amount, tag and due day, then closes", () => {
    const onSave = vi.fn(() => true)
    const onOpenChange = vi.fn()
    render(<RecurringExpenseModal template={null} tags={TAGS} onOpenChange={onOpenChange} onSave={onSave} />)

    expect(screen.getByText("Thêm khoản định kỳ")).toBeInTheDocument()
    fill("Tên", "  Internet  ")
    fill("Số tiền", "250000")
    fireEvent.click(screen.getByRole("button", { name: /Điện thoại/ }))
    fill("Hạn trong tháng", "10")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith({
      name: "Internet",
      amount: 250_000,
      tag: { label: "Điện thoại", emoji: "📱", tint: "#E4E9F2" },
      dueDay: 10,
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("saves without a due day or a tag when both are left empty", () => {
    const onSave = vi.fn(() => true)
    render(<RecurringExpenseModal template={null} tags={TAGS} onOpenChange={vi.fn()} onSave={onSave} />)

    fill("Tên", "Gym")
    fill("Số tiền", "500000")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith({ name: "Gym", amount: 500_000, tag: null, dueDay: undefined })
  })

  it("does not offer the credit-card tags", () => {
    render(<RecurringExpenseModal template={null} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByRole("button", { name: /Tiền trọ/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Quẹt thẻ/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Trả nợ thẻ/ })).not.toBeInTheDocument()
  })

  it("keeps Lưu off until the name and amount are filled and the due day is a day of the month", () => {
    render(<RecurringExpenseModal template={null} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />)
    const save = screen.getByRole("button", { name: "Lưu" })

    expect(save).toBeDisabled()
    fill("Tên", "   ")
    fill("Số tiền", "250000")
    expect(save).toBeDisabled()
    fill("Tên", "Internet")
    expect(save).toBeEnabled()

    fill("Hạn trong tháng", "32")
    expect(save).toBeDisabled()
    expect(screen.getByText("Chọn 1 ngày từ 1 đến 31, hoặc để trống")).toBeInTheDocument()
    fill("Hạn trong tháng", "0")
    expect(save).toBeDisabled()
    fill("Hạn trong tháng", "31")
    expect(save).toBeEnabled()

    fill("Số tiền", "0")
    expect(save).toBeDisabled()
    fill("Số tiền", "1000000000000")
    expect(save).toBeDisabled()
    expect(screen.getByText(/^Tối đa/)).toBeInTheDocument()
  })

  it("prefills the template being edited and sends the edit", () => {
    const onSave = vi.fn(() => true)
    render(<RecurringExpenseModal template={RENT} tags={TAGS} onOpenChange={vi.fn()} onSave={onSave} />)

    expect(screen.getByText("Sửa khoản định kỳ")).toBeInTheDocument()
    expect(screen.getByLabelText("Tên", { exact: false })).toHaveValue("Tiền nhà")
    expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue("3.000.000")
    expect(screen.getByLabelText("Hạn trong tháng", { exact: false })).toHaveValue("5")
    expect(screen.getByRole("button", { name: /Tiền trọ/ })).toHaveClass("border-[var(--ob-color-action)]")

    fill("Số tiền", "3200000")
    fill("Hạn trong tháng", "")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith({ name: "Tiền nhà", amount: 3_200_000, tag: RENT.tag, dueDay: undefined })
  })

  it("keeps the tag of a template whose tag was turned off in Settings", () => {
    const onSave = vi.fn(() => true)
    const offTag = { label: "Cà phê", emoji: "☕", tint: "#EAF1FE" }
    render(
      <RecurringExpenseModal
        template={{ ...RENT, tag: offTag }}
        tags={[...TAGS, { ...offTag, desc: "", on: false }]}
        onOpenChange={vi.fn()}
        onSave={onSave}
      />
    )

    expect(screen.getByRole("button", { name: /Cà phê/ })).toHaveClass("border-[var(--ob-color-action)]")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ tag: offTag }))
  })

  it("stays open with what was typed when the save is refused", () => {
    const onOpenChange = vi.fn()
    render(
      <RecurringExpenseModal template={RENT} tags={TAGS} onOpenChange={onOpenChange} onSave={vi.fn(() => false)} />
    )

    fill("Số tiền", "3200000")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue("3.200.000")
  })

  it("masks the prefilled amount while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <RecurringExpenseModal template={RENT} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />
      </MoneyVisibilityProvider>
    )

    await waitFor(() => expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue(""))
  })
})
