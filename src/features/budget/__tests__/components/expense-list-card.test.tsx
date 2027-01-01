import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { act, render, screen, fireEvent, within, waitFor } from "@testing-library/react"

import { wholeText } from "@/test/whole-text"
import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { ExpenseListCard } from "../../components/expense-list-card"
import { TooltipProvider } from "@/components/ui/tooltip"
import { formatMoney } from "@/lib/format"
import { dayKey, shiftDay } from "@/lib/date"
import {
  UNTAGGED_EMOJI,
  UNTAGGED_LABEL,
  type MetalMonthItem,
  type SettlementListItem,
} from "@/lib/budget/budget-calculations"
import { GOLD_NAMING, SILVER_NAMING, type MetalNaming } from "@/lib/finance/metal-naming"
import type { MetalGift, MetalSale } from "@/lib/finance/types"
import type { Expense } from "@/lib/budget/types"
import { toast } from "sonner"
import { downloadBlob } from "@/lib/download-file"
import { buildExpenseCsv } from "../../expense-csv"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// jsdom không tải file thật — test đọc lại tên file và Blob mà thẻ đưa cho downloadBlob.
vi.mock("@/lib/download-file", () => ({ downloadBlob: vi.fn() }))

const EXPENSES: Expense[] = [
  { id: 2, dayKey: "2026-09-02", amount: 50_000, tag: { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF" } },
  { id: 1, dayKey: "2026-09-01", amount: 3_000_000, tag: null, note: "Tiền nhà" },
]

function expandAllDays() {
  for (const header of screen.getAllByTestId("expense-day-header")) {
    if (header.getAttribute("aria-expanded") === "false") fireEvent.click(header)
  }
}

// Mở menu "Khoảng thời gian" ở đầu thẻ rồi chọn 1 mốc.
async function pickRange(label: string) {
  fireEvent.click(screen.getByRole("button", { name: /^Khoảng thời gian/ }))
  fireEvent.click(await screen.findByRole("menuitemradio", { name: label }))
}

function search(text: string) {
  fireEvent.change(screen.getByRole("searchbox", { name: "Tìm khoản chi" }), { target: { value: text } })
}

// Mở hộp "Nhãn" ở đầu thẻ, trả về nhóm chip nhãn bên trong.
async function openTagFilter(): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: /^Nhãn/ }))
  return screen.findByRole("group", { name: "Lọc theo nhãn" })
}

function closing(overrides: Partial<SettlementListItem> = {}): SettlementListItem {
  return {
    id: 1,
    month: "2026-09",
    at: new Date(2026, 8, 30, 21, 0).toISOString(),
    direction: "withdraw",
    amount: 1_500_000,
    fundId: "legacy:Dự phòng",
    fundName: "Dự phòng",
    fundAmountBefore: 10_000_000,
    fundAmountAfter: 8_500_000,
    dayKey: "2026-09-30",
    fundDeleted: false,
    ...overrides,
  }
}

describe("ExpenseListCard", () => {
  beforeEach(() => window.localStorage.clear())

  it("shows the empty state when there are no expenses", () => {
    render(<ExpenseListCard currentMonth="2026-09" expenses={[]} onRemove={vi.fn()} onEdit={vi.fn()} />)

    expect(screen.getByText(/Chưa có khoản chi nào/)).toBeInTheDocument()
  })

  it("shows the card title", () => {
    render(<ExpenseListCard currentMonth="2026-09" expenses={[]} onRemove={vi.fn()} onEdit={vi.fn()} />)

    expect(screen.getByText("Khoản chi tháng này")).toBeInTheDocument()
  })

  it("renders each expense's amount, tag label (or untagged) and note", () => {
    render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)
    expandAllDays()

    expect(screen.getAllByText("50.000 ₫").length).toBeGreaterThan(0)
    expect(screen.getByText("Mua sắm")).toBeInTheDocument()
    expect(screen.getAllByText("3.000.000 ₫").length).toBeGreaterThan(0)
    expect(screen.getByText("Tiền nhà")).toBeInTheDocument()
    expect(screen.getByText("Không gắn thẻ")).toBeInTheDocument()
  })

  it("asks for confirmation, naming the tag, amount and day, before removing an expense", () => {
    const onRemove = vi.fn()
    render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={onRemove} onEdit={vi.fn()} />)

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Mua sắm" }))

    const dialog = screen.getByRole("alertdialog")
    expect(within(dialog).getByText("Xoá khoản chi?")).toBeInTheDocument()
    expect(within(dialog).getByText("Mua sắm", { selector: "strong" })).toBeInTheDocument()
    expect(dialog).toHaveTextContent(formatMoney(50_000))
    expect(dialog).toHaveTextContent("02/09")
    expect(onRemove).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá" }))

    expect(onRemove).toHaveBeenCalledWith(EXPENSES[0])
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("hides the amount in the delete confirmation while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />
      </MoneyVisibilityProvider>
    )
    await waitFor(() => expect(screen.queryByText("50.000 ₫")).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Mua sắm" }))

    const dialog = screen.getByRole("alertdialog")
    expect(dialog).toHaveTextContent("•••••••• ₫")
    expect(dialog).not.toHaveTextContent("50.000")
  })

  it("keeps the expense when the confirmation is cancelled", () => {
    const onRemove = vi.fn()
    render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={onRemove} onEdit={vi.fn()} />)
    expandAllDays()

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Không gắn thẻ" }))
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Huỷ" }))

    expect(onRemove).not.toHaveBeenCalled()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("closes the confirmation when the expense changed elsewhere, even if its id came back", async () => {
    const onRemove = vi.fn()
    const { rerender } = render(
      <ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={onRemove} onEdit={vi.fn()} />
    )
    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Mua sắm" }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()

    // Tab khác xoá khoản 50.000 ₫ rồi ghi 1 khoản mới lấy lại id 2.
    const reused: Expense = { id: 2, dayKey: "2026-09-02", amount: 900_000, tag: null, note: "Khoản khác" }
    rerender(
      <ExpenseListCard currentMonth="2026-09" expenses={[reused, EXPENSES[1]]} onRemove={onRemove} onEdit={vi.fn()} />
    )

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(onRemove).not.toHaveBeenCalled()
  })

  it("calls onEdit with the full expense when its edit button is clicked", () => {
    const onEdit = vi.fn()
    render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={onEdit} />)

    fireEvent.click(screen.getAllByRole("button", { name: /Sửa/ })[0])

    expect(onEdit).toHaveBeenCalledWith(EXPENSES[0])
  })

  it("groups expenses under a date header per day, most recent day first", () => {
    render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

    const headers = screen.getAllByTestId("expense-day-header").map((el) => el.textContent)
    expect(headers[0]).toContain("02/09")
    expect(headers[1]).toContain("01/09")
  })

  it("shows each day's subtotal in its header", () => {
    const sameDay: Expense[] = [
      { id: 1, dayKey: "2026-09-01", amount: 100_000, tag: null },
      { id: 2, dayKey: "2026-09-01", amount: 50_000, tag: null },
    ]
    render(<ExpenseListCard currentMonth="2026-09" expenses={sameDay} onRemove={vi.fn()} onEdit={vi.fn()} />)

    expect(screen.getByTestId("expense-day-header")).toHaveTextContent(formatMoney(150_000))
  })

  it("gives every row within the same day the same background, alternating per day rather than per row", () => {
    const sameDay: Expense[] = [
      { id: 1, dayKey: "2026-09-01", amount: 100_000, tag: null },
      { id: 2, dayKey: "2026-09-01", amount: 50_000, tag: null },
    ]
    render(<ExpenseListCard currentMonth="2026-09" expenses={sameDay} onRemove={vi.fn()} onEdit={vi.fn()} />)

    const rows = screen.getAllByTestId("expense-row")
    const bgClass = [...rows[0].classList].find((c) => c.startsWith("bg-"))
    expect([...rows[1].classList]).toContain(bgClass)
  })

  it("alternates the day block's background between consecutive days", () => {
    render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)
    expandAllDays()

    const rows = screen.getAllByTestId("expense-row")
    const bgClass = [...rows[0].classList].find((c) => c.startsWith("bg-"))
    expect([...rows[1].classList]).not.toContain(bgClass)
  })

  it("gives the header a more distinct background than its own day's transaction rows", () => {
    const sameDay: Expense[] = [{ id: 1, dayKey: "2026-09-01", amount: 100_000, tag: null }]
    render(<ExpenseListCard currentMonth="2026-09" expenses={sameDay} onRemove={vi.fn()} onEdit={vi.fn()} />)

    const header = screen.getByTestId("expense-day-header")
    const row = screen.getByTestId("expense-row")
    const headerBg = [...header.classList].find((c) => c.startsWith("bg-"))
    const rowBg = [...row.classList].find((c) => c.startsWith("bg-"))
    expect(headerBg).not.toBe(rowBg)
  })

  it("adds a divider between consecutive rows in the same day, but not after the last one", () => {
    const sameDay: Expense[] = [
      { id: 1, dayKey: "2026-09-01", amount: 100_000, tag: null },
      { id: 2, dayKey: "2026-09-01", amount: 50_000, tag: null },
    ]
    render(<ExpenseListCard currentMonth="2026-09" expenses={sameDay} onRemove={vi.fn()} onEdit={vi.fn()} />)

    const rows = screen.getAllByTestId("expense-row")
    expect(rows[0].className).toContain("border-b")
    expect(rows[1].className).not.toContain("border-b")
  })

  it("names and badges untagged rows exactly like the tag charts do", () => {
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={[{ id: 1, dayKey: "2026-09-01", amount: 10_000, tag: null }]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const row = screen.getByTestId("expense-row")
    expect(row).toHaveTextContent(UNTAGGED_LABEL)
    expect(row).toHaveTextContent(UNTAGGED_EMOJI)
  })

  it("opens only the most recent day; older days show just the date, total and item count", () => {
    render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

    const [latest, older] = screen.getAllByTestId("expense-day-header")
    expect(latest).toHaveAttribute("aria-expanded", "true")
    expect(older).toHaveAttribute("aria-expanded", "false")
    expect(older).toHaveTextContent("01/09")
    expect(older).toHaveTextContent(formatMoney(3_000_000))
    expect(older).toHaveTextContent("1 khoản")

    const [latestRows, olderRows] = screen.getAllByTestId("expense-day-rows")
    expect(latestRows).not.toHaveAttribute("inert")
    expect(latestRows).toHaveClass("grid-rows-[1fr]")
    expect(olderRows).toHaveAttribute("inert")
    expect(olderRows).toHaveClass("grid-rows-[0fr]")
    expect(within(olderRows).getByText("Tiền nhà")).toBeInTheDocument()
  })

  it("expands and collapses a day when its header is clicked", () => {
    render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)
    const [latest, older] = screen.getAllByTestId("expense-day-header")
    const [latestRows, olderRows] = screen.getAllByTestId("expense-day-rows")

    fireEvent.click(older)
    expect(older).toHaveAttribute("aria-expanded", "true")
    expect(olderRows).not.toHaveAttribute("inert")
    expect(olderRows).toHaveClass("grid-rows-[1fr]")

    fireEvent.click(older)
    expect(olderRows).toHaveAttribute("inert")

    fireEvent.click(latest)
    expect(latest).toHaveAttribute("aria-expanded", "false")
    expect(latestRows).toHaveAttribute("inert")
  })

  it("keeps a day open by date, not position, when a newer day appears above it", () => {
    const { rerender } = render(
      <ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />
    )
    fireEvent.click(screen.getAllByTestId("expense-day-header")[1])

    const newer: Expense = { id: 3, dayKey: "2026-09-03", amount: 20_000, tag: null, note: "Cà phê" }
    rerender(
      <ExpenseListCard currentMonth="2026-09" expenses={[newer, ...EXPENSES]} onRemove={vi.fn()} onEdit={vi.fn()} />
    )

    const headers = screen.getAllByTestId("expense-day-header")
    expect(headers.map((h) => h.getAttribute("aria-expanded"))).toEqual(["true", "false", "true"])
    const rows = screen.getAllByTestId("expense-day-rows")
    expect(rows.map((r) => r.hasAttribute("inert"))).toEqual([false, true, false])
  })

  it("shows the month's settlements in a 'Chốt sổ' block above the first day", () => {
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={EXPENSES}
        settlements={[closing()]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const block = screen.getByTestId("closing-block")
    expect(within(block).getByText("Chốt sổ")).toBeInTheDocument()
    const firstDay = screen.getAllByTestId("expense-day-header")[0]
    expect(block.compareDocumentPosition(firstDay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("has no 'Chốt sổ' block when nothing was settled this month", () => {
    render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

    expect(screen.queryByTestId("closing-block")).not.toBeInTheDocument()
  })

  it("describes a withdrawal: settled month, fund, day, balances and a red minus amount", () => {
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={[]}
        settlements={[closing()]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const row = screen.getByTestId("settlement-row")
    expect(within(row).getByText("Tất toán tháng 9")).toBeInTheDocument()
    expect(within(row).getByText("Rút từ sổ Dự phòng · 30/09")).toBeInTheDocument()
    expect(within(row).getByText("10.000.000 ₫ → 8.500.000 ₫")).toHaveAttribute("aria-hidden", "true")
    expect(within(row).getByText("Số dư sổ từ 10.000.000 ₫ thành 8.500.000 ₫")).toBeInTheDocument()
    expect(within(row).getByText("− 1.500.000 ₫")).toHaveStyle({ color: "var(--ob-color-expense)" })
  })

  it("keeps the screen-reader sentence outside the aria-hidden 'before → after' text", () => {
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={[]}
        settlements={[closing()]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const sentence = screen.getByText("Số dư sổ từ 10.000.000 ₫ thành 8.500.000 ₫")
    expect(sentence).toHaveClass("sr-only")
    expect(sentence.closest('[aria-hidden="true"]')).toBeNull()
  })

  it("marks deposits and withdrawals with the same money-bag icon, tinted by direction", () => {
    const deposit = closing({ id: 2, direction: "deposit", fundName: "Du lịch" })
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={[]}
        settlements={[closing(), deposit]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const badgeOf = (fund: string) => {
      const row = screen.getByText(new RegExp(fund)).closest('[data-testid="settlement-row"]') as HTMLElement
      const icon = row.querySelector("svg") as SVGElement
      expect(icon).toHaveClass("lucide-money-bag")
      expect(icon).toHaveAttribute("aria-hidden", "true")
      return icon.parentElement as HTMLElement
    }
    expect(badgeOf("Du lịch")).toHaveStyle({ color: "var(--ob-color-income)" })
    expect(badgeOf("Dự phòng")).toHaveStyle({ color: "var(--ob-color-expense)" })
  })

  it("describes a deposit with a green plus amount", () => {
    const deposit = closing({
      direction: "deposit",
      amount: 300_000,
      fundId: "legacy:Du lịch",
      fundName: "Du lịch",
      fundAmountBefore: 100_000,
      fundAmountAfter: 400_000,
    })
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={[]}
        settlements={[deposit]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const row = screen.getByTestId("settlement-row")
    expect(within(row).getByText("Nạp vào sổ Du lịch · 30/09")).toBeInTheDocument()
    expect(within(row).getByText("+ 300.000 ₫")).toHaveStyle({ color: "var(--ob-color-income)" })
  })

  it("labels a late settlement with the day it was made", () => {
    const late = closing({ month: "2026-08", dayKey: "2026-09-02", at: new Date(2026, 8, 2, 9).toISOString() })
    render(
      <ExpenseListCard currentMonth="2026-09" expenses={[]} settlements={[late]} onRemove={vi.fn()} onEdit={vi.fn()} />
    )

    const row = screen.getByTestId("settlement-row")
    expect(within(row).getByText("Tất toán tháng 8")).toBeInTheDocument()
    expect(within(row).getByText("Rút từ sổ Dự phòng · bấm ngày 02/09")).toBeInTheDocument()
  })

  it("adds the year when the settled month is in another year", () => {
    const lastYear = closing({ month: "2025-12", dayKey: "2026-01-05", at: new Date(2026, 0, 5, 9).toISOString() })
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={[]}
        settlements={[lastYear]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    expect(within(screen.getByTestId("settlement-row")).getByText("Tất toán tháng 12, 2025")).toBeInTheDocument()
  })

  it.each(["garbage", "2026-13", "2026-9"])(
    "titles a settlement whose month %j is not a year-month just 'Tất toán'",
    (month) => {
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[]}
          settlements={[closing({ month })]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      expect(within(screen.getByTestId("settlement-row")).getByText("Tất toán")).toBeInTheDocument()
    }
  )

  it("marks a fund that no longer exists", () => {
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={[]}
        settlements={[closing({ fundDeleted: true })]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    expect(screen.getByText("Rút từ sổ Dự phòng (đã xoá) · 30/09")).toBeInTheDocument()
  })

  it("keeps the settlements in the order given and offers no buttons on them", () => {
    const rows = [closing({ id: 2, fundName: "Mua xe" }), closing({ id: 1 })]
    render(
      <ExpenseListCard currentMonth="2026-09" expenses={[]} settlements={rows} onRemove={vi.fn()} onEdit={vi.fn()} />
    )

    const rendered = screen.getAllByTestId("settlement-row")
    expect(rendered.map((r) => within(r).getByText(/^Rút từ sổ/).textContent)).toEqual([
      "Rút từ sổ Mua xe · 30/09",
      "Rút từ sổ Dự phòng · 30/09",
    ])
    rendered.forEach((r) => expect(within(r).queryAllByRole("button")).toHaveLength(0))
  })

  it("leaves the day groups, their totals and counts as they were", () => {
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={EXPENSES}
        settlements={[closing({ dayKey: "2026-09-02" })]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const headers = screen.getAllByTestId("expense-day-header")
    expect(headers).toHaveLength(2)
    // Nhóm 02/09 là nhóm duy nhất mà tất toán lọt vào sẽ làm đổi. getByText khớp CẢ chuỗi (toHaveTextContent chỉ khớp
    // một phần: "1.550.000 ₫" vẫn chứa "50.000 ₫"), còn "· 1 khoản" bắt thêm một khoản chi giả trong nhóm.
    expect(within(headers[0]).getByText(formatMoney(50_000))).toBeInTheDocument()
    expect(headers[0]).toHaveTextContent("· 1 khoản")
    expect(headers[1]).toHaveTextContent("1 khoản")
  })

  it("masks every amount in the block while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[]}
          settlements={[closing()]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      </MoneyVisibilityProvider>
    )

    const row = screen.getByTestId("settlement-row")
    await waitFor(() => expect(within(row).getByText("− •••••••• ₫")).toBeInTheDocument())
    expect(row.textContent).not.toMatch(/\d{1,3}(\.\d{3})+/)
  })

  it("still shows the empty-state sentence under the block when no expense is recorded yet", () => {
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={[]}
        settlements={[closing()]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const block = screen.getByTestId("closing-block")
    const empty = screen.getByText(/Chưa có khoản chi nào/)
    expect(block.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(block).not.toContainElement(empty)
  })

  it("wraps a long unbroken fund name inside the row instead of widening the page", () => {
    const longName = "QuỹDựPhòngKhẩnCấpChoCảGiaĐìnhNămNay"
    render(
      <ExpenseListCard
        currentMonth="2026-09"
        expenses={[]}
        settlements={[closing({ fundName: longName })]}
        onRemove={vi.fn()}
        onEdit={vi.fn()}
      />
    )

    const line = screen.getByText(`Rút từ sổ ${longName} · 30/09`)
    expect(line).toHaveClass("wrap-anywhere")
    expect(line.parentElement).toHaveClass("min-w-0")
  })

  describe("card-linked expenses", () => {
    const SWIPE_TAG = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }
    const PAY_TAG = { label: "Trả nợ thẻ", emoji: "🏦", tint: "#FFE0C7" }
    const SWIPE: Expense = {
      id: 3,
      dayKey: "2026-09-03",
      amount: 500_000,
      tag: SWIPE_TAG,
      card: { kind: "swipe", cardId: "legacy:Visa" },
    }
    const CARDS = [
      { id: "legacy:Visa", name: "Visa" },
      { id: "legacy:Master", name: "Master" },
    ]

    it("shows a swipe as 0 out of its amount", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={[SWIPE]} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.getByText(wholeText(`${formatMoney(0)} / ${formatMoney(500_000)}`))).toBeInTheDocument()
    })

    it("keeps a swipe's 0 ₫ in the ordinary amount colour and paints the swiped amount after the slash red", () => {
      const normal: Expense = { id: 4, dayKey: "2026-09-03", amount: 100_000, tag: null }
      render(<ExpenseListCard currentMonth="2026-09" expenses={[SWIPE, normal]} onRemove={vi.fn()} onEdit={vi.fn()} />)

      const swipeAmount = screen.getByText(wholeText(`${formatMoney(0)} / ${formatMoney(500_000)}`))
      expect(swipeAmount).toHaveClass("text-[var(--ob-color-text-muted)]")
      expect(swipeAmount).not.toHaveClass("text-[var(--ob-color-expense)]")
      expect(within(swipeAmount).getByText(formatMoney(500_000))).toHaveClass("text-[var(--ob-color-expense)]")
      const rows = screen.getAllByTestId("expense-row")
      expect(within(rows[1]).getByText(formatMoney(100_000))).toHaveClass("text-[var(--ob-color-text-muted)]")
    })

    it("leaves swipes out of the day total but counts them in the number of expenses", () => {
      const normal: Expense = { id: 4, dayKey: "2026-09-03", amount: 100_000, tag: null }
      render(<ExpenseListCard currentMonth="2026-09" expenses={[SWIPE, normal]} onRemove={vi.fn()} onEdit={vi.fn()} />)

      const header = screen.getByTestId("expense-day-header")
      expect(header).toHaveTextContent(formatMoney(100_000))
      expect(header).not.toHaveTextContent(formatMoney(600_000))
      expect(screen.getAllByTestId("expense-row")).toHaveLength(2)
      expect(header).toHaveTextContent("2 khoản")
    })

    it("shows which card a linked expense went on, or that the card was deleted", () => {
      const orphan: Expense = { ...SWIPE, id: 5, card: { kind: "swipe", cardId: null } }
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[SWIPE, orphan]}
          cards={CARDS}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      expect(screen.getByText("Thẻ Visa")).toBeInTheDocument()
      expect(screen.getByText("Thẻ đã xoá")).toBeInTheDocument()
    })

    it("shows the card's name now, and Thẻ đã xoá for a card id that matches no card", () => {
      const gone: Expense = { ...SWIPE, id: 5, card: { kind: "swipe", cardId: "c-da-xoa" } }
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[SWIPE, gone]}
          cards={[{ id: "legacy:Visa", name: "Visa Gold" }]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      expect(screen.getByText("Thẻ Visa Gold")).toBeInTheDocument()
      expect(screen.getByText("Thẻ đã xoá")).toBeInTheDocument()
    })

    it("tells how the card debt will change before deleting a linked expense", () => {
      const payment: Expense = {
        id: 6,
        dayKey: "2026-09-03",
        amount: 200_000,
        tag: PAY_TAG,
        card: { kind: "payment", cardId: "legacy:Master" },
      }
      const orphan: Expense = { ...SWIPE, id: 7, card: { kind: "swipe", cardId: null } }
      const gone: Expense = { ...SWIPE, id: 8, card: { kind: "swipe", cardId: "c-da-xoa" } }
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[SWIPE, payment, orphan, gone]}
          cards={CARDS}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      fireEvent.click(screen.getAllByRole("button", { name: "Xoá khoản chi Quẹt thẻ" })[0])
      expect(screen.getByRole("alertdialog")).toHaveTextContent(`Nợ thẻ "Visa" sẽ giảm ${formatMoney(500_000)}.`)
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Huỷ" }))

      fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Trả nợ thẻ" }))
      expect(screen.getByRole("alertdialog")).toHaveTextContent(`Nợ thẻ "Master" sẽ tăng ${formatMoney(200_000)}.`)
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Huỷ" }))

      fireEvent.click(screen.getAllByRole("button", { name: "Xoá khoản chi Quẹt thẻ" })[1])
      expect(screen.getByRole("alertdialog")).not.toHaveTextContent("Nợ thẻ")
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Huỷ" }))

      fireEvent.click(screen.getAllByRole("button", { name: "Xoá khoản chi Quẹt thẻ" })[2])
      expect(screen.getByRole("alertdialog")).not.toHaveTextContent("Nợ thẻ")
    })

    it("puts the amount in one wrapping column with the label, so a 320px phone never pushes Sửa/Xoá out of the row", () => {
      render(
        <ExpenseListCard currentMonth="2026-09" expenses={[SWIPE]} cards={CARDS} onRemove={vi.fn()} onEdit={vi.fn()} />
      )

      const amount = screen.getByText(wholeText(`${formatMoney(0)} / ${formatMoney(500_000)}`))
      // Không còn cột số tiền cứng (flex-none + max-w-[40%]) giành chỗ của nhãn và nút: số tiền co và tự ngắt.
      expect(amount).toHaveClass("min-w-0", "wrap-anywhere")
      expect(amount).not.toHaveClass("flex-none")
      expect(amount.className).not.toMatch(/max-w-/)

      const column = amount.parentElement!
      expect(column).toHaveClass("flex", "flex-wrap", "min-w-0", "flex-1")
      const label = screen.getByText("Quẹt thẻ")
      expect(column).toContainElement(label)
      expect(label.parentElement).toHaveClass("min-w-0")
      expect(column).toContainElement(screen.getByText("Thẻ Visa"))

      const row = screen.getByTestId("expense-row")
      expect(row).toContainElement(column)
      expect(screen.getByRole("button", { name: "Xoá khoản chi Quẹt thẻ" }).parentElement).toHaveClass("flex-none")
    })

    it("hides both amounts of a swipe while money is hidden", async () => {
      window.localStorage.setItem("hide-money", "1")
      render(
        <MoneyVisibilityProvider>
          <ExpenseListCard currentMonth="2026-09" expenses={[SWIPE]} onRemove={vi.fn()} onEdit={vi.fn()} />
        </MoneyVisibilityProvider>
      )

      await waitFor(() => expect(screen.queryByText(/500\.000/)).not.toBeInTheDocument())
      expect(screen.getByText(wholeText(`${formatMoney(0, true)} / ${formatMoney(500_000, true)}`))).toBeInTheDocument()
      expect(document.body).not.toHaveTextContent("500.000")

      fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Quẹt thẻ" }))
      expect(screen.getByRole("alertdialog")).not.toHaveTextContent("500.000")
    })
  })
  describe("Vàng/bạc tháng này", () => {
    function giftItem(overrides: Partial<MetalGift & { naming: MetalNaming }> = {}): MetalMonthItem {
      return {
        kind: "gift",
        id: 1,
        purchaseId: 1,
        date: "15/09/2026",
        dayKey: "2026-09-15",
        qty: 1,
        store: "SJC",
        buy: 900_000,
        note: "tặng mẹ",
        naming: GOLD_NAMING,
        ...overrides,
      }
    }

    function saleItem(
      overrides: Partial<MetalSale & { naming: MetalNaming; fundDeleted: boolean }> = {}
    ): MetalMonthItem {
      return {
        kind: "sale",
        id: 1,
        purchaseId: 1,
        date: "16/09/2026",
        dayKey: "2026-09-16",
        qty: 2,
        store: "SJC",
        buy: 900_000,
        received: 1_900_000,
        fundId: "legacy:Quỹ dự phòng",
        fundName: "Quỹ dự phòng",
        fundDeleted: false,
        naming: GOLD_NAMING,
        ...overrides,
      }
    }

    it("lists this month's gifts in their own block, valued at the purchase price", () => {
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={EXPENSES}
          metalMoves={[giftItem()]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      const block = screen.getByTestId("metal-month-block")
      expect(within(block).getByText("Vàng/bạc tháng này")).toBeInTheDocument()
      const row = within(block).getByTestId("metal-month-row")
      expect(within(row).getByText("Tặng 1 phân vàng")).toBeInTheDocument()
      expect(within(row).getByText("15/09 · SJC · tặng mẹ")).toBeInTheDocument()
      expect(within(row).getByText(formatMoney(900_000))).toBeInTheDocument()
      // Không phải khoản chi: không vào nhóm ngày nào.
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(2)
    })

    it("lists a sale with the money received and the fund it went into, next to the gifts", () => {
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={EXPENSES}
          metalMoves={[saleItem(), giftItem()]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      const rows = screen.getAllByTestId("metal-month-row")
      expect(rows).toHaveLength(2)
      expect(within(rows[0]).getByText("Bán 2 phân vàng")).toBeInTheDocument()
      expect(within(rows[0]).getByText("16/09 · SJC · vào Quỹ dự phòng")).toBeInTheDocument()
      expect(within(rows[0]).getByText(formatMoney(1_900_000))).toBeInTheDocument()
      expect(within(rows[1]).getByText("Tặng 1 phân vàng")).toBeInTheDocument()
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(2)
    })

    it("marks a sale whose fund was deleted and adds its note", () => {
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[]}
          metalMoves={[saleItem({ fundDeleted: true, note: "bán bớt", naming: SILVER_NAMING, qty: 1 })]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      const row = screen.getByTestId("metal-month-row")
      expect(within(row).getByText("Bán 1 lượng bạc")).toBeInTheDocument()
      expect(within(row).getByText("16/09 · SJC · vào Quỹ dự phòng (đã xoá) · bán bớt")).toBeInTheDocument()
    })

    it("names silver gifts in lượng and leaves out an empty note", () => {
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[]}
          metalMoves={[giftItem({ naming: SILVER_NAMING, qty: 2, store: "Phú Quý", buy: 1_800_000, note: undefined })]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      const row = screen.getByTestId("metal-month-row")
      expect(within(row).getByText("Tặng 2 lượng bạc")).toBeInTheDocument()
      expect(within(row).getByText("15/09 · Phú Quý")).toBeInTheDocument()
      expect(within(row).getByText(formatMoney(3_600_000))).toBeInTheDocument()
    })

    it("has no block when nothing was given away or sold this month", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.queryByTestId("metal-month-block")).not.toBeInTheDocument()
    })

    it("still shows the empty-state sentence under the block, spaced from it", () => {
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[]}
          metalMoves={[saleItem()]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      expect(screen.getByText("Chưa có khoản chi nào trong tháng này.")).toHaveClass("mt-3")
    })

    it("masks the value of every gift and the money of every sale while money is hidden", async () => {
      window.localStorage.setItem("hide-money", "1")
      render(
        <MoneyVisibilityProvider>
          <ExpenseListCard
            currentMonth="2026-09"
            expenses={[]}
            metalMoves={[giftItem(), saleItem()]}
            onRemove={vi.fn()}
            onEdit={vi.fn()}
          />
        </MoneyVisibilityProvider>
      )

      const rows = screen.getAllByTestId("metal-month-row")
      await waitFor(() => expect(within(rows[0]).getByText("•••••••• ₫")).toBeInTheDocument())
      for (const row of rows) {
        expect(within(row).getByText("•••••••• ₫")).toBeInTheDocument()
        expect(row.textContent).not.toMatch(/\d{1,3}(\.\d{3})+/)
      }
    })
  })

  describe("hover tooltips", () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it("names the edit and delete icons on hover", () => {
      vi.useFakeTimers()
      render(
        <TooltipProvider>
          <ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />
        </TooltipProvider>
      )

      for (const [button, label] of [
        [screen.getByRole("button", { name: "Sửa khoản chi Mua sắm" }), "Sửa"],
        [screen.getByRole("button", { name: "Xoá khoản chi Mua sắm" }), "Xoá"],
      ] as const) {
        fireEvent.pointerEnter(button, { pointerType: "mouse" })
        fireEvent.mouseEnter(button)
        fireEvent.mouseMove(button)
        act(() => {
          vi.advanceTimersByTime(1000)
        })
        expect(screen.getByText(label)).toBeInTheDocument()
        fireEvent.mouseLeave(button)
      }
    })
  })

  describe("mốc thời gian", () => {
    const AUGUST: Expense = { id: 3, dayKey: "2026-08-20", amount: 120_000, tag: null, note: "Sửa xe" }
    const AUGUST_SWIPE: Expense = {
      id: 4,
      dayKey: "2026-08-20",
      amount: 500_000,
      tag: { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" },
      card: { kind: "swipe", cardId: "legacy:Visa" },
    }
    const JULY: Expense = { id: 5, dayKey: "2026-07-05", amount: 80_000, tag: null, note: "Cắt tóc" }
    const ALL = [...EXPENSES, AUGUST, AUGUST_SWIPE, JULY]

    it("shows only this month's expenses by default, under the same title and with no filter result", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.getByText("Khoản chi tháng này")).toBeInTheDocument()
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(2)
      expect(screen.queryByText("Sửa xe")).not.toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Khoảng thời gian: Tháng này" })).toBeInTheDocument()
      expect(screen.queryByTestId("expense-filter-result")).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Xoá lọc" })).not.toBeInTheDocument()
    })

    it("offers the 5 ranges in order, Tháng này picked", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)

      fireEvent.click(screen.getByRole("button", { name: "Khoảng thời gian: Tháng này" }))

      expect(await screen.findByRole("group", { name: "Khoảng thời gian" })).toBeInTheDocument()
      const items = screen.getAllByRole("menuitemradio")
      expect(items.map((item) => item.textContent)).toEqual([
        "Tháng này",
        "Tháng trước",
        "3 tháng gần nhất",
        "Năm nay",
        "Tất cả",
      ])
      expect(items[0]).toHaveAttribute("aria-checked", "true")
    })

    it("lists last month's expenses after picking Tháng trước, with their count and amount spent", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)

      await pickRange("Tháng trước")

      expect(screen.getByText("Khoản chi tháng trước")).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Khoảng thời gian: Tháng trước" })).toBeInTheDocument()
      const headers = screen.getAllByTestId("expense-day-header")
      expect(headers).toHaveLength(1)
      expect(headers[0]).toHaveTextContent("20/08")
      expect(screen.getByText("Sửa xe")).toBeInTheDocument()
      // Khoản quẹt thẻ vẫn là 1 khoản nhưng tính 0 vào "đã chi", như tổng ngày.
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(`2 khoản · đã chi ${formatMoney(120_000)}`)
    })

    it("makes the two numbers of the filter result stand out: a bold count and a bold dark-red amount", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)

      await pickRange("Tháng trước")

      const count = screen.getByTestId("expense-filter-count")
      expect(count.tagName).toBe("STRONG")
      expect(count).toHaveTextContent(/^2$/)
      expect(count).toHaveClass("font-bold")

      const spent = screen.getByTestId("expense-filter-spent")
      expect(spent.tagName).toBe("STRONG")
      expect(spent).toHaveTextContent(formatMoney(120_000))
      expect(spent).toHaveClass("font-bold", "text-[var(--ob-color-expense-strong)]")
      // Chữ nối ("khoản · đã chi") vẫn là chữ thường, không bị in đậm theo.
      expect(screen.getByTestId("expense-filter-result")).toHaveClass("text-[var(--ob-color-text-muted)]")
    })

    it("adds up every month of 3 tháng gần nhất and titles the card after the range", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)

      await pickRange("3 tháng gần nhất")

      expect(screen.getByText("Khoản chi 3 tháng gần nhất")).toBeInTheDocument()
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(4)
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(
        `5 khoản · đã chi ${formatMoney(3_250_000)}`
      )
    })

    it("hides the Chốt sổ and Vàng/bạc blocks while filtering, and Xoá lọc brings the card back as it was", async () => {
      const gift: MetalMonthItem = {
        kind: "gift",
        id: 1,
        purchaseId: 1,
        date: "15/09/2026",
        dayKey: "2026-09-15",
        qty: 1,
        store: "SJC",
        buy: 900_000,
        naming: GOLD_NAMING,
      }
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={ALL}
          settlements={[closing()]}
          metalMoves={[gift]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      await pickRange("Tất cả")

      expect(screen.getByText("Tất cả khoản chi")).toBeInTheDocument()
      expect(screen.queryByTestId("closing-block")).not.toBeInTheDocument()
      expect(screen.queryByTestId("metal-month-block")).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole("button", { name: "Xoá lọc" }))

      expect(screen.getByText("Khoản chi tháng này")).toBeInTheDocument()
      expect(screen.getByTestId("closing-block")).toBeInTheDocument()
      expect(screen.getByTestId("metal-month-block")).toBeInTheDocument()
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(2)
      expect(screen.queryByTestId("expense-filter-result")).not.toBeInTheDocument()
    })

    it("says nothing matches instead of the this-month sentence when the range is empty", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

      await pickRange("Tháng trước")

      expect(screen.getByText("Không có khoản chi nào khớp bộ lọc.")).toBeInTheDocument()
      expect(screen.queryByText(/Chưa có khoản chi nào/)).not.toBeInTheDocument()
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(`0 khoản · đã chi ${formatMoney(0)}`)
    })

    it("still offers the ranges when only older months have expenses", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={[AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.getByText("Chưa có khoản chi nào trong tháng này.")).toHaveClass("mt-3")
      expect(screen.getByRole("button", { name: "Khoảng thời gian: Tháng này" })).toBeInTheDocument()
    })

    it("has no filter bar before any expense is recorded", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={[]} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.queryByRole("button", { name: /^Khoảng thời gian/ })).not.toBeInTheDocument()
    })

    it("masks the amount spent in the filter result while money is hidden", async () => {
      window.localStorage.setItem("hide-money", "1")
      render(
        <MoneyVisibilityProvider>
          <ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />
        </MoneyVisibilityProvider>
      )

      await pickRange("Tất cả")

      const result = screen.getByTestId("expense-filter-result")
      await waitFor(() => expect(result).toHaveTextContent(`5 khoản · đã chi ${formatMoney(0, true)}`))
      expect(result.textContent).not.toMatch(/\d{1,3}(\.\d{3})+/)
    })
  })

  describe("tìm và lọc theo nhãn", () => {
    const FOOD = { label: "Ăn uống", emoji: "🍔", tint: "#F0ECFE" }
    const LUNCH: Expense = { id: 3, dayKey: "2026-09-03", amount: 45_000, tag: FOOD, note: "Cà phê sữa đá" }
    const SWIPE: Expense = {
      id: 4,
      dayKey: "2026-09-03",
      amount: 500_000,
      tag: { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" },
      card: { kind: "swipe", cardId: "legacy:Visa Bạch Kim" },
    }
    const DINNER: Expense = { id: 5, dayKey: "2026-08-15", amount: 120_000, tag: FOOD, note: "Phở bò" }
    const ALL = [LUNCH, SWIPE, ...EXPENSES, DINNER]

    function renderAll() {
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={ALL}
          cards={[{ id: "legacy:Visa Bạch Kim", name: "Visa Bạch Kim" }]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )
    }

    it("finds an expense by its note, tag or card, without Vietnamese marks or case", () => {
      renderAll()

      search("ca phe")
      expect(screen.getAllByTestId("expense-row")).toHaveLength(1)
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Cà phê sữa đá")
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(`1 khoản · đã chi ${formatMoney(45_000)}`)
      // Chỉ lọc theo chữ thì vẫn là tháng này.
      expect(screen.getByText("Khoản chi tháng này")).toBeInTheDocument()

      search("bach kim")
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Thẻ Visa Bạch Kim")

      search("MUA SAM")
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Mua sắm")
    })

    it("searches inside the picked range only", async () => {
      renderAll()

      search("pho")
      expect(screen.getByText("Không có khoản chi nào khớp bộ lọc.")).toBeInTheDocument()

      await pickRange("Tất cả")
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Phở bò")
      expect(screen.getByRole("searchbox", { name: "Tìm khoản chi" })).toHaveValue("pho")
    })

    it("opens every matching day while searching, and only the latest again once the search is cleared", () => {
      renderAll()

      // "the" khớp "Quẹt thẻ" (03/09) và "Không gắn thẻ" (01/09).
      search("the")
      let headers = screen.getAllByTestId("expense-day-header")
      expect(headers.map((h) => h.getAttribute("aria-expanded"))).toEqual(["true", "true"])
      fireEvent.click(headers[1])
      expect(headers[1]).toHaveAttribute("aria-expanded", "false")

      search("")
      headers = screen.getAllByTestId("expense-day-header")
      expect(headers.map((h) => h.getAttribute("aria-expanded"))).toEqual(["true", "false", "false"])
      expect(screen.queryByTestId("expense-filter-result")).not.toBeInTheDocument()
    })

    it("offers a chip per tag of the range, by name with Không gắn thẻ last, none picked", async () => {
      renderAll()

      const group = await openTagFilter()

      const chips = within(group).getAllByRole("button")
      expect(chips.map((chip) => chip.textContent)).toEqual([
        "🍔Ăn uống",
        "🛍️Mua sắm",
        "🧾Quẹt thẻ",
        `${UNTAGGED_EMOJI}${UNTAGGED_LABEL}`,
      ])
      chips.forEach((chip) => expect(chip).toHaveAttribute("aria-pressed", "false"))
    })

    it("keeps only the expenses of the picked tags and counts them on the Nhãn button", async () => {
      renderAll()
      const group = await openTagFilter()

      fireEvent.click(within(group).getByRole("button", { name: "Ăn uống" }))
      expect(within(group).getByRole("button", { name: "Ăn uống" })).toHaveAttribute("aria-pressed", "true")
      expect(screen.getAllByTestId("expense-row")).toHaveLength(1)
      expect(screen.getByRole("button", { name: "Nhãn (1)" })).toBeInTheDocument()

      fireEvent.click(within(group).getByRole("button", { name: UNTAGGED_LABEL }))
      expect(screen.getAllByTestId("expense-row").map((row) => row.textContent)).toEqual([
        expect.stringContaining("Cà phê sữa đá"),
        expect.stringContaining("Tiền nhà"),
      ])
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(
        `2 khoản · đã chi ${formatMoney(3_045_000)}`
      )
      expect(screen.getByRole("button", { name: "Nhãn (2)" })).toBeInTheDocument()

      fireEvent.click(within(group).getByRole("button", { name: "Ăn uống" }))
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Tiền nhà")
    })

    it("keeps a picked tag on offer in a range without it, so it can still be unpicked", async () => {
      renderAll()
      fireEvent.click(within(await openTagFilter()).getByRole("button", { name: "Mua sắm" }))

      await pickRange("Tháng trước")
      expect(screen.getByText("Không có khoản chi nào khớp bộ lọc.")).toBeInTheDocument()

      const group = await openTagFilter()
      expect(
        within(group)
          .getAllByRole("button")
          .map((chip) => chip.textContent)
      ).toEqual(["🍔Ăn uống", "🛍️Mua sắm"])
      fireEvent.click(within(group).getByRole("button", { name: "Mua sắm" }))
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Phở bò")
    })

    it("Xoá lọc empties the search box and unpicks every tag", async () => {
      renderAll()
      search("ca phe")
      fireEvent.click(within(await openTagFilter()).getByRole("button", { name: "Ăn uống" }))

      fireEvent.click(screen.getByRole("button", { name: "Xoá lọc" }))

      expect(screen.getByRole("searchbox", { name: "Tìm khoản chi" })).toHaveValue("")
      expect(screen.getByRole("button", { name: "Nhãn" })).toBeInTheDocument()
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(3)
    })
  })

  describe("tháng đã qua", () => {
    const AUGUST: Expense = { id: 3, dayKey: "2026-08-20", amount: 120_000, tag: null, note: "Sửa xe" }
    const LAST_YEAR: Expense = { id: 4, dayKey: "2025-12-30", amount: 80_000, tag: null, note: "Quà Tết" }
    const READ_ONLY_NOTE = "Khoản chi của các tháng đã qua chỉ để xem, không sửa hay xoá được."

    it("offers no edit or delete on an expense outside this month, and says why", async () => {
      render(
        <ExpenseListCard currentMonth="2026-09" expenses={[...EXPENSES, AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />
      )

      await pickRange("3 tháng gần nhất")
      expandAllDays()

      const rows = screen.getAllByTestId("expense-row")
      expect(rows).toHaveLength(3)
      expect(within(rows[0]).getByRole("button", { name: "Sửa khoản chi Mua sắm" })).toBeInTheDocument()
      expect(within(rows[1]).getByRole("button", { name: "Xoá khoản chi Không gắn thẻ" })).toBeInTheDocument()
      expect(rows[2]).toHaveTextContent("Sửa xe")
      expect(within(rows[2]).queryAllByRole("button")).toHaveLength(0)
      expect(screen.getByText(READ_ONLY_NOTE)).toBeInTheDocument()
    })

    it("says nothing about read-only expenses while the list holds only this month", () => {
      render(
        <ExpenseListCard currentMonth="2026-09" expenses={[...EXPENSES, AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />
      )

      search("tien nha")

      expect(screen.getByTestId("expense-row")).toHaveTextContent("Tiền nhà")
      expect(screen.queryByText(READ_ONLY_NOTE)).not.toBeInTheDocument()
    })

    it("adds the year to a day from another year only", async () => {
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[...EXPENSES, LAST_YEAR]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      await pickRange("Tất cả")

      const headers = screen.getAllByTestId("expense-day-header")
      expect(headers[0]).toHaveTextContent("02/09")
      expect(headers[0]).not.toHaveTextContent("02/09/2026")
      expect(headers[2]).toHaveTextContent("30/12/2025")
    })

    it("draws 31 days at a time, with Xem thêm for the rest, back to 31 when the filter changes", async () => {
      // 40 ngày liền nhau, mỗi ngày 1 khoản: 30/09 lùi về 22/08.
      const many: Expense[] = Array.from({ length: 40 }, (_, i) => ({
        id: i + 1,
        dayKey: shiftDay("2026-09-30", -i),
        amount: 1_000,
        tag: null,
      }))
      render(<ExpenseListCard currentMonth="2026-09" expenses={many} onRemove={vi.fn()} onEdit={vi.fn()} />)
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(30)
      expect(screen.queryByRole("button", { name: /^Xem thêm/ })).not.toBeInTheDocument()

      await pickRange("Tất cả")
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(31)
      // Dòng kết quả vẫn đếm mọi khoản khớp, không chỉ phần đang vẽ.
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(`40 khoản · đã chi ${formatMoney(40_000)}`)

      fireEvent.click(screen.getByRole("button", { name: "Xem thêm 9 ngày" }))
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(40)
      expect(screen.queryByRole("button", { name: /^Xem thêm/ })).not.toBeInTheDocument()

      await pickRange("3 tháng gần nhất")
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(31)
    })
  })

  describe("xuất CSV", () => {
    const AUGUST: Expense = { id: 3, dayKey: "2026-08-20", amount: 120_000, tag: null, note: "Sửa xe" }

    beforeEach(() => {
      vi.mocked(downloadBlob).mockReset()
      vi.mocked(toast.success).mockClear()
      vi.mocked(toast.error).mockClear()
    })

    // Đọc nguyên byte của file rồi giải mã giữ cả BOM (FileReader.readAsText tự bỏ BOM khi đọc).
    function readCsv(blob: Blob): Promise<string> {
      return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onload = () =>
          resolve(new TextDecoder("utf-8", { ignoreBOM: true }).decode(reader.result as ArrayBuffer))
        reader.readAsArrayBuffer(blob)
      })
    }

    function exported(): { name: string; blob: Blob } {
      expect(downloadBlob).toHaveBeenCalledTimes(1)
      const [name, blob] = vi.mocked(downloadBlob).mock.calls[0]
      return { name, blob }
    }

    it("downloads this month's expenses by default as a UTF-8 CSV named after the month", async () => {
      render(
        <ExpenseListCard currentMonth="2026-09" expenses={[...EXPENSES, AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />
      )

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      const { name, blob } = exported()
      expect(name).toBe("chi-tieu-2026-09.csv")
      expect(blob.type).toBe("text/csv;charset=utf-8")
      expect(await readCsv(blob)).toBe(buildExpenseCsv(EXPENSES, []))
      expect(toast.success).toHaveBeenCalledWith("Đã xuất 2 khoản chi")
    })

    it("exports every expense matching the filter, not only the days drawn on screen", async () => {
      const many: Expense[] = Array.from({ length: 40 }, (_, i) => ({
        id: i + 1,
        dayKey: shiftDay("2026-09-30", -i),
        amount: 1_000,
        tag: null,
      }))
      render(<ExpenseListCard currentMonth="2026-09" expenses={many} onRemove={vi.fn()} onEdit={vi.fn()} />)
      await pickRange("Tất cả")

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      const { name, blob } = exported()
      expect(name).toBe(`chi-tieu-tat-ca-${dayKey()}.csv`)
      expect(await readCsv(blob)).toBe(buildExpenseCsv(many, []))
      expect(toast.success).toHaveBeenCalledWith("Đã xuất 40 khoản chi")
    })

    it("exports only what the search kept, under a -loc file name", async () => {
      render(
        <ExpenseListCard currentMonth="2026-09" expenses={[...EXPENSES, AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />
      )
      search("tien nha")

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      const { name, blob } = exported()
      expect(name).toBe("chi-tieu-2026-09-loc.csv")
      expect(await readCsv(blob)).toBe(buildExpenseCsv([EXPENSES[1]], []))
    })

    it("writes the card's name now in the Thẻ column", async () => {
      const swipe: Expense = {
        id: 9,
        dayKey: "2026-09-03",
        amount: 500_000,
        tag: { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" },
        card: { kind: "swipe", cardId: "legacy:Visa" },
      }
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[swipe]}
          cards={[{ id: "legacy:Visa", name: "Visa Gold" }]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      expect(await readCsv(exported().blob)).toContain(",Visa Gold,Quẹt thẻ")
    })

    it("writes the real amounts even while money is hidden, like the JSON backup", async () => {
      window.localStorage.setItem("hide-money", "1")
      render(
        <MoneyVisibilityProvider>
          <ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />
        </MoneyVisibilityProvider>
      )
      await waitFor(() => expect(screen.queryByText("50.000 ₫")).not.toBeInTheDocument())

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      const csv = await readCsv(exported().blob)
      expect(csv).toBe(buildExpenseCsv(EXPENSES, []))
      expect(csv).toContain("3000000")
    })

    it("locks Xuất CSV while nothing matches", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

      await pickRange("Tháng trước")

      expect(screen.getByRole("button", { name: "Xuất CSV" })).toBeDisabled()
    })

    it("has no Xuất CSV before any expense is recorded", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={[]} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.queryByRole("button", { name: "Xuất CSV" })).not.toBeInTheDocument()
    })

    it("reports a download that failed instead of claiming success", () => {
      vi.mocked(downloadBlob).mockImplementationOnce(() => {
        throw new Error("blocked")
      })
      render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      expect(toast.error).toHaveBeenCalledWith("Không xuất được file CSV. Vui lòng thử lại.")
      expect(toast.success).not.toHaveBeenCalled()
    })
  })
})
