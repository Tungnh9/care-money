import { describe, it, expect, beforeEach, vi } from "vitest"

import {
  BUDGET_STORAGE_KEY,
  DEFAULT_BUDGET_STATE,
  getStoredBudget,
  setStoredBudget,
  renameFundInSettlements,
  renameCardInExpenses,
  detachCardFromExpenses,
  markFundRemovedInSettlements,
} from "@/lib/budget/budget-storage"
import type { Expense, Income, Settlement } from "@/lib/budget/types"

describe("getStoredBudget", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("falls back to defaults when localStorage is empty", () => {
    expect(getStoredBudget()).toEqual(DEFAULT_BUDGET_STATE)
  })

  it("falls back to defaults when localStorage has corrupted JSON", () => {
    window.localStorage.setItem(BUDGET_STORAGE_KEY, "{not valid json")

    expect(getStoredBudget()).toEqual(DEFAULT_BUDGET_STATE)
  })

  it("falls back to an empty array when a field holding a list is not an array at all", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, expenses: "not an array" })
    )

    expect(getStoredBudget().expenses).toEqual([])
  })

  it("drops only the single malformed expense, keeping valid siblings (per-element filter)", () => {
    const valid = { id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, expenses: [valid, { id: 2, dayKey: "2026-09-02" }] })
    )

    expect(getStoredBudget().expenses).toEqual([valid])
  })

  it("drops only the single malformed settlement, keeping valid siblings", () => {
    const valid = {
      id: 1,
      month: "2026-09",
      at: "2026-09-30T00:00:00.000Z",
      direction: "deposit",
      amount: 100_000,
      fundName: "Quỹ A",
      fundAmountBefore: 0,
      fundAmountAfter: 100_000,
    }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, settlements: [valid, { id: 2, month: "2026-09" }] })
    )

    expect(getStoredBudget().settlements).toEqual([valid])
  })

  it("keeps a valid field untouched even when a sibling field is malformed", () => {
    const salary = { month: "2026-09", amount: 20_000_000 }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, salaries: [salary], expenses: "corrupted" })
    )

    const state = getStoredBudget()
    expect(state.salaries).toEqual([salary])
    expect(state.expenses).toEqual([])
  })

  it("drops an expense with a negative amount", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, expenses: [{ id: 1, dayKey: "2026-09-01", amount: -5, tag: null }] })
    )

    expect(getStoredBudget().expenses).toEqual([])
  })

  it("drops an expense with a non-integer amount", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, expenses: [{ id: 1, dayKey: "2026-09-01", amount: 1.5, tag: null }] })
    )

    expect(getStoredBudget().expenses).toEqual([])
  })

  it("accepts an expense with tag: null (explicit untagged state, not corruption)", () => {
    const expense = { id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify({ ...DEFAULT_BUDGET_STATE, expenses: [expense] }))

    expect(getStoredBudget().expenses).toEqual([expense])
  })

  it("keeps every field of an expense, including the note and tag, through a stored round trip", () => {
    // Đọc trả về bản đã qua schema (field lạ bị bỏ) — field nào thiếu khỏi schema sẽ âm thầm rụng ở lần
    // ghi kế tiếp. Required<Expense>: thêm 1 field vào Expense thì fixture này buộc phải đổi theo.
    const expense: Required<Expense> = {
      id: 1,
      dayKey: "2026-09-01",
      amount: 85_000,
      note: "Ăn trưa với đồng nghiệp",
      tag: { label: "Ăn uống", emoji: "🍜", tint: "#FFE0C7" },
      card: { kind: "swipe", cardName: "Visa" },
      recurringId: 3,
    }
    const state = { ...DEFAULT_BUDGET_STATE, expenses: [expense] }

    setStoredBudget(state)

    expect(getStoredBudget()).toEqual(state)
  })

  it("drops an expense whose tag snapshot is missing a required field", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        expenses: [{ id: 1, dayKey: "2026-09-01", amount: 50_000, tag: { label: "Mua sắm" } }],
      })
    )

    expect(getStoredBudget().expenses).toEqual([])
  })

  it("accepts a settlement whose fundName matches no current savings fund (orphan tolerance)", () => {
    const settlement = {
      id: 1,
      month: "2026-09",
      at: "2026-09-30T00:00:00.000Z",
      direction: "withdraw",
      amount: 50_000,
      fundName: "Quỹ đã xoá",
      fundAmountBefore: 100_000,
      fundAmountAfter: 50_000,
    }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, settlements: [settlement] })
    )

    expect(getStoredBudget().settlements).toEqual([settlement])
  })

  it("keeps a settlement whose fund balances are fractional, as a fund read from an imported file can be", () => {
    const settlement = {
      id: 1,
      month: "2026-09",
      at: "2026-09-30T00:00:00.000Z",
      direction: "deposit",
      amount: 300_000,
      fundName: "Quỹ A",
      fundAmountBefore: 150_000.5,
      fundAmountAfter: 450_000.5,
    }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, settlements: [settlement] })
    )

    expect(getStoredBudget().settlements).toEqual([settlement])
  })

  it("still drops a settlement whose fund balance is not a number", () => {
    const settlement = {
      id: 1,
      month: "2026-09",
      at: "2026-09-30T00:00:00.000Z",
      direction: "deposit",
      amount: 300_000,
      fundName: "Quỹ A",
      fundAmountBefore: "150000",
      fundAmountAfter: 450_000,
    }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, settlements: [settlement] })
    )

    expect(getStoredBudget().settlements).toEqual([])
  })
})

describe("renameFundInSettlements", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("rewrites fundName on every settlement across every month that referenced the old name", () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      settlements: [
        {
          id: 1,
          month: "2026-08",
          at: "2026-08-31T00:00:00.000Z",
          direction: "deposit",
          amount: 100_000,
          fundName: "Quỹ A",
          fundAmountBefore: 0,
          fundAmountAfter: 100_000,
        },
        {
          id: 2,
          month: "2026-09",
          at: "2026-09-30T00:00:00.000Z",
          direction: "withdraw",
          amount: 20_000,
          fundName: "Quỹ A",
          fundAmountBefore: 100_000,
          fundAmountAfter: 80_000,
        },
      ],
    })

    renameFundInSettlements("Quỹ A", "Quỹ B")

    const state = getStoredBudget()
    expect(state.settlements[0].fundName).toBe("Quỹ B")
    expect(state.settlements[1].fundName).toBe("Quỹ B")
  })

  it("leaves settlements referencing a different fund untouched", () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      settlements: [
        {
          id: 1,
          month: "2026-09",
          at: "2026-09-30T00:00:00.000Z",
          direction: "deposit",
          amount: 100_000,
          fundName: "Quỹ khác",
          fundAmountBefore: 0,
          fundAmountAfter: 100_000,
        },
      ],
    })

    renameFundInSettlements("Quỹ A", "Quỹ B")

    expect(getStoredBudget().settlements[0].fundName).toBe("Quỹ khác")
  })
})

describe("expense card link", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  const base: Expense = { id: 1, dayKey: "2026-09-01", amount: 500_000, tag: null }

  it("keeps an expense's card link through a stored round trip", () => {
    for (const cardName of ["Visa", null]) {
      const expenses: Expense[] = [{ ...base, card: { kind: "swipe", cardName } }]
      setStoredBudget({ ...DEFAULT_BUDGET_STATE, expenses })
      expect(getStoredBudget().expenses).toEqual(expenses)
    }
  })

  it("keeps an expense whose card link is malformed, dropping only the link", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, expenses: [{ ...base, card: { kind: "nope" } }] })
    )
    const { expenses } = getStoredBudget()
    expect(expenses).toHaveLength(1)
    expect(expenses[0].card).toBeUndefined()
    expect(expenses[0]).toMatchObject(base)
  })

  it("reads old expenses without a card link unchanged", () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, expenses: [base] })
    const [read] = getStoredBudget().expenses
    expect(read).toEqual(base)
    expect(read).not.toHaveProperty("card")
  })
})

describe("renameCardInExpenses / detachCardFromExpenses", () => {
  const visaSwipe: Expense = {
    id: 1,
    dayKey: "2026-09-01",
    amount: 100_000,
    tag: null,
    card: { kind: "swipe", cardName: "Visa" },
  }
  const visaPayment: Expense = {
    id: 2,
    dayKey: "2026-10-05",
    amount: 200_000,
    tag: null,
    card: { kind: "payment", cardName: "Visa" },
  }
  const masterSwipe: Expense = {
    id: 3,
    dayKey: "2026-10-06",
    amount: 300_000,
    tag: null,
    card: { kind: "swipe", cardName: "Master" },
  }
  const plain: Expense = { id: 4, dayKey: "2026-10-07", amount: 400_000, tag: null }

  beforeEach(() => {
    window.localStorage.clear()
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, expenses: [visaSwipe, visaPayment, masterSwipe, plain] })
  })

  it("renames the card on every matching expense across months, leaving others identical", () => {
    renameCardInExpenses("Visa", "Visa Pro")

    expect(getStoredBudget().expenses).toEqual([
      { ...visaSwipe, card: { kind: "swipe", cardName: "Visa Pro" } },
      { ...visaPayment, card: { kind: "payment", cardName: "Visa Pro" } },
      masterSwipe,
      plain,
    ])
  })

  it("detaches the card (cardName null) but keeps the kind, leaving others identical", () => {
    detachCardFromExpenses("Visa")

    expect(getStoredBudget().expenses).toEqual([
      { ...visaSwipe, card: { kind: "swipe", cardName: null } },
      { ...visaPayment, card: { kind: "payment", cardName: null } },
      masterSwipe,
      plain,
    ])
  })
})

describe("settlements of a fund whose name comes back", () => {
  const settled = (overrides: Partial<Settlement>): Settlement => ({
    id: 1,
    month: "2026-09",
    at: "2026-09-30T00:00:00.000Z",
    direction: "deposit",
    amount: 100_000,
    fundName: "Quỹ A",
    fundAmountBefore: 0,
    fundAmountAfter: 100_000,
    ...overrides,
  })

  beforeEach(() => {
    window.localStorage.clear()
  })

  it("markFundRemovedInSettlements flags only the settlements carrying that name", () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      settlements: [settled({ id: 1 }), settled({ id: 2, fundName: "Quỹ B" })],
    })

    markFundRemovedInSettlements("Quỹ A")

    expect(getStoredBudget().settlements).toEqual([
      settled({ id: 1, fundRemoved: true }),
      settled({ id: 2, fundName: "Quỹ B" }),
    ])
  })

  it("markFundRemovedInSettlements writes nothing when no settlement needs the flag", () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, settlements: [settled({ fundName: "Quỹ B" })] })
    const spy = vi.spyOn(Storage.prototype, "setItem")

    markFundRemovedInSettlements("Quỹ A")

    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it("renameFundInSettlements flags the settlements of a deleted fund that had the new name", () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      settlements: [settled({ id: 1, fundName: "Quỹ B" }), settled({ id: 2, fundName: "Quỹ A" })],
    })

    renameFundInSettlements("Quỹ A", "Quỹ B")

    expect(getStoredBudget().settlements).toEqual([
      settled({ id: 1, fundName: "Quỹ B", fundRemoved: true }),
      settled({ id: 2, fundName: "Quỹ B" }),
    ])
  })

  it("renameFundInSettlements leaves flagged settlements on their old name", () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, settlements: [settled({ fundRemoved: true })] })

    renameFundInSettlements("Quỹ A", "Quỹ C")

    expect(getStoredBudget().settlements).toEqual([settled({ fundRemoved: true })])
  })

  it("keeps the flag through a reload and ignores a flag that is not a boolean", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        settlements: [settled({ id: 1, fundRemoved: true }), { ...settled({ id: 2 }), fundRemoved: "yes" }],
      })
    )

    expect(getStoredBudget().settlements).toEqual([settled({ id: 1, fundRemoved: true }), settled({ id: 2 })])
  })
})

describe("incomes", () => {
  const BONUS: Income = { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus", note: "Thưởng quý" }

  beforeEach(() => {
    window.localStorage.clear()
  })

  it("reads data saved before other income existed as having none", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ salaries: [{ month: "2026-09", amount: 20_000_000 }], expenses: [], settlements: [] })
    )

    expect(DEFAULT_BUDGET_STATE.incomes).toEqual([])
    expect(getStoredBudget().incomes).toEqual([])
    expect(getStoredBudget().salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
  })

  it("keeps every field of an income through a stored round trip", () => {
    const sideJob: Income = { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" }
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [sideJob, BONUS] })

    expect(getStoredBudget().incomes).toEqual([sideJob, BONUS])
  })

  it("drops only the malformed income, keeping valid siblings", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        incomes: [
          BONUS,
          { id: 2, dayKey: "2026-09-06" },
          { ...BONUS, id: 3, amount: -1 },
          { ...BONUS, id: 4, amount: 1.5 },
        ],
      })
    )

    expect(getStoredBudget().incomes).toEqual([BONUS])
  })

  it("reads an unknown source as Khác and drops only a broken note, keeping the money", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        incomes: [
          { id: 1, dayKey: "2026-09-05", amount: 300_000, source: "lottery" },
          { id: 2, dayKey: "2026-09-06", amount: 400_000, source: "gift", note: 42 },
        ],
      })
    )

    expect(getStoredBudget().incomes).toEqual([
      { id: 1, dayKey: "2026-09-05", amount: 300_000, source: "other" },
      { id: 2, dayKey: "2026-09-06", amount: 400_000, source: "gift" },
    ])
  })

  it("reads an income saved under the dropped Lãi/cổ tức source as Khác, keeping its amount and note", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        incomes: [{ id: 1, dayKey: "2026-12-01", amount: 320_000, source: "interest", note: "Lãi tiết kiệm" }],
      })
    )

    expect(getStoredBudget().incomes).toEqual([
      { id: 1, dayKey: "2026-12-01", amount: 320_000, source: "other", note: "Lãi tiết kiệm" },
    ])
  })
})

describe("recurring expenses", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  const rentTag = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }
  const rent = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: rentTag, dueDay: 5 }
  const internet = { id: 2, name: "Internet", amount: 250_000, tag: null }

  it("keeps recurring expenses and the recurringId of an expense through a stored round trip", () => {
    const expenses: Expense[] = [
      { id: 1, dayKey: "2026-09-05", amount: 3_000_000, note: "Tiền nhà", tag: rentTag, recurringId: 1 },
    ]
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, recurring: [rent, internet], expenses })

    expect(getStoredBudget().recurring).toEqual([rent, internet])
    expect(getStoredBudget().expenses).toEqual(expenses)
  })

  it("reads budget data saved before recurring expenses existed", () => {
    const old = { id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify({ salaries: [], expenses: [old], settlements: [] }))

    const read = getStoredBudget()
    expect(read.recurring).toEqual([])
    expect(read.expenses).toEqual([old])
    expect(read.expenses[0]).not.toHaveProperty("recurringId")
  })

  it("drops only a malformed template, and only a bad due day or recurringId rather than the whole record", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        recurring: [
          rent,
          { id: 2, name: "   ", amount: 100_000, tag: null },
          { id: 3, name: "Điện", amount: 0, tag: null },
          { id: 4, name: "Nước", amount: 1.5, tag: null },
          { id: 5, name: "Internet", amount: 250_000, tag: null, dueDay: 32 },
          { id: 6, name: "Gym", amount: 500_000, tag: null, dueDay: 0 },
        ],
        expenses: [{ id: 1, dayKey: "2026-09-05", amount: 3_000_000, tag: null, recurringId: "1" }],
      })
    )

    const read = getStoredBudget()
    expect(read.recurring).toEqual([
      rent,
      { id: 5, name: "Internet", amount: 250_000, tag: null },
      { id: 6, name: "Gym", amount: 500_000, tag: null },
    ])
    expect(read.recurring[1].dueDay).toBeUndefined()
    expect(read.expenses).toEqual([{ id: 1, dayKey: "2026-09-05", amount: 3_000_000, tag: null }])
  })
})
