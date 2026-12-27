import { describe, it, expect, beforeEach, vi } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { RecordRecurringModal } from "../../components/record-recurring-modal"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense } from "@/lib/budget/types"

// "Tiền trọ" đã đổi emoji/màu trong Cài đặt sau khi tạo mẫu.
const TAGS: BudgetTag[] = [{ label: "Tiền trọ", emoji: "🏡", desc: "", tint: "#E7F6EF", on: true }]

const POWER: RecurringExpense = {
  id: 3,
  name: "Tiền điện",
  amount: 800_000,
  tag: { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" },
  dueDay: 10,
}

describe("RecordRecurringModal", () => {
  beforeEach(() => window.localStorage.clear())

  it("names the template and the tag it will be recorded with, with the amount prefilled", () => {
    render(<RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={vi.fn()} onRecord={vi.fn()} />)

    expect(screen.getByRole("dialog")).toHaveTextContent('Ghi "Tiền điện"')
    expect(screen.getByText("🏡 Tiền trọ · ghi vào hôm nay")).toBeInTheDocument()
    expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue("800.000")
  })

  it("records this month's amount with the tag as it is in Settings now, then closes", () => {
    const onRecord = vi.fn(() => true)
    const onOpenChange = vi.fn()
    render(<RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={onOpenChange} onRecord={onRecord} />)

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "912000" } })
    fireEvent.click(screen.getByRole("button", { name: "Ghi khoản chi" }))

    expect(onRecord).toHaveBeenCalledWith(POWER, {
      amount: 912_000,
      tag: { label: "Tiền trọ", emoji: "🏡", tint: "#E7F6EF" },
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("records an untagged template without a tag", () => {
    const onRecord = vi.fn(() => true)
    render(
      <RecordRecurringModal template={{ ...POWER, tag: null }} tags={TAGS} onOpenChange={vi.fn()} onRecord={onRecord} />
    )

    expect(screen.getByText("🏷️ Không gắn thẻ · ghi vào hôm nay")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Ghi khoản chi" }))

    expect(onRecord).toHaveBeenCalledWith({ ...POWER, tag: null }, { amount: 800_000, tag: null })
  })

  it("stays open when the record is refused", () => {
    const onOpenChange = vi.fn()
    render(
      <RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={onOpenChange} onRecord={vi.fn(() => false)} />
    )

    fireEvent.click(screen.getByRole("button", { name: "Ghi khoản chi" }))

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })

  it("keeps the button off for an empty amount or one over the limit", () => {
    render(<RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={vi.fn()} onRecord={vi.fn()} />)
    const amount = screen.getByLabelText("Số tiền", { exact: false })

    fireEvent.change(amount, { target: { value: "" } })
    expect(screen.getByRole("button", { name: "Ghi khoản chi" })).toBeDisabled()
    fireEvent.change(amount, { target: { value: "1000000000000" } })
    expect(screen.getByRole("button", { name: "Ghi khoản chi" })).toBeDisabled()
    expect(screen.getByText(/^Tối đa/)).toBeInTheDocument()
  })

  it("masks the prefilled amount while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={vi.fn()} onRecord={vi.fn()} />
      </MoneyVisibilityProvider>
    )

    // Hộp tự focus vào ô đầu tiên (chính ô số tiền) — rời ô thì số bị che lại.
    const amount = screen.getByLabelText("Số tiền", { exact: false })
    await waitFor(() => expect(amount).toHaveFocus())
    fireEvent.blur(amount)

    await waitFor(() => expect(amount).toHaveValue(""))
    expect(amount).toHaveAttribute("placeholder", "••••••••")
  })
})
