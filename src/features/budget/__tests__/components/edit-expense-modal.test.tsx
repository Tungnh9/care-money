import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import { EditExpenseModal } from "../../components/edit-expense-modal"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { Expense } from "@/lib/budget/types"
import type { CreditCard } from "@/lib/finance/types"

const TAGS: BudgetTag[] = [
  { label: "Tiền trọ", emoji: "🏠", desc: "", tint: "#FFF0B8", on: true },
  { label: "Mua sắm", emoji: "🛍️", desc: "", tint: "#E7F6EF", on: true },
]

const EXPENSE: Expense = {
  id: 1,
  dayKey: "2026-09-01",
  amount: 3_000_000,
  note: "Tiền nhà tháng này",
  tag: { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" },
}

const TAGS_WITH_COFFEE_OFF: BudgetTag[] = [
  ...TAGS,
  { label: "Cà phê", emoji: "☕", desc: "", tint: "#EAF1FE", on: false },
]

const COFFEE_EXPENSE: Expense = {
  id: 3,
  dayKey: "2026-09-03",
  amount: 200_000,
  tag: { label: "Cà phê", emoji: "☕", tint: "#EAF1FE" },
}

describe("EditExpenseModal", () => {
  it("renders nothing when there is no expense being edited", () => {
    render(<EditExpenseModal expense={null} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.queryByText("Sửa khoản chi")).not.toBeInTheDocument()
  })

  it("prefills the amount, tag and note from the given expense", () => {
    render(<EditExpenseModal expense={EXPENSE} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue("3.000.000")
    expect(screen.getByLabelText("Ghi chú", { exact: false })).toHaveValue("Tiền nhà tháng này")
    expect(screen.getByRole("button", { name: /Tiền trọ/ })).toHaveClass("border-[var(--ob-color-action)]")
  })

  it("saves the edited amount, tag and note, then closes", () => {
    const onSave = vi.fn(() => true)
    const onOpenChange = vi.fn()
    render(<EditExpenseModal expense={EXPENSE} tags={TAGS} onOpenChange={onOpenChange} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "5000000" } })
    fireEvent.click(screen.getByRole("button", { name: /Mua sắm/ }))
    fireEvent.change(screen.getByLabelText("Ghi chú", { exact: false }), { target: { value: "Đổi ghi chú" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(EXPENSE, {
      amount: 5_000_000,
      tag: { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF" },
      note: "Đổi ghi chú",
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("closes without saving when Huỷ is clicked", () => {
    const onSave = vi.fn()
    const onOpenChange = vi.fn()
    render(<EditExpenseModal expense={EXPENSE} tags={TAGS} onOpenChange={onOpenChange} onSave={onSave} />)

    fireEvent.click(screen.getByRole("button", { name: "Huỷ" }))

    expect(onSave).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("disables Lưu when the amount is cleared to zero", () => {
    render(<EditExpenseModal expense={EXPENSE} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "" } })

    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })

  it("reseeds its fields when switching to a different expense", () => {
    const { rerender } = render(
      <EditExpenseModal expense={EXPENSE} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />
    )
    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "999" } })

    const other: Expense = { id: 2, dayKey: "2026-09-02", amount: 600_000, tag: null }
    rerender(<EditExpenseModal expense={other} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue("600.000")
  })

  it("keeps a tag that was turned off in Settings when only the amount is edited", () => {
    const onSave = vi.fn()
    render(
      <EditExpenseModal expense={COFFEE_EXPENSE} tags={TAGS_WITH_COFFEE_OFF} onOpenChange={vi.fn()} onSave={onSave} />
    )

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "250000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(COFFEE_EXPENSE, {
      amount: 250_000,
      tag: { label: "Cà phê", emoji: "☕", tint: "#EAF1FE" },
      note: undefined,
    })
  })

  it("shows that turned-off tag as selected so it can still be removed", () => {
    const onSave = vi.fn()
    render(
      <EditExpenseModal expense={COFFEE_EXPENSE} tags={TAGS_WITH_COFFEE_OFF} onOpenChange={vi.fn()} onSave={onSave} />
    )
    const chip = screen.getByRole("button", { name: /Cà phê/ })
    expect(chip).toHaveClass("border-[var(--ob-color-action)]")

    fireEvent.click(chip)
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(COFFEE_EXPENSE, { amount: 200_000, tag: null, note: undefined })
  })

  it("keeps the tag exactly as it was recorded, even if its emoji or colour changed in Settings since", () => {
    const restyled: BudgetTag[] = [{ label: "Tiền trọ", emoji: "🏡", desc: "", tint: "#FFE0C7", on: true }, TAGS[1]]
    const onSave = vi.fn()
    render(<EditExpenseModal expense={EXPENSE} tags={restyled} onOpenChange={vi.fn()} onSave={onSave} />)

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(EXPENSE, {
      amount: 3_000_000,
      tag: { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" },
      note: "Tiền nhà tháng này",
    })
  })

  it("blocks saving an amount above 999.999.999.999 đ", () => {
    render(<EditExpenseModal expense={EXPENSE} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "12345678901234567" } })

    expect(screen.getByText("Tối đa 999.999.999.999 đ")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })
})

const CARDS: CreditCard[] = [
  { id: "legacy:Visa", name: "Visa", balance: 1_000_000, min: 0, limit: 10_000_000, due: "" },
]
const SWIPE_TAG = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }
const PAY_TAG = { label: "Trả nợ thẻ", emoji: "💳", tint: "#EAF1FE" }
const SWIPE: Expense = {
  id: 10,
  dayKey: "2026-09-05",
  amount: 500_000,
  tag: SWIPE_TAG,
  card: { kind: "swipe", cardId: "legacy:Visa" },
}
const PAYMENT: Expense = {
  id: 11,
  dayKey: "2026-09-05",
  amount: 400_000,
  tag: PAY_TAG,
  card: { kind: "payment", cardId: "legacy:Visa" },
}
const TAGS_WITH_CARD: BudgetTag[] = [
  ...TAGS,
  { label: "Quẹt thẻ", emoji: "🧾", desc: "", tint: "#F0ECFE", on: true },
  { label: "Trả nợ thẻ", emoji: "💳", desc: "", tint: "#EAF1FE", on: true },
]

describe("EditExpenseModal with cards", () => {
  it("shows a linked expense's tag and card as text, with no tag chips", () => {
    const onSave = vi.fn(() => true)
    render(
      <EditExpenseModal expense={SWIPE} tags={TAGS_WITH_CARD} cards={CARDS} onOpenChange={vi.fn()} onSave={onSave} />
    )

    expect(screen.getByText("🧾 Quẹt thẻ")).toBeInTheDocument()
    expect(screen.getByText("Thẻ Visa")).toBeInTheDocument()
    expect(screen.getByText("Muốn đổi nhãn hay thẻ thì xoá khoản này rồi ghi lại.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Tiền trọ/ })).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "600000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))
    expect(onSave).toHaveBeenCalledWith(SWIPE, { amount: 600_000, tag: SWIPE_TAG, note: undefined })
  })

  it("shows the card's name now, and keeps checking its debt, after the card was renamed", () => {
    const renamed: CreditCard[] = [{ ...CARDS[0], name: "Visa Gold" }]
    render(
      <EditExpenseModal
        expense={PAYMENT}
        tags={TAGS_WITH_CARD}
        cards={renamed}
        onOpenChange={vi.fn()}
        onSave={vi.fn()}
      />
    )

    expect(screen.getByText("Thẻ Visa Gold")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "1500000" } })
    expect(screen.getByText(/Thẻ "Visa Gold" chỉ còn nợ/)).toBeInTheDocument()
  })

  it("shows Thẻ đã xoá for a linked expense whose card id matches no card", () => {
    const gone: Expense = { ...SWIPE, card: { kind: "swipe", cardId: "c-da-xoa" } }
    render(
      <EditExpenseModal expense={gone} tags={TAGS_WITH_CARD} cards={CARDS} onOpenChange={vi.fn()} onSave={vi.fn()} />
    )

    expect(screen.getByText("Thẻ đã xoá")).toBeInTheDocument()
  })

  it("shows Thẻ đã xoá for a linked expense whose card was deleted", () => {
    const orphan: Expense = { ...SWIPE, card: { kind: "swipe", cardId: null } }
    render(
      <EditExpenseModal expense={orphan} tags={TAGS_WITH_CARD} cards={[]} onOpenChange={vi.fn()} onSave={vi.fn()} />
    )

    expect(screen.getByText("Thẻ đã xoá")).toBeInTheDocument()
  })

  it("blocks raising a payment above the card's debt", () => {
    render(
      <EditExpenseModal expense={PAYMENT} tags={TAGS_WITH_CARD} cards={CARDS} onOpenChange={vi.fn()} onSave={vi.fn()} />
    )

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "1500000" } })

    expect(screen.getByText(/Thẻ "Visa" chỉ còn nợ/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })

  it("blocks lowering a swipe by more than the card still owes", () => {
    const paidDown = [{ ...CARDS[0], balance: 200_000 }]
    render(
      <EditExpenseModal
        expense={SWIPE}
        tags={TAGS_WITH_CARD}
        cards={paidDown}
        onOpenChange={vi.fn()}
        onSave={vi.fn()}
      />
    )

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "100000" } })

    expect(screen.getByText(/Thẻ "Visa" chỉ còn nợ/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
  })

  it("masks the card's debt in the over-debt hint while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    try {
      render(
        <MoneyVisibilityProvider>
          <EditExpenseModal
            expense={PAYMENT}
            tags={TAGS_WITH_CARD}
            cards={CARDS}
            onOpenChange={vi.fn()}
            onSave={vi.fn()}
          />
        </MoneyVisibilityProvider>
      )

      fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "1500000" } })

      await waitFor(() =>
        expect(screen.getByText(`Thẻ "Visa" chỉ còn nợ ${formatMoney(1_000_000, true)}`)).toBeInTheDocument()
      )
      expect(document.body).not.toHaveTextContent(formatMoney(1_000_000))
      expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled()
    } finally {
      window.localStorage.removeItem("hide-money")
    }
  })

  it("does not offer Quẹt thẻ or Trả nợ thẻ when editing an ordinary expense", () => {
    render(
      <EditExpenseModal expense={EXPENSE} tags={TAGS_WITH_CARD} cards={CARDS} onOpenChange={vi.fn()} onSave={vi.fn()} />
    )

    expect(screen.queryByRole("button", { name: /Quẹt thẻ/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Trả nợ thẻ/ })).not.toBeInTheDocument()
  })

  it("keeps an old Trả nợ thẻ expense's own tag selectable", () => {
    const old: Expense = { id: 12, dayKey: "2026-09-05", amount: 300_000, tag: PAY_TAG }
    render(
      <EditExpenseModal expense={old} tags={TAGS_WITH_CARD} cards={CARDS} onOpenChange={vi.fn()} onSave={vi.fn()} />
    )

    expect(screen.getByRole("button", { name: /Trả nợ thẻ/ })).toHaveClass("border-[var(--ob-color-action)]")
  })

  it("stays open when the save is refused", () => {
    const onOpenChange = vi.fn()
    const onSave = vi.fn(() => false)
    render(<EditExpenseModal expense={EXPENSE} tags={TAGS} onOpenChange={onOpenChange} onSave={onSave} />)

    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
  })
})
