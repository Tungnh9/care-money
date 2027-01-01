import { describe, it, expect } from "vitest"

import { UNTAGGED_EMOJI, UNTAGGED_LABEL } from "@/lib/budget/budget-calculations"
import type { Expense } from "@/lib/budget/types"
import {
  DEFAULT_EXPENSE_FILTER,
  EXPENSE_RANGES,
  filterExpenses,
  filtersByContent,
  inRange,
  isDefaultFilter,
  normalizeSearch,
  rangeLabel,
  rangeTitle,
  tagOptions,
  type ExpenseFilter,
} from "../expense-filter"

// Tháng đang chạy của mọi test (trừ khi ghi khác).
const CURRENT = "2026-12"
const FOOD = { label: "Ăn uống", emoji: "🍔", tint: "#F0ECFE" }
const SHOPPING = { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF" }
const SWIPE_TAG = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }

function filter(overrides: Partial<ExpenseFilter> = {}): ExpenseFilter {
  return { ...DEFAULT_EXPENSE_FILTER, ...overrides }
}

describe("inRange", () => {
  it("keeps only the running month for Tháng này", () => {
    expect(inRange("2026-12-01", "this-month", CURRENT)).toBe(true)
    expect(inRange("2026-12-31", "this-month", CURRENT)).toBe(true)
    expect(inRange("2026-11-30", "this-month", CURRENT)).toBe(false)
    expect(inRange("2025-12-15", "this-month", CURRENT)).toBe(false)
  })

  it("keeps only the month before for Tháng trước, across a new year too", () => {
    expect(inRange("2026-11-30", "last-month", CURRENT)).toBe(true)
    expect(inRange("2026-12-01", "last-month", CURRENT)).toBe(false)
    expect(inRange("2026-10-31", "last-month", CURRENT)).toBe(false)
    expect(inRange("2025-12-31", "last-month", "2026-01")).toBe(true)
  })

  it("counts this month and the 2 before it as 3 tháng gần nhất", () => {
    expect(inRange("2026-10-01", "3-months", CURRENT)).toBe(true)
    expect(inRange("2026-12-27", "3-months", CURRENT)).toBe(true)
    expect(inRange("2026-09-30", "3-months", CURRENT)).toBe(false)
    expect(inRange("2025-11-15", "3-months", "2026-01")).toBe(true)
    expect(inRange("2025-10-31", "3-months", "2026-01")).toBe(false)
    // Ngày sau tháng đang chạy (đồng hồ máy từng chạy sai lúc ghi) không phải "gần nhất".
    expect(inRange("2027-01-02", "3-months", CURRENT)).toBe(false)
  })

  it("keeps the whole calendar year of the running month for Năm nay", () => {
    expect(inRange("2026-01-01", "this-year", CURRENT)).toBe(true)
    expect(inRange("2026-12-31", "this-year", "2026-03")).toBe(true)
    expect(inRange("2025-12-31", "this-year", CURRENT)).toBe(false)
  })

  it("keeps everything for Tất cả, even a day key that is not a date", () => {
    expect(inRange("2019-05-05", "all", CURRENT)).toBe(true)
    expect(inRange("garbage", "all", CURRENT)).toBe(true)
  })
})

describe("normalizeSearch", () => {
  it("drops Vietnamese marks, đ and letter case", () => {
    expect(normalizeSearch("Cà PHÊ sữa đá")).toBe("ca phe sua da")
    expect(normalizeSearch("Đi chợ Tết")).toBe("di cho tet")
    expect(normalizeSearch("Ăn trưa ở Ẩm thực Huế")).toBe("an trua o am thuc hue")
  })

  it("reads the composed and the decomposed spelling of a word alike", () => {
    expect(normalizeSearch("phở".normalize("NFC"))).toBe(normalizeSearch("phở".normalize("NFD")))
  })

  it("trims and collapses spaces", () => {
    expect(normalizeSearch("  tiền   nhà \t")).toBe("tien nha")
    expect(normalizeSearch("   ")).toBe("")
  })
})

describe("filterExpenses", () => {
  const LUNCH: Expense = { id: 5, dayKey: "2026-12-20", amount: 50_000, tag: FOOD, note: "Cà phê sữa đá" }
  const SHOES: Expense = { id: 4, dayKey: "2026-12-02", amount: 900_000, tag: SHOPPING }
  const RENT: Expense = { id: 3, dayKey: "2026-11-05", amount: 3_000_000, tag: null, note: "Tiền nhà" }
  const SWIPE: Expense = {
    id: 2,
    dayKey: "2026-10-10",
    amount: 400_000,
    tag: SWIPE_TAG,
    card: { kind: "swipe", cardId: "legacy:Visa Bạch Kim" },
  }
  const ORPHAN: Expense = {
    id: 1,
    dayKey: "2025-06-01",
    amount: 70_000,
    tag: FOOD,
    card: { kind: "swipe", cardId: null },
  }
  const ALL = [LUNCH, SHOES, RENT, SWIPE, ORPHAN]
  const EVERYTHING = filter({ range: "all" })
  const CARDS = [{ id: "legacy:Visa Bạch Kim", name: "Visa Bạch Kim" }]

  it("shows only this month by default, keeping the order it is given", () => {
    expect(filterExpenses(ALL, DEFAULT_EXPENSE_FILTER, CURRENT, CARDS)).toEqual([LUNCH, SHOES])
    expect(filterExpenses([SHOES, LUNCH], DEFAULT_EXPENSE_FILTER, CURRENT, CARDS)).toEqual([SHOES, LUNCH])
  })

  it("narrows by time range", () => {
    expect(filterExpenses(ALL, filter({ range: "last-month" }), CURRENT, CARDS)).toEqual([RENT])
    expect(filterExpenses(ALL, filter({ range: "3-months" }), CURRENT, CARDS)).toEqual([LUNCH, SHOES, RENT, SWIPE])
    expect(filterExpenses(ALL, filter({ range: "this-year" }), CURRENT, CARDS)).toEqual([LUNCH, SHOES, RENT, SWIPE])
    expect(filterExpenses(ALL, EVERYTHING, CURRENT, CARDS)).toEqual(ALL)
  })

  it("keeps the expenses carrying any picked tag, untagged ones under Không gắn thẻ", () => {
    expect(filterExpenses(ALL, { ...EVERYTHING, tags: ["Ăn uống"] }, CURRENT, CARDS)).toEqual([LUNCH, ORPHAN])
    expect(filterExpenses(ALL, { ...EVERYTHING, tags: ["Mua sắm", UNTAGGED_LABEL] }, CURRENT, CARDS)).toEqual([
      SHOES,
      RENT,
    ])
  })

  it("finds the typed words in the note, the tag and the card line, ignoring marks and case", () => {
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "ca phe" }, CURRENT, CARDS)).toEqual([LUNCH])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "MUA SAM" }, CURRENT, CARDS)).toEqual([SHOES])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "bach kim" }, CURRENT, CARDS)).toEqual([SWIPE])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "thẻ đã xoá" }, CURRENT, CARDS)).toEqual([ORPHAN])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "khong gan" }, CURRENT, CARDS)).toEqual([RENT])
  })

  it("finds a card-linked expense by the card's name now, and one whose card id matches no card as Thẻ đã xoá", () => {
    const renamed = [{ id: "legacy:Visa Bạch Kim", name: "Thẻ lương" }]
    const gone: Expense = { ...SWIPE, id: 9, card: { kind: "swipe", cardId: "c-da-xoa" } }

    expect(filterExpenses([SWIPE], { ...EVERYTHING, query: "the luong" }, CURRENT, renamed)).toEqual([SWIPE])
    expect(filterExpenses([SWIPE], { ...EVERYTHING, query: "bach kim" }, CURRENT, renamed)).toEqual([])
    expect(filterExpenses([SWIPE, gone], { ...EVERYTHING, query: "da xoa" }, CURRENT, CARDS)).toEqual([gone])
  })

  it("needs every typed word, in any order", () => {
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "da sua" }, CURRENT, CARDS)).toEqual([LUNCH])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "ca phe visa" }, CURRENT, CARDS)).toEqual([])
  })

  it("combines the range, the tags and the words", () => {
    expect(filterExpenses(ALL, filter({ tags: ["Ăn uống"] }), CURRENT, CARDS)).toEqual([LUNCH])
    expect(filterExpenses(ALL, { range: "all", tags: ["Ăn uống"], query: "the" }, CURRENT, CARDS)).toEqual([ORPHAN])
    expect(filterExpenses(ALL, { range: "last-month", tags: ["Ăn uống"], query: "" }, CURRENT, CARDS)).toEqual([])
  })

  it("ignores a query made only of spaces", () => {
    expect(filterExpenses(ALL, filter({ query: "   " }), CURRENT, CARDS)).toEqual([LUNCH, SHOES])
  })
})

describe("isDefaultFilter / filtersByContent", () => {
  it("treats only Tháng này with no tag and no words as the default", () => {
    expect(isDefaultFilter(DEFAULT_EXPENSE_FILTER)).toBe(true)
    expect(isDefaultFilter(filter({ query: "  " }))).toBe(true)
    expect(isDefaultFilter(filter({ range: "last-month" }))).toBe(false)
    expect(isDefaultFilter(filter({ tags: ["Ăn uống"] }))).toBe(false)
    expect(isDefaultFilter(filter({ query: "phở" }))).toBe(false)
  })

  it("tells when the list is narrowed by tag or words, not only by time", () => {
    expect(filtersByContent(filter({ range: "all" }))).toBe(false)
    expect(filtersByContent(filter({ query: " " }))).toBe(false)
    expect(filtersByContent(filter({ tags: [UNTAGGED_LABEL] }))).toBe(true)
    expect(filtersByContent(filter({ query: "phở" }))).toBe(true)
  })
})

describe("EXPENSE_RANGES", () => {
  it("lists the ranges in menu order, each with its label and card title", () => {
    expect(EXPENSE_RANGES.map((range) => [rangeLabel(range), rangeTitle(range)])).toEqual([
      ["Tháng này", "Khoản chi tháng này"],
      ["Tháng trước", "Khoản chi tháng trước"],
      ["3 tháng gần nhất", "Khoản chi 3 tháng gần nhất"],
      ["Năm nay", "Khoản chi năm nay"],
      ["Tất cả", "Tất cả khoản chi"],
    ])
  })
})

describe("tagOptions", () => {
  it("offers each tag found in the range once, by name, with Không gắn thẻ last", () => {
    const expenses: Expense[] = [
      { id: 5, dayKey: "2026-12-03", amount: 1, tag: SHOPPING },
      { id: 4, dayKey: "2026-12-02", amount: 1, tag: null },
      { id: 3, dayKey: "2026-12-01", amount: 1, tag: FOOD },
      { id: 2, dayKey: "2026-12-01", amount: 1, tag: SHOPPING },
      { id: 1, dayKey: "2026-11-30", amount: 1, tag: SWIPE_TAG },
    ]

    expect(tagOptions(expenses, "this-month", CURRENT, [])).toEqual([
      { label: "Ăn uống", emoji: "🍔" },
      { label: "Mua sắm", emoji: "🛍️" },
      { label: UNTAGGED_LABEL, emoji: UNTAGGED_EMOJI },
    ])
  })

  it("keeps a picked tag the range does not have, so it can still be unpicked", () => {
    const expenses: Expense[] = [
      { id: 2, dayKey: "2026-12-01", amount: 1, tag: FOOD },
      { id: 1, dayKey: "2026-10-01", amount: 1, tag: SHOPPING },
    ]

    expect(tagOptions(expenses, "this-month", CURRENT, ["Mua sắm", "Đồ cũ"])).toEqual([
      { label: "Ăn uống", emoji: "🍔" },
      { label: "Đồ cũ", emoji: UNTAGGED_EMOJI },
      { label: "Mua sắm", emoji: "🛍️" },
    ])
  })
})
