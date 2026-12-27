import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import type { Income } from "@/lib/budget/types"
import { IncomeCard } from "../../components/income-card"

const BONUS: Income = { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus", note: "Thưởng quý" }
const SIDE_JOB: Income = { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" }
const INTEREST: Income = { id: 3, dayKey: "2026-09-05", amount: 120_000, source: "interest" }

const addButton = () => screen.getByRole("button", { name: "Thêm khoản thu" })

describe("IncomeCard", () => {
  beforeEach(() => window.localStorage.clear())

  it("shows the card title and a short hint while nothing was received this month", () => {
    render(<IncomeCard incomes={[]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    expect(screen.getByText("Thu nhập khác tháng này")).toBeInTheDocument()
    expect(screen.getByText("Chưa có khoản thu nào ngoài lương trong tháng này.")).toBeInTheDocument()
    expect(screen.queryByText("Tổng thu khác")).not.toBeInTheDocument()
  })

  it("keeps the entry fields in a dialog opened from Thêm, not on the card", () => {
    render(<IncomeCard incomes={[BONUS]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    expect(screen.queryByLabelText("Số tiền", { exact: false })).not.toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(addButton()).toHaveTextContent("Thêm")

    fireEvent.click(addButton())

    const dialog = screen.getByRole("dialog")
    expect(dialog).toHaveTextContent("Ghi khoản thu khác")
    expect(within(dialog).getByLabelText("Số tiền", { exact: false })).toHaveValue("")
  })

  it("records through the dialog, keeping it open while saving fails and closing it once saved", async () => {
    const onAdd = vi.fn(() => false)
    render(<IncomeCard incomes={[]} onAdd={onAdd} onRemove={vi.fn()} />)

    fireEvent.click(addButton())
    const dialog = screen.getByRole("dialog")
    fireEvent.change(within(dialog).getByLabelText("Số tiền", { exact: false }), { target: { value: "500000" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Làm thêm" }))
    fireEvent.click(within(dialog).getByRole("button", { name: "Ghi khoản thu" }))

    expect(onAdd).toHaveBeenCalledWith({ amount: 500_000, source: "side-job", note: undefined })
    expect(screen.getByRole("dialog")).toBeInTheDocument()

    onAdd.mockReturnValue(true)
    fireEvent.click(within(dialog).getByRole("button", { name: "Ghi khoản thu" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    // Mở lại là 1 hộp mới, các ô trống.
    fireEvent.click(addButton())
    expect(within(screen.getByRole("dialog")).getByLabelText("Số tiền", { exact: false })).toHaveValue("")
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
