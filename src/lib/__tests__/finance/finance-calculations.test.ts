import { describe, it, expect } from "vitest"

import {
  phanToChi,
  formatPhan,
  formatLuong,
  pct1,
  summarizeFinance,
  parseDueDay,
  nearestDueCard,
  goldReferencePricePerPhan,
} from "@/lib/finance/finance-calculations"
import { DEFAULT_FINANCE_STATE, type FinanceState } from "@/lib/finance/finance-storage"

describe("phanToChi", () => {
  it("formats an exact multiple of 10 phân as whole chỉ", () => {
    expect(phanToChi(60)).toBe("6 chỉ")
  })

  it("includes the remaining phân when not an exact multiple of 10", () => {
    expect(phanToChi(63)).toBe("6 chỉ 3 phân")
  })

  it("shows only phân, with no leading 0 chỉ, when under 1 chỉ", () => {
    expect(phanToChi(7)).toBe("7 phân")
  })

  it("rounds a fractional phân left over from old data to 1 decimal with a comma, not floating-point noise", () => {
    expect(phanToChi(12.3)).toBe("1 chỉ 2,3 phân")
    expect(phanToChi(0.1 + 0.2)).toBe("0,3 phân")
  })

  it("carries a value that rounds up to 10 phân into a whole chỉ", () => {
    expect(phanToChi(9.96)).toBe("1 chỉ")
  })
})

describe("pct1", () => {
  it("formats a positive number with a leading plus and comma decimal", () => {
    expect(pct1(12.34)).toBe("+12,3%")
  })

  it("formats a negative number with a minus sign and no double sign", () => {
    expect(pct1(-4.06)).toBe("−4,1%")
  })

  it("formats zero as positive", () => {
    expect(pct1(0)).toBe("+0,0%")
  })
})

describe("summarizeFinance", () => {
  it("returns all zeros when there is no data yet", () => {
    const summary = summarizeFinance(DEFAULT_FINANCE_STATE)

    expect(summary).toEqual({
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
    })
  })

  it("sums savings and debt across multiple entries", () => {
    const state: FinanceState = {
      ...DEFAULT_FINANCE_STATE,
      savings: [
        { id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 },
        { id: "legacy:Quỹ du lịch", name: "Quỹ du lịch", amount: 2_000_000, target: 10_000_000 },
      ],
      cards: [{ id: "legacy:Thẻ A", name: "Thẻ A", balance: 1_500_000, min: 200_000, limit: 10_000_000, due: "15" }],
    }

    const summary = summarizeFinance(state)
    expect(summary.savingsTotal).toBe(7_000_000)
    expect(summary.debtTotal).toBe(1_500_000)
    expect(summary.net).toBe(5_500_000)
  })

  it("computes gold P&L from cost basis vs. each purchase's own store price", () => {
    const state: FinanceState = {
      ...DEFAULT_FINANCE_STATE,
      gold: [
        { id: 1, date: "01/01/2026", phan: 20, buy: 900_000, store: "SJC" },
        { id: 2, date: "02/01/2026", phan: 10, buy: 950_000, store: "SJC" },
      ],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "1.000.000" }],
    }

    const summary = summarizeFinance(state)
    expect(summary.goldPhan).toBe(30)
    expect(summary.goldCost).toBe(20 * 900_000 + 10 * 950_000)
    expect(summary.goldValue).toBe(30 * 1_000_000)
    expect(summary.goldPL).toBe(summary.goldValue - summary.goldCost)
    expect(summary.goldPct).toBeCloseTo((summary.goldPL / summary.goldCost) * 100)
  })

  it("values each purchase against its OWN store's price, not one price for everyone", () => {
    const state: FinanceState = {
      ...DEFAULT_FINANCE_STATE,
      gold: [
        { id: 1, date: "01/01/2026", phan: 10, buy: 900_000, store: "SJC" },
        { id: 2, date: "02/01/2026", phan: 10, buy: 900_000, store: "PNJ" },
      ],
      goldStores: [
        { id: "legacy:SJC", name: "SJC", price: "1.000.000" },
        { id: "legacy:PNJ", name: "PNJ", price: "800.000" },
      ],
    }

    const summary = summarizeFinance(state)
    // SJC: 10*1.000.000 = 10.000.000 | PNJ: 10*800.000 = 8.000.000 -> tổng 18.000.000,
    // KHÔNG PHẢI 20 phân * 1 giá chung nào cả.
    expect(summary.goldValue).toBe(10_000_000 + 8_000_000)
    expect(summary.goldCost).toBe(9_000_000 + 9_000_000)
    expect(summary.goldPL).toBe(18_000_000 - 18_000_000)
  })

  it("computes investment P&L and rolls everything into net worth", () => {
    const state: FinanceState = {
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 }],
      cards: [{ id: "legacy:Thẻ A", name: "Thẻ A", balance: 1_000_000, min: 100_000, limit: 5_000_000, due: "10" }],
      gold: [{ id: 1, date: "01/01/2026", phan: 10, buy: 900_000, store: "SJC" }],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "950.000" }],
      invests: [{ id: 1, name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 }],
    }

    const summary = summarizeFinance(state)
    expect(summary.investCost).toBe(10_000_000)
    expect(summary.investValue).toBe(12_000_000)
    expect(summary.investPL).toBe(2_000_000)
    expect(summary.investPct).toBeCloseTo(20)
    expect(summary.net).toBe(5_000_000 + 10 * 950_000 + 12_000_000 - 1_000_000)
    expect(summary.netPct).toBeCloseTo(
      ((summary.goldPL + summary.investPL) / (summary.goldCost + summary.investCost)) * 100
    )
  })
})

describe("goldReferencePricePerPhan", () => {
  const STORES = [
    { id: "legacy:SJC", name: "SJC", price: "1.000.000" },
    { id: "legacy:PNJ", name: "PNJ", price: "800.000" },
    { id: "legacy:DOJI", name: "DOJI", price: "" },
  ]

  it("uses the holdings-weighted price while some gold is held", () => {
    expect(goldReferencePricePerPhan({ goldPhan: 20, goldValue: 19_000_000 }, STORES)).toBe(950_000)
  })

  it("falls back to the average price of the stores that have one when no gold is held yet", () => {
    expect(goldReferencePricePerPhan({ goldPhan: 0, goldValue: 0 }, STORES)).toBe(900_000)
  })

  it("returns 0 when no gold is held and no store has a price", () => {
    expect(
      goldReferencePricePerPhan({ goldPhan: 0, goldValue: 0 }, [{ id: "legacy:DOJI", name: "DOJI", price: "" }])
    ).toBe(0)
    expect(goldReferencePricePerPhan({ goldPhan: 0, goldValue: 0 }, [])).toBe(0)
  })
})

describe("summarizeFinance — cửa hàng chưa nhập giá", () => {
  it("values gold from a store without a price at cost, so net worth does not drop by the whole holding", () => {
    const state: FinanceState = {
      ...DEFAULT_FINANCE_STATE,
      gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 8_000_000, store: "SJC" }],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "" }],
    }

    const summary = summarizeFinance(state)

    expect(summary.goldValue).toBe(80_000_000)
    expect(summary.goldPL).toBe(0)
    expect(summary.goldPct).toBe(0)
    expect(summary.net).toBe(80_000_000)
  })
})

describe("formatPhan", () => {
  it("prints whole phân as is and rounds a fractional one to 1 decimal with a comma", () => {
    expect(formatPhan(30)).toBe("30")
    expect(formatPhan(0.1 + 0.2)).toBe("0,3")
    expect(formatPhan(12.34)).toBe("12,3")
  })
})

describe("parseDueDay", () => {
  it("reads the day of the month from the usual ways of writing a due date", () => {
    expect(parseDueDay("15")).toBe(15)
    expect(parseDueDay("15 hàng tháng")).toBe(15)
    expect(parseDueDay("05/10")).toBe(5)
    expect(parseDueDay("ngày 25")).toBe(25)
  })

  it("returns null when the first number is not a day of the month, or there is none", () => {
    expect(parseDueDay("0")).toBeNull()
    expect(parseDueDay("45")).toBeNull()
    expect(parseDueDay("cuối tháng")).toBeNull()
  })
})

describe("nearestDueCard", () => {
  // 30/09/2026
  const TODAY = new Date(2026, 8, 30)

  function card(name: string, due: string, balance: number) {
    return { id: `legacy:${name}`, name, balance, min: 0, limit: 10_000_000, due }
  }

  it("picks the card whose next due date comes first, not the first card added", () => {
    const cards = [card("Thẻ A", "25/10", 1_000_000), card("Thẻ B", "05/10", 2_000_000)]

    // A: ngày 25 đã qua trong tháng 9 → 25/10 (25 ngày nữa); B: ngày 5 → 05/10 (5 ngày nữa).
    expect(nearestDueCard(cards, TODAY)?.name).toBe("Thẻ B")
  })

  it("ignores cards that are already paid off, and returns null when none still owes", () => {
    const paid = card("Thẻ C", "01", 0)
    const owing = card("Thẻ A", "25", 1_000_000)

    expect(nearestDueCard([paid, owing], TODAY)?.name).toBe("Thẻ A")
    expect(nearestDueCard([paid], TODAY)).toBeNull()
    expect(nearestDueCard([], TODAY)).toBeNull()
  })

  it("puts a card whose due date cannot be read after every readable one", () => {
    const cards = [card("Thẻ không rõ", "cuối tháng", 1_000_000), card("Thẻ rõ", "28", 1_000_000)]

    expect(nearestDueCard(cards, TODAY)?.name).toBe("Thẻ rõ")
    expect(nearestDueCard([cards[0]], TODAY)?.name).toBe("Thẻ không rõ")
  })

  it("moves a due day that a short month does not have to that month's last day", () => {
    // 27/02/2026: hạn "31" rơi vào 28/02 (1 ngày nữa), sớm hơn hạn "5" (05/03, 6 ngày nữa).
    const cards = [card("Hạn 5", "5", 1_000_000), card("Hạn 31", "31", 1_000_000)]

    expect(nearestDueCard(cards, new Date(2026, 1, 27))?.name).toBe("Hạn 31")
  })
})

describe("summarizeFinance — tích lũy bạc", () => {
  const silver = [
    { id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "Phú Quý" },
    { id: 2, date: "11/08/2026", luong: 3, buy: 2_100_000, store: "Ancarat" },
  ]
  // Ancarat chưa nhập giá hôm nay → lần mua ở đó tạm tính theo giá mua của chính nó.
  const silverStores = [
    { id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" },
    { id: "legacy:Ancarat", name: "Ancarat", price: "" },
  ]

  it("values each silver purchase at its own store's price per lượng", () => {
    const summary = summarizeFinance({ ...DEFAULT_FINANCE_STATE, silver, silverStores })

    expect(summary.silverLuong).toBe(5)
    expect(summary.silverCost).toBe(2 * 1_800_000 + 3 * 2_100_000)
    expect(summary.silverValue).toBe(2 * 2_000_000 + 3 * 2_100_000)
    expect(summary.silverPL).toBe(400_000)
    expect(summary.silverPct).toBe((400_000 / 9_900_000) * 100)
  })

  it("counts silver into net worth and into the overall % next to gold and investments", () => {
    const summary = summarizeFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ", name: "Quỹ", amount: 1_000_000, target: 0 }],
      gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "1.000.000" }],
      silver,
      silverStores,
      invests: [{ id: 1, name: "Quỹ mở", cost: 1_000_000, value: 1_100_000 }],
    })

    // 1.000.000 tiết kiệm + 10.000.000 vàng + 10.300.000 bạc + 1.100.000 đầu tư.
    expect(summary.net).toBe(22_400_000)
    // Lãi (1.000.000 vàng + 400.000 bạc + 100.000 đầu tư) / vốn (9.000.000 + 9.900.000 + 1.000.000).
    expect(summary.netPct).toBe((1_500_000 / 19_900_000) * 100)
  })

  it("leaves every gold-only figure unchanged when there is no silver", () => {
    const goldOnly = {
      ...DEFAULT_FINANCE_STATE,
      gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "1.000.000" }],
    }
    const summary = summarizeFinance(goldOnly)

    expect(summary.net).toBe(10_000_000)
    expect(summary.netPct).toBe((1_000_000 / 9_000_000) * 100)
    expect(summary.silverValue).toBe(0)
  })
})

describe("formatLuong", () => {
  it("prints whole lượng with Vietnamese thousands grouping", () => {
    expect(formatLuong(3)).toBe("3")
    expect(formatLuong(1_200)).toBe("1.200")
  })

  it("shows a fractional lượng typed into a backup file with up to 2 decimals and a comma", () => {
    expect(formatLuong(26.666666)).toBe("26,67")
    expect(formatLuong(0.1 + 0.2)).toBe("0,3")
  })
})

describe("summarizeFinance — đã tặng", () => {
  it("holds only what is left of each purchase after its gifts, at today's price", () => {
    const summary = summarizeFinance({
      ...DEFAULT_FINANCE_STATE,
      gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "1.000.000" }],
      goldGifts: [{ id: 1, purchaseId: 1, date: "12/10/2026", qty: 1, store: "SJC", buy: 900_000 }],
      silver: [{ id: 1, date: "10/08/2026", luong: 3, buy: 1_800_000, store: "Phú Quý" }],
      silverStores: [{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }],
      silverGifts: [{ id: 1, purchaseId: 1, date: "12/10/2026", qty: 1, store: "Phú Quý", buy: 1_800_000 }],
    })

    expect(summary.goldPhan).toBe(9)
    expect(summary.goldCost).toBe(8_100_000)
    expect(summary.goldValue).toBe(9_000_000)
    expect(summary.silverLuong).toBe(2)
    expect(summary.silverValue).toBe(4_000_000)
    expect(summary.net).toBe(13_000_000)
  })
})

describe("summarizeFinance — đã bán", () => {
  it("holds only what is left after both gifts and sales", () => {
    const summary = summarizeFinance({
      ...DEFAULT_FINANCE_STATE,
      gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "1.000.000" }],
      goldGifts: [{ id: 1, purchaseId: 1, date: "12/10/2026", qty: 1, store: "SJC", buy: 900_000 }],
      goldSales: [
        {
          id: 1,
          purchaseId: 1,
          date: "15/10/2026",
          qty: 2,
          store: "SJC",
          buy: 900_000,
          received: 1_900_000,
          fundId: "legacy:Quỹ A",
          fundName: "Quỹ A",
        },
      ],
    })

    expect(summary.goldPhan).toBe(7)
    expect(summary.goldCost).toBe(6_300_000)
    expect(summary.goldValue).toBe(7_000_000)
  })
})
