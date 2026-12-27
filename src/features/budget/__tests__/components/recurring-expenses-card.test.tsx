import { describe, it, expect, beforeEach, vi } from "vitest"
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { RecurringExpensesCard } from "../../components/recurring-expenses-card"
import { formatMoney } from "@/lib/format"
import type { RecurringStatus } from "@/lib/budget/budget-calculations"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense } from "@/lib/budget/types"

const TAGS: BudgetTag[] = [{ label: "Tiền trọ", emoji: "🏠", desc: "", tint: "#FFF0B8", on: true }]

const RENT: RecurringExpense = {
  id: 1,
  name: "Tiền nhà",
  amount: 3_000_000,
  tag: { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" },
  dueDay: 5,
}
const INTERNET: RecurringExpense = { id: 2, name: "Internet", amount: 250_000, tag: null, dueDay: 15 }
const GYM: RecurringExpense = { id: 3, name: "Gym", amount: 500_000, tag: null }

const STATUSES: RecurringStatus[] = [
  {
    template: RENT,
    recorded: { id: 9, dayKey: "2026-09-03", amount: 3_000_000, tag: RENT.tag, note: "Tiền nhà", recurringId: 1 },
    due: false,
  },
  { template: INTERNET, recorded: null, due: true },
  { template: GYM, recorded: null, due: false },
]

interface Handlers {
  onAdd?: () => boolean
  onUpdate?: () => boolean
  onRemove?: () => void
  onRecord?: () => boolean
}

function renderCard(statuses: RecurringStatus[] = STATUSES, handlers: Handlers = {}, tags: BudgetTag[] = TAGS) {
  const props = {
    tags,
    onAdd: handlers.onAdd ?? vi.fn(() => true),
    onUpdate: handlers.onUpdate ?? vi.fn(() => true),
    onRemove: handlers.onRemove ?? vi.fn(),
    onRecord: handlers.onRecord ?? vi.fn(() => true),
  }
  const view = render(<RecurringExpensesCard statuses={statuses} {...props} />)
  return {
    ...props,
    rerender: (next: RecurringStatus[]) => view.rerender(<RecurringExpensesCard statuses={next} {...props} />),
  }
}

function row(name: string): HTMLElement {
  const found = screen.getAllByTestId("recurring-row").find((el) => el.textContent?.includes(name))
  if (!found) throw new Error(`Không thấy dòng "${name}"`)
  return found
}

describe("RecurringExpensesCard", () => {
  beforeEach(() => window.localStorage.clear())

  it("invites to add templates when there are none", () => {
    renderCard([])

    expect(screen.getByText("Khoản chi định kỳ")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Chưa có khoản định kỳ nào. Thêm tiền nhà, internet, các gói đăng ký… để mỗi tháng chỉ cần bấm Ghi."
      )
    ).toBeInTheDocument()
  })

  it("lists each template with its tag emoji, amount and due day, in the given order", () => {
    renderCard()

    const rows = screen.getAllByTestId("recurring-row")
    expect(rows.map((r) => within(r).getByText(/Tiền nhà|Internet|Gym/).textContent)).toEqual([
      "Tiền nhà",
      "Internet",
      "Gym",
    ])
    expect(rows[0]).toHaveTextContent("🏠")
    expect(rows[0]).toHaveTextContent(`${formatMoney(3_000_000)} · hạn ngày 5`)
    expect(rows[1]).toHaveTextContent("🏷️")
    expect(rows[2]).toHaveTextContent(formatMoney(500_000))
    expect(rows[2]).not.toHaveTextContent("hạn ngày")
  })

  it("shows each template's tag as it is in Settings now", () => {
    // "Tiền trọ" đã đổi emoji/màu trong Cài đặt sau khi tạo mẫu.
    renderCard(STATUSES, {}, [{ label: "Tiền trọ", emoji: "🏡", desc: "", tint: "#E7F6EF", on: true }])

    expect(row("Tiền nhà")).toHaveTextContent("🏡")
    expect(row("Tiền nhà")).not.toHaveTextContent("🏠")
  })

  it("lays out every row the same way: Sửa/Xoá on the top line, status and Ghi on the bottom line", () => {
    renderCard()

    for (const name of ["Tiền nhà", "Internet", "Gym"]) {
      const [top, bottom] = Array.from(row(name).children) as HTMLElement[]
      expect(within(top).getByText(name)).toBeInTheDocument()
      expect(within(top).getByRole("button", { name: `Sửa khoản định kỳ ${name}` })).toBeInTheDocument()
      expect(within(top).getByRole("button", { name: `Xoá khoản định kỳ ${name}` })).toBeInTheDocument()
      expect(within(top).queryByRole("button", { name: `Ghi ${name}` })).not.toBeInTheDocument()
      expect(bottom).not.toHaveTextContent(name)
    }
    expect(Array.from(row("Tiền nhà").children)[1]).toHaveTextContent("Đã ghi 03/09")
    const internetBottom = Array.from(row("Internet").children)[1] as HTMLElement
    expect(internetBottom).toHaveTextContent("Đến hạn")
    expect(within(internetBottom).getByRole("button", { name: "Ghi Internet" })).toBeInTheDocument()
    const gymBottom = Array.from(row("Gym").children)[1] as HTMLElement
    expect(within(gymBottom).getByRole("button", { name: "Ghi Gym" })).toBeInTheDocument()
  })

  it("shows the day a template was recorded instead of the Ghi button", () => {
    renderCard()

    expect(within(row("Tiền nhà")).getByText("Đã ghi 03/09")).toBeInTheDocument()
    expect(within(row("Tiền nhà")).queryByRole("button", { name: "Ghi Tiền nhà" })).not.toBeInTheDocument()
  })

  it("flags a template past its due day in the expense colour, next to its Ghi button", () => {
    renderCard()

    expect(within(row("Internet")).getByText("Đến hạn")).toHaveClass("text-[var(--ob-color-expense)]")
    expect(within(row("Internet")).getByRole("button", { name: "Ghi Internet" })).toBeInTheDocument()
    expect(within(row("Gym")).queryByText("Đến hạn")).not.toBeInTheDocument()
    expect(within(row("Gym")).getByRole("button", { name: "Ghi Gym" })).toBeInTheDocument()
  })

  it("records a template through the confirmation box, closing it once recorded", async () => {
    const { onRecord } = renderCard()

    fireEvent.click(screen.getByRole("button", { name: "Ghi Internet" }))
    const dialog = screen.getByRole("dialog")
    expect(dialog).toHaveTextContent('Ghi "Internet"')
    fireEvent.change(within(dialog).getByLabelText("Số tiền", { exact: false }), { target: { value: "300000" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Ghi khoản chi" }))

    expect(onRecord).toHaveBeenCalledWith(INTERNET, { amount: 300_000, tag: null })
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("adds a template from the Thêm button", () => {
    const { onAdd, onUpdate } = renderCard([])

    fireEvent.click(screen.getByRole("button", { name: "Thêm" }))
    const dialog = screen.getByRole("dialog")
    fireEvent.change(within(dialog).getByLabelText("Tên", { exact: false }), { target: { value: "Netflix" } })
    fireEvent.change(within(dialog).getByLabelText("Số tiền", { exact: false }), { target: { value: "260000" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }))

    expect(onAdd).toHaveBeenCalledWith({ name: "Netflix", amount: 260_000, tag: null, dueDay: undefined })
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it("edits the template whose Sửa button was pressed", () => {
    const { onAdd, onUpdate } = renderCard()

    fireEvent.click(screen.getByRole("button", { name: "Sửa khoản định kỳ Internet" }))
    const dialog = screen.getByRole("dialog")
    expect(dialog).toHaveTextContent("Sửa khoản định kỳ")
    fireEvent.change(within(dialog).getByLabelText("Số tiền", { exact: false }), { target: { value: "280000" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }))

    expect(onUpdate).toHaveBeenCalledWith(INTERNET, { name: "Internet", amount: 280_000, tag: null, dueDay: 15 })
    expect(onAdd).not.toHaveBeenCalled()
  })

  it("asks before deleting a template, saying the recorded expenses stay", () => {
    const { onRemove } = renderCard()

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản định kỳ Gym" }))
    const dialog = screen.getByRole("alertdialog")
    expect(dialog).toHaveTextContent('Xoá mẫu "Gym" khỏi danh sách định kỳ.')
    expect(dialog).toHaveTextContent("Các khoản chi đã ghi từ mẫu này vẫn giữ nguyên.")
    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá" }))

    expect(onRemove).toHaveBeenCalledWith(GYM)
  })

  it("closes the delete confirmation when the template changed elsewhere", async () => {
    const { onRemove, rerender } = renderCard()
    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản định kỳ Gym" }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()

    rerender([STATUSES[0], STATUSES[1], { template: { ...GYM, amount: 550_000 }, recorded: null, due: false }])

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(onRemove).not.toHaveBeenCalled()
  })

  it("masks every amount while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <RecurringExpensesCard
          statuses={STATUSES}
          tags={TAGS}
          onAdd={vi.fn()}
          onUpdate={vi.fn()}
          onRemove={vi.fn()}
          onRecord={vi.fn()}
        />
      </MoneyVisibilityProvider>
    )

    await waitFor(() => expect(screen.queryByText(formatMoney(3_000_000))).not.toBeInTheDocument())
    expect(row("Tiền nhà")).toHaveTextContent(`${formatMoney(0, true)} · hạn ngày 5`)
    expect(row("Gym")).not.toHaveTextContent("500.000")
  })
})
