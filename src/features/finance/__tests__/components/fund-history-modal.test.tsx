import { describe, it, expect, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import type { FundHistorySources } from "@/lib/finance/fund-history"
import type { SavingsFund } from "@/lib/finance/types"
import { FundHistoryModal } from "../../components/fund-history-modal"

// Thời điểm theo giờ máy → ISO, như `at` được ghi.
function at(year: number, month: number, day: number): string {
  return new Date(year, month - 1, day, 9).toISOString()
}

const FUND: SavingsFund = { id: "f1", name: "Quỹ du lịch", amount: 3_450_000, target: 10_000_000 }

const SOURCES: FundHistorySources = {
  moves: [
    { id: "m1", fundId: "f1", at: at(2026, 11, 2), kind: "deposit", amount: 500_000, note: "Thưởng" },
    { id: "m2", fundId: "f1", at: at(2026, 12, 20), kind: "withdraw", amount: -200_000 },
  ],
  settlements: [
    {
      id: 1,
      month: "2026-11",
      at: at(2026, 11, 30),
      direction: "deposit",
      amount: 150_000,
      fundId: "f1",
    },
  ],
  goldSales: [{ id: 1, date: "10/12/2026", received: 1_000_000, fundId: "f1" }],
  silverSales: [],
}

function rows() {
  return screen.getAllByTestId("fund-history-row")
}

describe("FundHistoryModal", () => {
  it("renders nothing without a fund", () => {
    render(<FundHistoryModal fund={null} sources={SOURCES} onOpenChange={vi.fn()} />)

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("names the fund and its balance, then lists its history newest first", () => {
    render(<FundHistoryModal fund={FUND} sources={SOURCES} onOpenChange={vi.fn()} />)

    expect(screen.getByRole("dialog", { name: 'Lịch sử quỹ "Quỹ du lịch"' })).toBeInTheDocument()
    expect(screen.getByText(`Hiện có: ${formatMoney(3_450_000)}`)).toBeInTheDocument()
    expect(rows().map((row) => within(row).getByTestId("fund-history-label").textContent)).toEqual([
      "Rút ra",
      "Bán vàng",
      "Tất toán tháng 11/2026",
      "Nạp thêm",
      "Số dư trước khi có lịch sử",
    ])
  })

  it("shows each line's date, note, signed amount in green or red, and the balance after it", () => {
    render(<FundHistoryModal fund={FUND} sources={SOURCES} onOpenChange={vi.fn()} />)

    const [withdraw, sale, , deposit] = rows()
    expect(within(withdraw).getByText("20/12/2026")).toBeInTheDocument()
    expect(within(withdraw).getByText(`− ${formatMoney(200_000)}`)).toHaveClass("text-[var(--ob-color-expense)]")
    expect(within(withdraw).getByText(`Số dư ${formatMoney(3_450_000)}`)).toBeInTheDocument()

    expect(within(sale).getByText(`+ ${formatMoney(1_000_000)}`)).toHaveClass("text-[var(--ob-color-income)]")
    expect(within(sale).getByText(`Số dư ${formatMoney(3_650_000)}`)).toBeInTheDocument()

    expect(within(deposit).getByText("02/11/2026 · Thưởng")).toBeInTheDocument()
    expect(within(deposit).getByText(`Số dư ${formatMoney(2_500_000)}`)).toBeInTheDocument()
  })

  it("ends with the balance the fund had before history, as a plain amount", () => {
    render(<FundHistoryModal fund={FUND} sources={SOURCES} onOpenChange={vi.fn()} />)

    const opening = rows().at(-1) as HTMLElement
    expect(within(opening).getByText(formatMoney(2_000_000))).not.toHaveClass(
      "text-[var(--ob-color-income)]",
      "text-[var(--ob-color-expense)]"
    )
    expect(within(opening).queryByText(/^Số dư \d/)).not.toBeInTheDocument()
  })

  it("says there is nothing yet for an empty fund with no history", () => {
    const empty = { moves: [], settlements: [], goldSales: [], silverSales: [] }
    render(<FundHistoryModal fund={{ ...FUND, amount: 0 }} sources={empty} onOpenChange={vi.fn()} />)

    expect(screen.getByText("Quỹ này chưa có lịch sử nào.")).toBeInTheDocument()
    expect(screen.queryByTestId("fund-history-row")).not.toBeInTheDocument()
  })

  it("is read-only: the only button closes it", () => {
    const onOpenChange = vi.fn()
    render(<FundHistoryModal fund={FUND} sources={SOURCES} onOpenChange={onOpenChange} />)

    expect(
      within(screen.getByRole("dialog"))
        .getAllByRole("button")
        .map((b) => b.textContent)
    ).toEqual(["Đóng"])
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }))

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("scrolls only the list, so the title and the close button stay in view", () => {
    render(<FundHistoryModal fund={FUND} sources={SOURCES} onOpenChange={vi.fn()} />)

    // jsdom không dàn trang — chỉ khoá đúng class mà việc cuộn dựa vào. Cả hộp cùng cuộn thì nút "Đóng" (nhận focus
    // lúc mở) kéo hộp xuống cuối: mở ra đã thấy dòng cũ nhất, tiêu đề và các dòng mới nhất bị đẩy khuất.
    expect(screen.getByRole("dialog")).toHaveClass("flex", "flex-col")
    expect(screen.getByRole("list")).toHaveClass("min-h-0", "overflow-y-auto")
  })

  it("closes on Escape", () => {
    const onOpenChange = vi.fn()
    render(<FundHistoryModal fund={FUND} sources={SOURCES} onOpenChange={onOpenChange} />)

    fireEvent.keyDown(window, { key: "Escape" })

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("masks every amount while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <FundHistoryModal fund={FUND} sources={SOURCES} onOpenChange={vi.fn()} />
      </MoneyVisibilityProvider>
    )

    await waitFor(() => expect(screen.getByText(`Hiện có: ${formatMoney(0, true)}`)).toBeInTheDocument())
    expect(screen.getByRole("dialog").textContent).not.toMatch(/\d{1,3}(\.\d{3})+/)
    window.localStorage.removeItem("hide-money")
  })
})
