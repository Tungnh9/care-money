import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { act, render, screen } from "@testing-library/react"

import { summarizeFinance, type FinanceSummary } from "@/lib/finance/finance-calculations"
import { DEFAULT_FINANCE_STATE } from "@/lib/finance/finance-storage"
import { formatMoney } from "@/lib/format"
import { FinanceSummarySection } from "../../components/finance-summary-section"

const ZERO_SUMMARY: FinanceSummary = {
  savingsTotal: 0,
  debtTotal: 0,
  goldPhan: 0,
  goldCost: 0,
  goldValue: 0,
  goldPL: 0,
  goldPct: 0,
  silverLuong: 0,
  silverCost: 0,
  silverValue: 0,
  silverPL: 0,
  silverPct: 0,
  investCost: 0,
  investValue: 0,
  investPL: 0,
  investPct: 0,
  net: 0,
  netPct: 0,
}

describe("FinanceSummarySection", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("shows the net worth card and every asset's empty-state hint when there is no data", () => {
    render(<FinanceSummarySection savings={[]} cards={[]} invests={[]} summary={ZERO_SUMMARY} />)
    // Tài sản ròng đếm tăng dần (CountMoney) — chờ animation chạy xong trước khi assert.
    act(() => {
      vi.advanceTimersByTime(1200)
    })

    expect(screen.getByText("Tài sản ròng")).toBeInTheDocument()
    expect(screen.getAllByText(formatMoney(0)).length).toBeGreaterThan(0)
    expect(screen.getByText("chưa có quỹ")).toBeInTheDocument()
    // Ô Vàng và ô Bạc đều nói "chưa có" khi chưa giữ gì.
    expect(screen.getAllByText("chưa có")).toHaveLength(2)
    expect(screen.getByText("chưa có khoản nào")).toBeInTheDocument()
    expect(screen.getByText("không nợ")).toBeInTheDocument()
  })

  it("shows real totals and hints, color-coding gold P&L and any outstanding debt", () => {
    const summary: FinanceSummary = {
      ...ZERO_SUMMARY,
      savingsTotal: 10_000_000,
      debtTotal: 2_000_000,
      goldPhan: 20,
      goldValue: 18_000_000,
      goldPL: -1_000_000,
      investValue: 5_000_000,
      net: 31_000_000,
      netPct: 5,
    }

    render(
      <FinanceSummarySection
        savings={[{ id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 10_000_000, target: 20_000_000 }]}
        cards={[
          { id: "legacy:Thẻ A", name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15/08" },
        ]}
        invests={[{ id: 1, name: "Quỹ cổ phiếu", cost: 4_000_000, value: 5_000_000 }]}
        summary={summary}
      />
    )

    act(() => {
      vi.advanceTimersByTime(1200)
    })

    expect(screen.getByText(formatMoney(summary.net))).toBeInTheDocument()
    expect(screen.getByText(formatMoney(10_000_000))).toBeInTheDocument()
    expect(screen.getByText("1 quỹ")).toBeInTheDocument()
    expect(screen.getByText(formatMoney(18_000_000))).toBeInTheDocument()
    expect(screen.getByText("20 phân", { exact: false })).toBeInTheDocument()
    const goldPL = screen.getByText("lỗ " + formatMoney(1_000_000))
    expect(goldPL).toHaveClass("font-bold")
    expect(goldPL).toHaveStyle({ color: "var(--ob-color-expense)" })
    expect(screen.getByText(formatMoney(5_000_000))).toBeInTheDocument()
    expect(screen.getByText("1 khoản")).toBeInTheDocument()
    expect(screen.getByText(formatMoney(2_000_000))).toBeInTheDocument()
    expect(screen.getByText("hạn 15/08")).toBeInTheDocument()
    expect(screen.getByText(formatMoney(2_000_000))).toHaveStyle({ color: "var(--ob-color-expense)" })
  })

  it("colours the savings total green like the Tài chính page, and leaves 0 ₫ in the plain text colour", () => {
    const fund = { id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 3_000_000, target: 20_000_000 }
    const { unmount } = render(
      <FinanceSummarySection
        savings={[fund]}
        cards={[]}
        invests={[]}
        summary={{ ...ZERO_SUMMARY, savingsTotal: 3_000_000, net: 3_000_000 }}
      />
    )

    // Hint nằm ngay dưới số trong cùng ô Tiết kiệm.
    expect(screen.getByText("1 quỹ").previousElementSibling).toHaveStyle({ color: "var(--ob-color-income)" })
    unmount()

    render(<FinanceSummarySection savings={[]} cards={[]} invests={[]} summary={ZERO_SUMMARY} />)
    expect(screen.getByText("chưa có quỹ").previousElementSibling).toHaveStyle({ color: "var(--ob-color-text)" })
  })

  it("calls a break-even gold position hoà vốn in a neutral colour", () => {
    const stores = [{ id: "legacy:SJC", name: "SJC", price: "" }]
    const gold = [{ id: 1, date: "10/08/2026", phan: 10, buy: 8_000_000, store: "SJC" }]
    const summary = summarizeFinance({ ...DEFAULT_FINANCE_STATE, gold, goldStores: stores })
    render(<FinanceSummarySection savings={[]} cards={[]} invests={[]} summary={summary} />)

    expect(screen.getByText("10 phân · hoà vốn", { exact: false })).toBeInTheDocument()
    expect(screen.queryByText("lời", { exact: false })).not.toBeInTheDocument()
    expect(screen.getByText(formatMoney(summary.goldValue))).not.toHaveStyle({ color: "var(--ob-color-income)" })
  })

  it("rounds a fractional gold holding left over from old data in the Vàng hint", () => {
    render(
      <FinanceSummarySection
        savings={[]}
        cards={[]}
        invests={[]}
        summary={{ ...ZERO_SUMMARY, goldPhan: 0.1 + 0.2, goldValue: 300_000 }}
      />
    )

    expect(screen.getByText("0,3 phân", { exact: false })).toBeInTheDocument()
  })
  it("shows the due date of a card that still owes money, skipping a paid-off first card", () => {
    render(
      <FinanceSummarySection
        savings={[]}
        cards={[
          { id: "legacy:Thẻ A", name: "Thẻ A", balance: 0, min: 0, limit: 10_000_000, due: "15" },
          {
            id: "legacy:Thẻ B",
            name: "Thẻ B",
            balance: 2_000_000,
            min: 200_000,
            limit: 10_000_000,
            due: "20 hàng tháng",
          },
        ]}
        invests={[]}
        summary={{ ...ZERO_SUMMARY, debtTotal: 2_000_000 }}
      />
    )

    expect(screen.getByText("hạn 20 hàng tháng")).toBeInTheDocument()
  })

  it("says không nợ when every card is paid off", () => {
    render(
      <FinanceSummarySection
        savings={[]}
        cards={[{ id: "legacy:Thẻ A", name: "Thẻ A", balance: 0, min: 0, limit: 10_000_000, due: "15" }]}
        invests={[]}
        summary={ZERO_SUMMARY}
      />
    )

    expect(screen.getByText("không nợ")).toBeInTheDocument()
    expect(screen.queryByText("hạn 15")).not.toBeInTheDocument()
  })
  it("shows the silver holding in lượng next to gold, colour-coding its gain", () => {
    render(
      <FinanceSummarySection
        savings={[]}
        cards={[]}
        invests={[]}
        summary={{ ...ZERO_SUMMARY, silverLuong: 2, silverCost: 3_600_000, silverValue: 4_000_000, silverPL: 400_000 }}
      />
    )

    const labels = screen
      .getAllByText(/^(Tiết kiệm|Vàng|Bạc|Đầu tư|Nợ thẻ)$/)
      .filter((el) => el.className.includes("uppercase"))
      .map((el) => el.textContent)
    expect(labels).toEqual(["Tiết kiệm", "Vàng", "Bạc", "Đầu tư", "Nợ thẻ"])
    expect(screen.getByText(formatMoney(4_000_000))).toHaveStyle({ color: "var(--ob-color-income)" })
    expect(screen.getByText("2 lượng", { exact: false })).toBeInTheDocument()
    const silverPL = screen.getByText("lời " + formatMoney(400_000))
    expect(silverPL).toHaveClass("font-bold")
    expect(silverPL).toHaveStyle({ color: "var(--ob-color-income)" })
  })

  it("calls a break-even silver position hoà vốn and a losing one lỗ", () => {
    const { rerender } = render(
      <FinanceSummarySection
        savings={[]}
        cards={[]}
        invests={[]}
        summary={{ ...ZERO_SUMMARY, silverLuong: 2, silverCost: 3_600_000, silverValue: 3_600_000 }}
      />
    )
    expect(screen.getByText("2 lượng · hoà vốn", { exact: false })).toBeInTheDocument()

    rerender(
      <FinanceSummarySection
        savings={[]}
        cards={[]}
        invests={[]}
        summary={{ ...ZERO_SUMMARY, silverLuong: 2, silverCost: 3_600_000, silverValue: 3_000_000, silverPL: -600_000 }}
      />
    )
    expect(screen.getByText("lỗ " + formatMoney(600_000))).toHaveStyle({ color: "var(--ob-color-expense)" })
  })
})
