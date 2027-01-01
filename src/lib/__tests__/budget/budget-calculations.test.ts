import { describe, it, expect } from "vitest"

import {
  totalExpensesForMonth,
  salaryForMonth,
  signedSettledForMonth,
  remainingToSettle,
  breakdownByTag,
  groupExpensesByDay,
  monthlyExpenseTotals,
  monthlyTagBreakdown,
  countedAmount,
  swipedAmount,
  swipedTotal,
  unsettledPastMonths,
  hasSalaryRecord,
  INCOME_SOURCES,
  otherIncomeForMonth,
  incomeForMonth,
  sameIncome,
  settlementsMadeInMonth,
  metalMovesMadeInMonth,
  tagChartColors,
  CHART_PALETTE,
  UNTAGGED_CHART_COLOR,
  exceedsBudgetAmountLimit,
  MAX_BUDGET_AMOUNT,
  sameExpense,
  sameRecurring,
  recordedFromRecurring,
  recurringStatusForMonth,
} from "@/lib/budget/budget-calculations"
import type { Expense, Income, MonthlySalary, Settlement } from "@/lib/budget/types"
import { GOLD_NAMING, SILVER_NAMING } from "@/lib/finance/metal-naming"
import type { MetalGift, MetalSale } from "@/lib/finance/types"
import { DEFAULT_TAGS } from "@/lib/settings/settings-storage"

const TAG_RENT = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }
const TAG_SHOPPING = { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF" }

function expense(overrides: Partial<Expense>): Expense {
  return { id: 1, dayKey: "2026-09-01", amount: 100_000, tag: null, ...overrides }
}

function settlement(overrides: Partial<Settlement>): Settlement {
  return {
    id: 1,
    month: "2026-09",
    at: "2026-09-15T00:00:00.000Z",
    direction: "deposit",
    amount: 100_000,
    fundId: "legacy:Quỹ A",
    fundName: "Quỹ A",
    fundAmountBefore: 0,
    fundAmountAfter: 100_000,
    ...overrides,
  }
}

describe("totalExpensesForMonth", () => {
  it("sums amounts of expenses within the given month", () => {
    const expenses = [
      expense({ id: 1, dayKey: "2026-09-01", amount: 100_000 }),
      expense({ id: 2, dayKey: "2026-09-15", amount: 200_000 }),
    ]
    expect(totalExpensesForMonth(expenses, "2026-09")).toBe(300_000)
  })

  it("ignores expenses from a different month", () => {
    const expenses = [
      expense({ id: 1, dayKey: "2026-09-01", amount: 100_000 }),
      expense({ id: 2, dayKey: "2026-08-15", amount: 999_999 }),
    ]
    expect(totalExpensesForMonth(expenses, "2026-09")).toBe(100_000)
  })

  it("returns 0 for a month with no expenses", () => {
    expect(totalExpensesForMonth([], "2026-09")).toBe(0)
  })
})

describe("salaryForMonth", () => {
  it("returns the salary amount for the matching month", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 20_000_000 }]
    expect(salaryForMonth(salaries, "2026-09")).toBe(20_000_000)
  })

  it("returns 0 when no salary is set for that month", () => {
    expect(salaryForMonth([], "2026-09")).toBe(0)
  })
})

describe("signedSettledForMonth", () => {
  it("returns 0 with no settlements", () => {
    expect(signedSettledForMonth([], "2026-09")).toBe(0)
  })

  it("sums deposits as positive", () => {
    const settlements = [settlement({ direction: "deposit", amount: 100_000 })]
    expect(signedSettledForMonth(settlements, "2026-09")).toBe(100_000)
  })

  it("sums withdraws as negative", () => {
    const settlements = [settlement({ direction: "withdraw", amount: 40_000 })]
    expect(signedSettledForMonth(settlements, "2026-09")).toBe(-40_000)
  })

  it("nets mixed deposit and withdraw settlements", () => {
    const settlements = [
      settlement({ id: 1, direction: "deposit", amount: 100_000 }),
      settlement({ id: 2, direction: "withdraw", amount: 30_000 }),
    ]
    expect(signedSettledForMonth(settlements, "2026-09")).toBe(70_000)
  })

  it("ignores settlements from a different month", () => {
    const settlements = [settlement({ month: "2026-08", direction: "deposit", amount: 999_999 })]
    expect(signedSettledForMonth(settlements, "2026-09")).toBe(0)
  })
})

describe("remainingToSettle", () => {
  it("equals the full net (salary - expenses) with no prior settlements", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 1_000_000 }]
    const expenses = [expense({ dayKey: "2026-09-01", amount: 300_000 })]
    expect(remainingToSettle(salaries, expenses, [], [], "2026-09")).toBe(700_000)
  })

  it("hits exactly 0 after one settlement matching the full surplus", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 1_000_000 }]
    const settlements = [settlement({ direction: "deposit", amount: 1_000_000 })]
    expect(remainingToSettle(salaries, [], settlements, [], "2026-09")).toBe(0)
  })

  it("leaves a nonzero remainder after one partial deposit", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 1_000_000 }]
    const settlements = [settlement({ direction: "deposit", amount: 500_000 })]
    expect(remainingToSettle(salaries, [], settlements, [], "2026-09")).toBe(500_000)
  })

  it("goes negative when new expenses arrive after a partial deposit overshoots the true surplus", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 1_000_000 }]
    const settlements = [settlement({ direction: "deposit", amount: 500_000 })]
    const expenses = [expense({ dayKey: "2026-09-20", amount: 700_000 })]
    // net = 1,000,000 - 700,000 = 300,000 ; signedSettled = 500,000 ; remaining = 300,000 - 500,000 = -200,000
    expect(remainingToSettle(salaries, expenses, settlements, [], "2026-09")).toBe(-200_000)
  })

  it("leaves a nonzero-negative remainder after one partial withdraw", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 1_000_000 }]
    const expenses = [expense({ dayKey: "2026-09-01", amount: 1_500_000 })]
    const settlements = [settlement({ direction: "withdraw", amount: 300_000 })]
    // net = 1,000,000 - 1,500,000 = -500,000 ; signedSettled = -300,000 ; remaining = -500,000 - (-300,000) = -200,000
    expect(remainingToSettle(salaries, expenses, settlements, [], "2026-09")).toBe(-200_000)
  })

  it("reaches exactly 0 after multiple partial settlements summing to the full net", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 1_000_000 }]
    const settlements = [
      settlement({ id: 1, direction: "deposit", amount: 400_000 }),
      settlement({ id: 2, direction: "deposit", amount: 600_000 }),
    ]
    expect(remainingToSettle(salaries, [], settlements, [], "2026-09")).toBe(0)
  })

  it("is unaffected by the order expenses vs. settlements were logged in", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 1_000_000 }]
    const expenses = [expense({ dayKey: "2026-09-01", amount: 200_000 })]
    const settlements = [settlement({ direction: "deposit", amount: 300_000 })]
    const a = remainingToSettle(salaries, expenses, settlements, [], "2026-09")
    const b = remainingToSettle(salaries, [...expenses].reverse(), [...settlements].reverse(), [], "2026-09")
    expect(a).toBe(b)
    expect(a).toBe(500_000)
  })

  it("is fully isolated from other months' expenses/settlements", () => {
    const salaries: MonthlySalary[] = [
      { month: "2026-09", amount: 1_000_000 },
      { month: "2026-08", amount: 5_000_000 },
    ]
    const expenses = [
      expense({ id: 1, dayKey: "2026-09-01", amount: 200_000 }),
      expense({ id: 2, dayKey: "2026-08-01", amount: 4_999_999 }),
    ]
    const settlements = [settlement({ id: 1, month: "2026-08", direction: "deposit", amount: 1 })]
    expect(remainingToSettle(salaries, expenses, settlements, [], "2026-09")).toBe(800_000)
  })

  it("returns 0 for an untouched month with no salary, no expenses, and no settlements", () => {
    expect(remainingToSettle([], [], [], [], "2026-09")).toBe(0)
  })
})

describe("breakdownByTag", () => {
  it("groups expenses by the snapshotted tag label within the given month", () => {
    const expenses = [
      expense({ id: 1, dayKey: "2026-09-01", amount: 100_000, tag: TAG_RENT }),
      expense({ id: 2, dayKey: "2026-09-02", amount: 50_000, tag: TAG_RENT }),
      expense({ id: 3, dayKey: "2026-09-03", amount: 30_000, tag: TAG_SHOPPING }),
    ]
    const result = breakdownByTag(expenses, "2026-09")
    expect(result).toEqual(
      expect.arrayContaining([
        { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8", total: 150_000 },
        { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF", total: 30_000 },
      ])
    )
  })

  it("buckets untagged (null) expenses into a separate 'Không gắn thẻ' group instead of dropping them", () => {
    const expenses = [expense({ id: 1, dayKey: "2026-09-01", amount: 40_000, tag: null })]
    const result = breakdownByTag(expenses, "2026-09")
    expect(result).toEqual([{ label: "Không gắn thẻ", emoji: "🏷️", tint: "#F2E9DC", total: 40_000 }])
  })

  it("keeps a correct bucket for a tag whose label no longer exists in current Settings (still snapshotted)", () => {
    const goneTag = { label: "Tag đã xoá", emoji: "❓", tint: "#EEE" }
    const expenses = [expense({ id: 1, dayKey: "2026-09-01", amount: 10_000, tag: goneTag })]
    expect(breakdownByTag(expenses, "2026-09")).toEqual([
      { label: "Tag đã xoá", emoji: "❓", tint: "#EEE", total: 10_000 },
    ])
  })

  it("only sums expenses within the requested month", () => {
    const expenses = [
      expense({ id: 1, dayKey: "2026-09-01", amount: 10_000, tag: TAG_RENT }),
      expense({ id: 2, dayKey: "2026-08-01", amount: 999_999, tag: TAG_RENT }),
    ]
    expect(breakdownByTag(expenses, "2026-09")).toEqual([
      { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8", total: 10_000 },
    ])
  })
})

describe("groupExpensesByDay", () => {
  it("groups expenses that share the same dayKey and sums their total", () => {
    const expenses = [
      expense({ id: 1, dayKey: "2026-09-01", amount: 100_000 }),
      expense({ id: 2, dayKey: "2026-09-01", amount: 50_000 }),
      expense({ id: 3, dayKey: "2026-09-02", amount: 30_000 }),
    ]
    const result = groupExpensesByDay(expenses)
    expect(result).toEqual([
      { dayKey: "2026-09-02", expenses: [expenses[2]], total: 30_000 },
      { dayKey: "2026-09-01", expenses: [expenses[0], expenses[1]], total: 150_000 },
    ])
  })

  it("orders days most-recent-first", () => {
    const expenses = [
      expense({ id: 1, dayKey: "2026-09-05" }),
      expense({ id: 2, dayKey: "2026-09-20" }),
      expense({ id: 3, dayKey: "2026-09-12" }),
    ]
    expect(groupExpensesByDay(expenses).map((g) => g.dayKey)).toEqual(["2026-09-20", "2026-09-12", "2026-09-05"])
  })

  it("returns an empty array for no expenses", () => {
    expect(groupExpensesByDay([])).toEqual([])
  })
})

describe("monthlyExpenseTotals", () => {
  it("produces one data point per requested month, even for a month with zero expenses", () => {
    const expenses = [expense({ dayKey: "2026-10-01", amount: 200_000 })]
    const result = monthlyExpenseTotals(expenses, ["2026-10", "2026-11"])
    expect(result).toEqual([
      { month: "2026-10", total: 200_000 },
      { month: "2026-11", total: 0 },
    ])
  })

  it("sums every expense within each requested month via dayKey", () => {
    const expenses = [
      expense({ id: 1, dayKey: "2026-10-01", amount: 100_000 }),
      expense({ id: 2, dayKey: "2026-10-31", amount: 50_000 }),
    ]
    expect(monthlyExpenseTotals(expenses, ["2026-10"])).toEqual([{ month: "2026-10", total: 150_000 }])
  })

  it("excludes expenses outside the requested months", () => {
    const expenses = [expense({ dayKey: "2026-01-01", amount: 999_999 })]
    expect(monthlyExpenseTotals(expenses, ["2026-10"])).toEqual([{ month: "2026-10", total: 0 }])
  })
})

describe("monthlyTagBreakdown", () => {
  it("returns one series per distinct tag seen across the requested months, aligned to those months", () => {
    const expenses = [
      expense({ id: 1, dayKey: "2026-08-01", amount: 100_000, tag: TAG_RENT }),
      expense({ id: 2, dayKey: "2026-09-01", amount: 50_000, tag: TAG_RENT }),
      expense({ id: 3, dayKey: "2026-09-02", amount: 30_000, tag: TAG_SHOPPING }),
    ]

    const result = monthlyTagBreakdown(expenses, ["2026-08", "2026-09"])

    expect(result).toEqual(
      expect.arrayContaining([
        { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8", data: [100_000, 50_000] },
        { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF", data: [0, 30_000] },
      ])
    )
  })

  it("fills 0 for a month where a tag (seen in another requested month) has no expenses", () => {
    const expenses = [expense({ id: 1, dayKey: "2026-09-01", amount: 100_000, tag: TAG_RENT })]

    const result = monthlyTagBreakdown(expenses, ["2026-08", "2026-09", "2026-10"])

    expect(result).toEqual([{ label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8", data: [0, 100_000, 0] }])
  })

  it("buckets untagged expenses into 'Không gắn thẻ' just like breakdownByTag", () => {
    const expenses = [expense({ id: 1, dayKey: "2026-09-01", amount: 40_000, tag: null })]

    const result = monthlyTagBreakdown(expenses, ["2026-09"])

    expect(result).toEqual([{ label: "Không gắn thẻ", emoji: "🏷️", tint: "#F2E9DC", data: [40_000] }])
  })

  it("returns an empty array when no requested month has any expenses", () => {
    expect(monthlyTagBreakdown([], ["2026-09", "2026-10"])).toEqual([])
  })
})

describe("unsettledPastMonths", () => {
  it("lists every past month with a salary record that is still off, newest first, however far back", () => {
    const salaries: MonthlySalary[] = [
      { month: "2024-03", amount: 500_000 },
      { month: "2026-07", amount: 1_000_000 },
      { month: "2026-08", amount: 1_000_000 },
    ]
    const expenses = [expense({ dayKey: "2026-08-20", amount: 850_000 })]

    expect(unsettledPastMonths(salaries, expenses, [], [], "2026-09")).toEqual([
      { month: "2026-08", remaining: 150_000 },
      { month: "2026-07", remaining: 1_000_000 },
      { month: "2024-03", remaining: 500_000 },
    ])
  })

  it("never lists the current or a future month", () => {
    const salaries: MonthlySalary[] = [
      { month: "2026-08", amount: 1_000_000 },
      { month: "2026-09", amount: 1_000_000 },
      { month: "2026-11", amount: 1_000_000 },
    ]

    expect(unsettledPastMonths(salaries, [], [], [], "2026-09")).toEqual([{ month: "2026-08", remaining: 1_000_000 }])
  })

  it("leaves out a past month without a salary record, even with spending or a settlement", () => {
    const expenses = [expense({ dayKey: "2026-08-20", amount: 500_000 })]
    const settlements = [settlement({ month: "2026-08", direction: "withdraw", amount: 200_000 })]

    expect(unsettledPastMonths([], expenses, settlements, [], "2026-09")).toEqual([])
  })

  it("counts a salary record of 0 đ", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-08", amount: 0 }]

    expect(
      unsettledPastMonths(salaries, [expense({ dayKey: "2026-08-20", amount: 70_000 })], [], [], "2026-09")
    ).toEqual([{ month: "2026-08", remaining: -70_000 }])
    expect(unsettledPastMonths(salaries, [], [], [], "2026-09")).toEqual([])
  })

  it("leaves out a fully settled month but keeps what is left of a partly settled one", () => {
    const salaries: MonthlySalary[] = [
      { month: "2026-07", amount: 1_000_000 },
      { month: "2026-08", amount: 1_000_000 },
    ]
    const expenses = [expense({ dayKey: "2026-08-20", amount: 850_000 })]
    const settlements = [
      settlement({ id: 1, month: "2026-08", direction: "deposit", amount: 150_000 }),
      settlement({ id: 2, month: "2026-07", direction: "deposit", amount: 400_000 }),
    ]

    expect(unsettledPastMonths(salaries, expenses, settlements, [], "2026-09")).toEqual([
      { month: "2026-07", remaining: 600_000 },
    ])
  })

  it("lists a month only once when its salary was recorded twice", () => {
    const salaries: MonthlySalary[] = [
      { month: "2026-08", amount: 1_000_000 },
      { month: "2026-08", amount: 2_000_000 },
    ]

    expect(unsettledPastMonths(salaries, [], [], [], "2026-09")).toEqual([{ month: "2026-08", remaining: 1_000_000 }])
  })

  it("ignores salary records whose month is not a YYYY-MM key", () => {
    // Tháng hiện tại 2027-01 để "2026-9", "2026-13", "2026-00" đều nhỏ hơn nó khi so chuỗi:
    // chỉ phép kiểm định dạng mới loại được chúng.
    const salaries: MonthlySalary[] = [
      { month: "", amount: 1 },
      { month: "2026-9", amount: 1 },
      { month: "2026-13", amount: 1 },
      { month: "2026-00", amount: 1 },
    ]

    expect(unsettledPastMonths(salaries, [], [], [], "2027-01")).toEqual([])
  })

  it("orders months across the new year", () => {
    const salaries: MonthlySalary[] = [
      { month: "2025-11", amount: 1 },
      { month: "2026-01", amount: 1 },
      { month: "2025-12", amount: 1 },
    ]

    expect(unsettledPastMonths(salaries, [], [], [], "2026-02").map((m) => m.month)).toEqual([
      "2026-01",
      "2025-12",
      "2025-11",
    ])
  })
})

describe("hasSalaryRecord", () => {
  it("is true for a recorded salary, even 0 đ, and false when the month has none", () => {
    expect(hasSalaryRecord([{ month: "2026-09", amount: 0 }], "2026-09")).toBe(true)
    expect(hasSalaryRecord([{ month: "2026-08", amount: 1_000_000 }], "2026-09")).toBe(false)
  })
})

describe("tagChartColors", () => {
  const TAGS = [{ label: "Tiền trọ" }, { label: "Mua sắm" }, { label: "Ăn uống" }]

  it("colours each tag by its place in Settings, whatever order a chart lists it in", () => {
    const colors = tagChartColors(["Ăn uống", "Tiền trọ"], TAGS)

    expect(colors.get("Tiền trọ")).toBe(CHART_PALETTE[0])
    expect(colors.get("Ăn uống")).toBe(CHART_PALETTE[2])
    expect(tagChartColors(["Tiền trọ", "Ăn uống"], TAGS)).toEqual(colors)
  })

  it("always paints 'Không gắn thẻ' grey, a colour no tag gets", () => {
    const colors = tagChartColors(["Không gắn thẻ", "Tiền trọ"], TAGS)

    expect(colors.get("Không gắn thẻ")).toBe(UNTAGGED_CHART_COLOR)
    expect(CHART_PALETTE).not.toContain(UNTAGGED_CHART_COLOR)
  })

  it("gives tags no longer in Settings the colours right after the Settings tags", () => {
    const colors = tagChartColors(["Tag đã xoá", "Mua sắm"], TAGS)

    expect(colors.get("Tag đã xoá")).toBe(CHART_PALETTE[3])
    expect(colors.get("Mua sắm")).toBe(CHART_PALETTE[1])
  })

  it("never repeats a colour among the 12 default tags", () => {
    const colors = tagChartColors(
      DEFAULT_TAGS.map((t) => t.label),
      DEFAULT_TAGS
    )

    expect(new Set(colors.values()).size).toBe(DEFAULT_TAGS.length)
  })
})

describe("exceedsBudgetAmountLimit", () => {
  it("accepts amounts up to 999.999.999.999 đ, and an empty field", () => {
    expect(MAX_BUDGET_AMOUNT).toBe(999_999_999_999)
    expect(exceedsBudgetAmountLimit("")).toBe(false)
    expect(exceedsBudgetAmountLimit("999999999999")).toBe(false)
  })

  it("rejects anything larger, including a 17-digit typo that would vanish after a reload", () => {
    expect(exceedsBudgetAmountLimit("1000000000000")).toBe(true)
    expect(exceedsBudgetAmountLimit("12345678901234567")).toBe(true)
  })
})

describe("settlementsMadeInMonth", () => {
  const FUND_A = [{ id: "legacy:Quỹ A", name: "Quỹ A" }]

  it("keeps the settlements made in the month by local day, whatever month they settled", () => {
    const madeSep1 = settlement({ id: 1, month: "2026-08", at: new Date(2026, 8, 1, 0, 30).toISOString() })
    const madeAug31 = settlement({ id: 2, month: "2026-08", at: new Date(2026, 7, 31, 23, 30).toISOString() })
    const madeOct1 = settlement({ id: 3, month: "2026-09", at: new Date(2026, 9, 1, 0, 30).toISOString() })

    expect(settlementsMadeInMonth([madeSep1, madeAug31, madeOct1], "2026-09", FUND_A)).toEqual([
      { ...madeSep1, dayKey: "2026-09-01", fundDeleted: false },
    ])
  })

  it("leaves out a settlement whose time cannot be read", () => {
    expect(settlementsMadeInMonth([settlement({ at: "garbage" })], "2026-09", FUND_A)).toEqual([])
  })

  it("puts the newest first by real instant, then the higher id", () => {
    // Lần mới nhất mang id THẤP nhất: sắp chỉ theo id thì nó xuống cuối, nên test này bắt được.
    const sameInstantOffset = settlement({ id: 2, at: "2026-09-10T09:00:00+07:00" })
    const sameInstantUtc = settlement({ id: 3, at: "2026-09-10T02:00:00.000Z" })
    const later = settlement({ id: 1, at: new Date(2026, 8, 12, 8).toISOString() })

    const ids = settlementsMadeInMonth([sameInstantOffset, later, sameInstantUtc], "2026-09", FUND_A).map((s) => s.id)

    expect(ids).toEqual([1, 3, 2])
  })

  it("shows the fund's current name while it exists, and the name it had then once it is deleted", () => {
    const made = settlement({ fundId: "f1", fundName: "Quỹ cũ", at: new Date(2026, 8, 10, 9).toISOString() })

    expect(settlementsMadeInMonth([made], "2026-09", [{ id: "f1", name: "Quỹ mới" }])[0]).toMatchObject({
      fundName: "Quỹ mới",
      fundDeleted: false,
    })
    expect(settlementsMadeInMonth([made], "2026-09", [{ id: "f2", name: "Quỹ cũ" }])[0]).toMatchObject({
      fundName: "Quỹ cũ",
      fundDeleted: true,
    })
  })

  it("marks a settlement of a deleted fund (no fund id) as deleted, even when a fund with its name exists again", () => {
    const made = settlement({ fundId: null, fundName: "Quỹ A", at: new Date(2026, 8, 10, 9).toISOString() })

    expect(settlementsMadeInMonth([made], "2026-09", FUND_A)[0]).toMatchObject({ fundName: "Quỹ A", fundDeleted: true })
  })
})

describe("card swipes", () => {
  const SWIPE = { kind: "swipe", cardId: "legacy:Visa" } as const
  const PAY = { kind: "payment", cardId: "legacy:Visa" } as const
  const TAG_SWIPE = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }
  const TAG_PAY = { label: "Trả nợ thẻ", emoji: "🏦", tint: "#FFE0C7" }
  const mixed = [expense({ amount: 100_000 }), expense({ id: 2, amount: 500_000, tag: TAG_SWIPE, card: SWIPE })]

  it("leaves a swipe out of the month total", () => {
    expect(totalExpensesForMonth(mixed, "2026-09")).toBe(100_000)
  })

  it("leaves a swipe out of what remains to settle", () => {
    expect(remainingToSettle([{ month: "2026-09", amount: 1_000_000 }], mixed, [], [], "2026-09")).toBe(900_000)
  })

  it("lists a swipe in its day but does not add it to the day total", () => {
    const group = groupExpensesByDay(mixed)[0]
    expect(group.total).toBe(100_000)
    expect(group.expenses).toHaveLength(2)
  })

  it("drops swipes from the tag breakdown", () => {
    expect(breakdownByTag(mixed, "2026-09")).toEqual([
      { label: "Không gắn thẻ", emoji: "🏷️", tint: "#F2E9DC", total: 100_000 },
    ])
  })

  it("drops swipes from the monthly tag series", () => {
    expect(monthlyTagBreakdown(mixed, ["2026-09"])).toEqual([
      { label: "Không gắn thẻ", emoji: "🏷️", tint: "#F2E9DC", data: [100_000] },
    ])
  })

  it("leaves a swipe out of an older month's amount to settle", () => {
    const salaries: MonthlySalary[] = [
      { month: "2026-07", amount: 1_000_000 },
      { month: "2026-08", amount: 1_000_000 },
    ]
    const list = [
      // Tháng 8: còn 900.000 phải tất toán — khoản quẹt 500.000 không làm số này nhỏ đi.
      expense({ id: 1, dayKey: "2026-08-10", amount: 100_000 }),
      expense({ id: 2, dayKey: "2026-08-11", amount: 500_000, tag: TAG_SWIPE, card: SWIPE }),
      // Tháng 7: chi đúng bằng lương nên đã khớp; khoản quẹt không được làm nó hiện ra là còn lệch.
      expense({ id: 3, dayKey: "2026-07-10", amount: 1_000_000 }),
      expense({ id: 4, dayKey: "2026-07-11", amount: 700_000, tag: TAG_SWIPE, card: SWIPE }),
    ]

    expect(unsettledPastMonths(salaries, list, [], [], "2026-09")).toEqual([{ month: "2026-08", remaining: 900_000 }])
  })

  it("leaves a swipe out of the monthly spending chart", () => {
    const list = [...mixed, expense({ id: 3, dayKey: "2026-08-15", amount: 2_000_000, tag: TAG_SWIPE, card: SWIPE })]

    expect(monthlyExpenseTotals(list, ["2026-08", "2026-09"])).toEqual([
      { month: "2026-08", total: 0 },
      { month: "2026-09", total: 100_000 },
    ])
  })

  it("totals swipes separately per month", () => {
    expect(swipedTotal(mixed, ["2026-09"])).toBe(500_000)
    expect(swipedTotal(mixed, ["2026-08"])).toBe(0)
  })

  it("still counts a card payment and an old Trả nợ thẻ expense without a card link", () => {
    const list = [
      expense({ amount: 300_000, tag: TAG_PAY, card: PAY }),
      expense({ id: 2, amount: 5_317_725, tag: TAG_PAY }),
    ]
    expect(totalExpensesForMonth(list, "2026-09")).toBe(5_617_725)
  })

  it("counts a swipe whose card was deleted as 0 too", () => {
    const e = expense({ amount: 250_000, card: { kind: "swipe", cardId: null } })
    expect(countedAmount(e)).toBe(0)
    expect(swipedAmount(e)).toBe(250_000)
  })
})

describe("metalMovesMadeInMonth", () => {
  const gift = (id: number, date: string, store = "SJC"): MetalGift => ({
    id,
    purchaseId: 1,
    date,
    qty: 1,
    store,
    buy: 900_000,
  })
  const sale = (id: number, date: string, store = "SJC"): MetalSale => ({
    id,
    purchaseId: 1,
    date,
    qty: 2,
    store,
    buy: 900_000,
    received: 1_900_000,
    fundId: "legacy:Quỹ A",
    fundName: "Quỹ A",
  })
  const NONE = { goldGifts: [], silverGifts: [], goldSales: [], silverSales: [] }
  const FUNDS = [{ id: "legacy:Quỹ A", name: "Quỹ A" }]

  it("merges this month's gold and silver gifts and sales, newest first, each with its kind and naming", () => {
    const items = metalMovesMadeInMonth(
      {
        goldGifts: [gift(1, "02/09/2026"), gift(2, "20/08/2026")],
        silverGifts: [gift(1, "15/09/2026", "Phú Quý")],
        goldSales: [sale(1, "10/09/2026"), sale(2, "31/08/2026")],
        silverSales: [sale(1, "02/09/2026", "Phú Quý")],
      },
      "2026-09",
      FUNDS
    )

    // Cùng ngày 02/09: lần tặng vàng trước lần bán bạc.
    expect(items.map((item) => [item.kind, item.naming, item.dayKey])).toEqual([
      ["gift", SILVER_NAMING, "2026-09-15"],
      ["sale", GOLD_NAMING, "2026-09-10"],
      ["gift", GOLD_NAMING, "2026-09-02"],
      ["sale", SILVER_NAMING, "2026-09-02"],
    ])
    expect(items[1]).toMatchObject({ received: 1_900_000, fundName: "Quỹ A", fundDeleted: false })
  })

  it("names a sale's fund as it is called now, or as it was called when sold once the fund is deleted", () => {
    const moves = { ...NONE, goldSales: [sale(1, "10/09/2026")] }

    expect(metalMovesMadeInMonth(moves, "2026-09", [{ id: "legacy:Quỹ A", name: "Quỹ mới" }])[0]).toMatchObject({
      fundName: "Quỹ mới",
      fundDeleted: false,
    })
    expect(metalMovesMadeInMonth(moves, "2026-09", [])[0]).toMatchObject({ fundName: "Quỹ A", fundDeleted: true })
  })

  it("returns nothing when nothing falls in the month", () => {
    expect(
      metalMovesMadeInMonth(
        { ...NONE, goldGifts: [gift(1, "20/08/2026")], goldSales: [sale(1, "31/08/2026")] },
        "2026-09",
        FUNDS
      )
    ).toEqual([])
  })
})

describe("sameExpense", () => {
  const opened = expense({
    id: 2,
    dayKey: "2026-09-10",
    amount: 50_000,
    note: "Ăn trưa",
    tag: TAG_SHOPPING,
    card: { kind: "swipe", cardId: "legacy:Visa" },
  })

  it("matches a copy of the same expense", () => {
    const copy: Expense = { ...opened, tag: { ...TAG_SHOPPING }, card: { kind: "swipe", cardId: "legacy:Visa" } }

    expect(sameExpense(opened, copy)).toBe(true)
  })

  it("tells apart an expense that reused the id or was edited elsewhere", () => {
    expect(sameExpense(opened, { ...opened, id: 3 })).toBe(false)
    expect(sameExpense(opened, { ...opened, dayKey: "2026-09-11" })).toBe(false)
    expect(sameExpense(opened, { ...opened, amount: 55_000 })).toBe(false)
    expect(sameExpense(opened, { ...opened, note: undefined })).toBe(false)
    expect(sameExpense(opened, { ...opened, tag: TAG_RENT })).toBe(false)
    expect(sameExpense(opened, { ...opened, tag: null })).toBe(false)
    expect(sameExpense(opened, { ...opened, card: undefined })).toBe(false)
    expect(sameExpense(opened, { ...opened, card: { kind: "payment", cardId: "legacy:Visa" } })).toBe(false)
    expect(sameExpense(opened, { ...opened, card: { kind: "swipe", cardId: "legacy:Master" } })).toBe(false)
    expect(sameExpense(opened, { ...opened, recurringId: 1 })).toBe(false)
  })
})

describe("thu nhập ngoài lương", () => {
  function income(overrides: Partial<Income>): Income {
    return { id: 1, dayKey: "2026-09-05", amount: 500_000, source: "bonus", ...overrides }
  }

  it("names and badges every source", () => {
    expect(INCOME_SOURCES).toEqual({
      bonus: { label: "Thưởng", emoji: "🎉" },
      "side-job": { label: "Làm thêm", emoji: "💼" },
      gift: { label: "Được cho", emoji: "🧧" },
      other: { label: "Khác", emoji: "💰" },
    })
  })

  it("sums only the other income received in the month", () => {
    const incomes = [
      income({ id: 1, dayKey: "2026-09-01", amount: 500_000 }),
      income({ id: 2, dayKey: "2026-09-30", amount: 300_000, source: "gift" }),
      income({ id: 3, dayKey: "2026-08-31", amount: 9_000_000 }),
    ]

    expect(otherIncomeForMonth(incomes, "2026-09")).toBe(800_000)
    expect(otherIncomeForMonth([], "2026-09")).toBe(0)
  })

  it("adds the month's other income to its salary", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 20_000_000 }]
    const incomes = [income({ amount: 2_000_000 }), income({ id: 2, dayKey: "2026-10-01", amount: 7_000_000 })]

    expect(incomeForMonth(salaries, incomes, "2026-09")).toBe(22_000_000)
    expect(incomeForMonth([], incomes, "2026-09")).toBe(2_000_000)
    expect(incomeForMonth(salaries, [], "2026-09")).toBe(20_000_000)
  })

  it("counts the month's other income in what remains to settle, net of what was already settled", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 1_000_000 }]
    const expenses = [expense({ dayKey: "2026-09-02", amount: 1_200_000 })]
    const settlements = [settlement({ direction: "deposit", amount: 100_000 })]
    const incomes = [income({ amount: 500_000 }), income({ id: 2, dayKey: "2026-08-20", amount: 4_000_000 })]

    // 1.000.000 lương + 500.000 thưởng − 1.200.000 đã chi − 100.000 đã nạp; khoản thu tháng 8 không tính.
    expect(remainingToSettle(salaries, expenses, settlements, incomes, "2026-09")).toBe(200_000)
  })

  it("counts other income in an older month's leftover, but never lists a month without a salary record", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-08", amount: 1_000_000 }]
    const expenses = [expense({ dayKey: "2026-08-10", amount: 1_500_000 })]
    const incomes = [
      // Tháng 8 chi vượt lương 500.000, khoản thưởng 500.000 bù đủ — không còn gì để tất toán.
      income({ dayKey: "2026-08-15", amount: 500_000 }),
      // Tháng 7 chỉ có khoản thu khác, chưa nhập lương — không tự vào danh sách.
      income({ id: 2, dayKey: "2026-07-15", amount: 3_000_000, source: "side-job" }),
    ]

    expect(unsettledPastMonths(salaries, expenses, [], incomes, "2026-09")).toEqual([])
    expect(unsettledPastMonths(salaries, expenses, [], [], "2026-09")).toEqual([
      { month: "2026-08", remaining: -500_000 },
    ])
  })

  it("tells apart an income that reused the id or changed elsewhere", () => {
    const opened = income({ id: 2, note: "Thưởng quý" })

    expect(sameIncome(opened, { ...opened })).toBe(true)
    expect(sameIncome(opened, { ...opened, id: 3 })).toBe(false)
    expect(sameIncome(opened, { ...opened, dayKey: "2026-09-06" })).toBe(false)
    expect(sameIncome(opened, { ...opened, amount: 600_000 })).toBe(false)
    expect(sameIncome(opened, { ...opened, source: "gift" })).toBe(false)
    expect(sameIncome(opened, { ...opened, note: undefined })).toBe(false)
  })
})

describe("sameRecurring", () => {
  const rent = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: TAG_RENT, dueDay: 5 }

  it("matches a copy of the same template", () => {
    expect(sameRecurring(rent, { ...rent, tag: { ...TAG_RENT } })).toBe(true)
  })

  it("tells apart a template edited elsewhere or a new one that reused the id", () => {
    expect(sameRecurring(rent, { ...rent, id: 2 })).toBe(false)
    expect(sameRecurring(rent, { ...rent, name: "Tiền phòng" })).toBe(false)
    expect(sameRecurring(rent, { ...rent, amount: 3_200_000 })).toBe(false)
    expect(sameRecurring(rent, { ...rent, dueDay: undefined })).toBe(false)
    expect(sameRecurring(rent, { ...rent, tag: null })).toBe(false)
    expect(sameRecurring(rent, { ...rent, tag: TAG_SHOPPING })).toBe(false)
  })
})

describe("recordedFromRecurring", () => {
  it("finds the earliest expense recorded from the template in the month", () => {
    const expenses = [
      expense({ id: 5, dayKey: "2026-09-20", recurringId: 1 }),
      expense({ id: 4, dayKey: "2026-09-03", recurringId: 1 }),
      expense({ id: 3, dayKey: "2026-09-03", recurringId: 1 }),
      expense({ id: 2, dayKey: "2026-08-02", recurringId: 1 }),
      expense({ id: 1, dayKey: "2026-09-01", recurringId: 2 }),
    ]

    expect(recordedFromRecurring(expenses, 1, "2026-09")).toBe(expenses[2])
    expect(recordedFromRecurring(expenses, 1, "2026-08")).toBe(expenses[3])
    expect(recordedFromRecurring(expenses, 1, "2026-10")).toBeNull()
    expect(recordedFromRecurring(expenses, 3, "2026-09")).toBeNull()
  })
})

describe("recurringStatusForMonth", () => {
  const RENT = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: TAG_RENT, dueDay: 5 }
  const NETFLIX = { id: 2, name: "Netflix", amount: 260_000, tag: null, dueDay: 15 }
  const INTERNET = { id: 3, name: "Internet", amount: 250_000, tag: null, dueDay: 15 }
  const GYM = { id: 4, name: "Gym", amount: 500_000, tag: null }
  const POWER = { id: 5, name: "Điện nước", amount: 400_000, tag: null, dueDay: 31 }
  const TEMPLATES = [GYM, POWER, NETFLIX, RENT, INTERNET]

  function dueNames(month: string, today: string, expenses: Expense[] = []): string[] {
    return recurringStatusForMonth(TEMPLATES, expenses, month, today)
      .filter((s) => s.due)
      .map((s) => s.template.name)
  }

  it("lists templates by due day, those without one last, and by name within the same day", () => {
    const statuses = recurringStatusForMonth(TEMPLATES, [], "2026-09", "2026-09-01")

    expect(statuses.map((s) => s.template.name)).toEqual(["Tiền nhà", "Internet", "Netflix", "Điện nước", "Gym"])
  })

  it("marks a template recorded by the earliest expense carrying its id this month, never due", () => {
    const expenses = [
      expense({ id: 9, dayKey: "2026-09-12", recurringId: 1 }),
      expense({ id: 8, dayKey: "2026-09-04", recurringId: 1 }),
      // Ghi tháng 8 — không làm Netflix "đã ghi" tháng 9.
      expense({ id: 7, dayKey: "2026-08-04", recurringId: 2 }),
    ]
    const statuses = recurringStatusForMonth(TEMPLATES, expenses, "2026-09", "2026-09-20")

    expect(statuses.find((s) => s.template.id === 1)).toEqual({ template: RENT, recorded: expenses[1], due: false })
    expect(statuses.find((s) => s.template.id === 2)).toEqual({ template: NETFLIX, recorded: null, due: true })
  })

  it("is due from the due day on while not recorded, and never without a due day", () => {
    expect(dueNames("2026-09", "2026-09-04")).toEqual([])
    expect(dueNames("2026-09", "2026-09-05")).toEqual(["Tiền nhà"])
    expect(dueNames("2026-09", "2026-09-15")).toEqual(["Tiền nhà", "Internet", "Netflix"])
    expect(dueNames("2026-09", "2026-09-15", [expense({ id: 1, dayKey: "2026-09-02", recurringId: 1 })])).toEqual([
      "Internet",
      "Netflix",
    ])
  })

  it("treats a due day past the end of the month as the last day of that month", () => {
    expect(dueNames("2026-09", "2026-09-29")).not.toContain("Điện nước")
    expect(dueNames("2026-09", "2026-09-30")).toContain("Điện nước")
    expect(dueNames("2027-02", "2027-02-28")).toContain("Điện nước")
  })

  it("marks nothing due when today is not in the month", () => {
    expect(dueNames("2026-08", "2026-09-20")).toEqual([])
  })
})
