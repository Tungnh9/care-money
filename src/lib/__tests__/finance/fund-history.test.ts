import { describe, it, expect } from "vitest"

import { buildFundHistory, type FundHistorySources } from "@/lib/finance/fund-history"
import type { FundMove, MetalSale } from "@/lib/finance/types"
import type { Settlement } from "@/lib/budget/types"

// Thời điểm theo giờ máy → ISO (như `at` được ghi) — test không phụ thuộc múi giờ của máy chạy.
function at(year: number, month: number, day: number, hour = 9): string {
  return new Date(year, month - 1, day, hour).toISOString()
}

function move(id: string, kind: FundMove["kind"], amount: number, when: string, extra: Partial<FundMove> = {}) {
  return { id, fundId: "f1", at: when, kind, amount, ...extra } satisfies FundMove
}

function settlement(id: number, month: string, when: string, direction: "deposit" | "withdraw", amount: number) {
  return {
    id,
    month,
    at: when,
    direction,
    amount,
    fundId: "f1",
    fundName: "Quỹ A",
    fundAmountBefore: 0,
    fundAmountAfter: 0,
  } satisfies Settlement
}

function sale(id: number, date: string, received: number, extra: Partial<MetalSale> = {}) {
  return {
    id,
    purchaseId: 1,
    date,
    qty: 1,
    store: "SJC",
    buy: 100_000,
    received,
    fundId: "f1",
    fundName: "Quỹ A",
    ...extra,
  } satisfies MetalSale
}

const NONE: FundHistorySources = { moves: [], settlements: [], goldSales: [], silverSales: [] }

describe("buildFundHistory", () => {
  const SOURCES: FundHistorySources = {
    moves: [
      move("m1", "open", 1_000_000, at(2026, 10, 1)),
      move("m2", "deposit", 500_000, at(2026, 11, 5), { note: "Thưởng" }),
      move("m3", "edit", -100_000, at(2026, 12, 20)),
      // Quỹ khác — không thuộc lịch sử này.
      { ...move("x1", "deposit", 9_000_000, at(2026, 11, 6)), fundId: "f2" },
    ],
    settlements: [
      settlement(1, "2026-10", at(2026, 10, 31, 21), "deposit", 300_000),
      settlement(2, "2026-11", at(2026, 11, 30, 21), "withdraw", 50_000),
      { ...settlement(3, "2026-11", at(2026, 11, 30, 21), "deposit", 7_000_000), fundId: "f2" },
      { ...settlement(4, "2026-09", at(2026, 9, 30, 21), "deposit", 7_000_000), fundId: null },
    ],
    goldSales: [
      sale(1, "15/11/2026", 450_000, { note: "Bán nhẫn" }),
      { ...sale(2, "16/11/2026", 8_000_000), fundId: null },
    ],
    silverSales: [sale(1, "10/12/2026", 250_000)],
  }

  it("merges the fund's own moves, settlements and gold/silver sales, newest first, with the balance after each line", () => {
    const lines = buildFundHistory({ id: "f1", amount: 2_350_000 }, SOURCES)

    expect(lines).toEqual([
      {
        key: "move:m3",
        kind: "edit",
        date: "20/12/2026",
        label: "Sửa số dư",
        amount: -100_000,
        balanceAfter: 2_350_000,
      },
      {
        key: "silver-sale:1",
        kind: "silver-sale",
        date: "10/12/2026",
        label: "Bán bạc",
        amount: 250_000,
        balanceAfter: 2_450_000,
      },
      {
        key: "settlement:2",
        kind: "settlement",
        date: "30/11/2026",
        label: "Tất toán tháng 11/2026",
        amount: -50_000,
        balanceAfter: 2_200_000,
      },
      {
        key: "gold-sale:1",
        kind: "gold-sale",
        date: "15/11/2026",
        label: "Bán vàng",
        amount: 450_000,
        balanceAfter: 2_250_000,
        note: "Bán nhẫn",
      },
      {
        key: "move:m2",
        kind: "deposit",
        date: "05/11/2026",
        label: "Nạp thêm",
        amount: 500_000,
        balanceAfter: 1_800_000,
        note: "Thưởng",
      },
      {
        key: "settlement:1",
        kind: "settlement",
        date: "31/10/2026",
        label: "Tất toán tháng 10/2026",
        amount: 300_000,
        balanceAfter: 1_300_000,
      },
      {
        key: "move:m1",
        kind: "open",
        date: "01/10/2026",
        label: "Mở quỹ",
        amount: 1_000_000,
        balanceAfter: 1_000_000,
      },
    ])
  })

  it("ends with the balance the fund had before its history began: the current balance minus every line", () => {
    // Quỹ có 3.000.000 trước khi có lịch sử — lịch sử cộng thêm 2.350.000.
    const lines = buildFundHistory({ id: "f1", amount: 5_350_000 }, SOURCES)

    expect(lines.at(-1)).toEqual({
      key: "opening",
      kind: "opening",
      date: null,
      label: "Số dư trước khi có lịch sử",
      amount: 3_000_000,
      balanceAfter: 3_000_000,
    })
    expect(lines.at(-2)).toMatchObject({ key: "move:m1", balanceAfter: 4_000_000 })
    expect(lines[0]).toMatchObject({ key: "move:m3", balanceAfter: 5_350_000 })
  })

  it("shows a fund saved before history existed as one opening line carrying its whole balance", () => {
    expect(buildFundHistory({ id: "f1", amount: 800_000 }, NONE)).toEqual([
      {
        key: "opening",
        kind: "opening",
        date: null,
        label: "Số dư trước khi có lịch sử",
        amount: 800_000,
        balanceAfter: 800_000,
      },
    ])
  })

  it("has no lines for an empty fund without history", () => {
    expect(buildFundHistory({ id: "f1", amount: 0 }, NONE)).toEqual([])
  })

  it("labels a withdrawal and a manual deposit by their own kind", () => {
    const lines = buildFundHistory(
      { id: "f1", amount: 150_000 },
      {
        ...NONE,
        moves: [move("a", "deposit", 200_000, at(2026, 12, 1)), move("b", "withdraw", -50_000, at(2026, 12, 2))],
      }
    )

    expect(lines.map((line) => [line.label, line.amount, line.balanceAfter])).toEqual([
      ["Rút ra", -50_000, 150_000],
      ["Nạp thêm", 200_000, 200_000],
    ])
  })

  it("places a sale, which has a day but no time, after the other lines of that same day", () => {
    const lines = buildFundHistory(
      { id: "f1", amount: 300_000 },
      {
        ...NONE,
        moves: [move("a", "deposit", 100_000, at(2026, 12, 10, 23))],
        goldSales: [sale(1, "10/12/2026", 200_000)],
      }
    )

    expect(lines.map((line) => line.key)).toEqual(["gold-sale:1", "move:a"])
  })

  it("keeps a line whose date cannot be read, placing it first in time and showing no date", () => {
    const lines = buildFundHistory(
      { id: "f1", amount: 300_000 },
      {
        ...NONE,
        moves: [move("a", "deposit", 100_000, at(2026, 12, 1))],
        settlements: [settlement(1, "2026-1", "hỏng", "deposit", 200_000)],
      }
    )

    expect(lines).toEqual([
      expect.objectContaining({ key: "move:a", balanceAfter: 300_000 }),
      expect.objectContaining({ key: "settlement:1", date: null, label: "Tất toán", balanceAfter: 200_000 }),
    ])
  })

  it("does not show an opening line that would read 0 ₫", () => {
    const lines = buildFundHistory(
      { id: "f1", amount: 100_000.2 },
      { ...NONE, moves: [move("a", "open", 100_000, at(2026, 12, 1))] }
    )

    expect(lines.map((line) => line.key)).toEqual(["move:a"])
  })
})
