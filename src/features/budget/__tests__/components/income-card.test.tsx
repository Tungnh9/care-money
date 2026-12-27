import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import type { Income } from "@/lib/budget/types"
import { IncomeCard } from "../../components/income-card"

const BONUS: Income = { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus", note: "Thưởng quý" }
const SIDE_JOB: Income = { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" }
const INTEREST: Income = { id: 3, dayKey: "2026-09-05", amount: 120_000, source: "interest" }

const amountField = () => screen.getByLabelText("Số tiền", { exact: false })
const noteField = () => screen.getByLabelText("Ghi chú", { exact: false })
const submit = () => screen.getByRole("button", { name: "Ghi khoản thu" })
const sourceGroup = () => screen.getByRole("group", { name: "Nguồn thu" })
const sourceChip = (name: string) => within(sourceGroup()).getByRole("button", { name })

describe("IncomeCard", () => {
  beforeEach(() => window.localStorage.clear())

  it("shows the card title and a short hint while nothing was received this month", () => {
    render(<IncomeCard incomes={[]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    expect(screen.getByText("Thu nhập khác tháng này")).toBeInTheDocument()
    expect(screen.getByText("Chưa có khoản thu nào ngoài lương trong tháng này.")).toBeInTheDocument()
    expect(screen.queryByText("Tổng thu khác")).not.toBeInTheDocument()
  })

  it("offers the five sources in order, none picked at first", () => {
    render(<IncomeCard incomes={[]} onAdd={vi.fn()} onRemove={vi.fn()} />)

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
    render(<IncomeCard incomes={[]} onAdd={vi.fn()} onRemove={vi.fn()} />)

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

  it("sends the amount, source and trimmed note, and clears the form only once saved", () => {
    const onAdd = vi.fn(() => false)
    render(<IncomeCard incomes={[]} onAdd={onAdd} onRemove={vi.fn()} />)

    fireEvent.change(amountField(), { target: { value: "2000000" } })
    fireEvent.click(sourceChip("Thưởng"))
    fireEvent.change(noteField(), { target: { value: "  Thưởng quý  " } })
    fireEvent.click(submit())

    expect(onAdd).toHaveBeenCalledWith({ amount: 2_000_000, source: "bonus", note: "Thưởng quý" })
    // Chưa ghi được (vd. bộ nhớ đầy): giữ nguyên ô nhập để bấm lại.
    expect(amountField()).toHaveValue("2.000.000")
    expect(sourceChip("Thưởng")).toHaveAttribute("aria-pressed", "true")
    expect(noteField()).toHaveValue("  Thưởng quý  ")

    onAdd.mockReturnValue(true)
    fireEvent.click(submit())

    expect(amountField()).toHaveValue("")
    expect(sourceChip("Thưởng")).toHaveAttribute("aria-pressed", "false")
    expect(noteField()).toHaveValue("")
  })

  it("sends no note when the note is left blank", () => {
    const onAdd = vi.fn(() => true)
    render(<IncomeCard incomes={[]} onAdd={onAdd} onRemove={vi.fn()} />)

    fireEvent.change(amountField(), { target: { value: "120000" } })
    fireEvent.click(sourceChip("Lãi/cổ tức"))
    fireEvent.change(noteField(), { target: { value: "   " } })
    fireEvent.click(submit())

    expect(onAdd).toHaveBeenCalledWith({ amount: 120_000, source: "interest", note: undefined })
  })

  it("blocks an amount above 999.999.999.999 đ", () => {
    render(<IncomeCard incomes={[]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    fireEvent.change(amountField(), { target: { value: "1000000000000" } })
    fireEvent.click(sourceChip("Khác"))

    expect(screen.getByText("Tối đa 999.999.999.999 đ")).toBeInTheDocument()
    expect(submit()).toBeDisabled()
  })

  it("lists the incomes newest first with source, day, note and a green plus amount, then their total", () => {
    render(<IncomeCard incomes={[BONUS, SIDE_JOB, INTEREST]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    const rows = screen.getAllByTestId("income-row")
    // 12/09 trước; 2 khoản cùng 05/09 thì khoản ghi sau (id lớn hơn) trước.
    expect(rows.map((row) => row.querySelector("[data-income-source]")?.textContent)).toEqual([
      "Làm thêm",
      "Lãi/cổ tức",
      "Thưởng",
    ])
    expect(within(rows[0]).getByText("12/09")).toBeInTheDocument()
    expect(within(rows[2]).getByText("05/09 · Thưởng quý")).toBeInTheDocument()
    expect(within(rows[0]).getByText(`+ ${formatMoney(500_000)}`)).toHaveStyle({ color: "var(--ob-color-income)" })
    expect(screen.getByText("Tổng thu khác")).toBeInTheDocument()
    expect(screen.getByText(formatMoney(2_620_000))).toHaveStyle({ color: "var(--ob-color-income)" })
    expect(screen.queryByText(/Chưa có khoản thu nào/)).not.toBeInTheDocument()
  })

  it("asks for confirmation, naming the source, amount and day, before removing an income", () => {
    const onRemove = vi.fn()
    render(<IncomeCard incomes={[BONUS, SIDE_JOB]} onAdd={vi.fn()} onRemove={onRemove} />)

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản thu Thưởng" }))

    const dialog = screen.getByRole("alertdialog")
    expect(within(dialog).getByText("Xoá khoản thu?")).toBeInTheDocument()
    expect(within(dialog).getByText("Thưởng", { selector: "strong" })).toBeInTheDocument()
    expect(dialog).toHaveTextContent(formatMoney(2_000_000))
    expect(dialog).toHaveTextContent("05/09")
    expect(onRemove).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá" }))

    expect(onRemove).toHaveBeenCalledWith(BONUS)
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("keeps the income when the confirmation is cancelled", () => {
    const onRemove = vi.fn()
    render(<IncomeCard incomes={[BONUS]} onAdd={vi.fn()} onRemove={onRemove} />)

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản thu Thưởng" }))
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Huỷ" }))

    expect(onRemove).not.toHaveBeenCalled()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("closes the confirmation when the income changed elsewhere, even if its id came back", async () => {
    const onRemove = vi.fn()
    const { rerender } = render(<IncomeCard incomes={[BONUS, SIDE_JOB]} onAdd={vi.fn()} onRemove={onRemove} />)
    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản thu Làm thêm" }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()

    // Tab khác xoá khoản làm thêm rồi ghi 1 khoản mới lấy lại id 2.
    const reused: Income = { id: 2, dayKey: "2026-09-14", amount: 3_000_000, source: "gift" }
    rerender(<IncomeCard incomes={[BONUS, reused]} onAdd={vi.fn()} onRemove={onRemove} />)

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(onRemove).not.toHaveBeenCalled()
  })

  it("masks every amount, in the list and in the confirmation, while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <IncomeCard incomes={[BONUS]} onAdd={vi.fn()} onRemove={vi.fn()} />
      </MoneyVisibilityProvider>
    )
    await waitFor(() => expect(screen.queryByText(/2\.000\.000/)).not.toBeInTheDocument())
    expect(screen.getByText("+ •••••••• ₫")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản thu Thưởng" }))

    const dialog = screen.getByRole("alertdialog")
    expect(dialog).toHaveTextContent("•••••••• ₫")
    expect(dialog).not.toHaveTextContent("2.000.000")
  })
})
