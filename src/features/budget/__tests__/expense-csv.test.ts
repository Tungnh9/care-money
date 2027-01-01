import { describe, it, expect } from "vitest"

import type { Expense } from "@/lib/budget/types"
import { buildExpenseCsv, CSV_DELIMITER, expenseCsvFileName } from "../expense-csv"
import { DEFAULT_EXPENSE_FILTER, type ExpenseRange } from "../expense-filter"

const FOOD = { label: "Ăn uống", emoji: "🍔", tint: "#F0ECFE" }
const SWIPE_TAG = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }
const PAY_TAG = { label: "Trả nợ thẻ", emoji: "🏦", tint: "#FFE0C7" }
// Kỳ vọng dựng bằng chính CSV_DELIMITER: đổi dấu ngăn cột (Q3) chỉ phải sửa test "uses a comma…".
const D = CSV_DELIMITER
const CARDS = [
  { id: "legacy:Visa", name: "Visa" },
  { id: "legacy:@Visa", name: "@Visa" },
]

// 1 dòng CSV từ các ô đã mã hoá sẵn.
function row(...cells: string[]): string {
  return cells.join(D)
}

const HEADER = row("Ngày", "Nhãn", "Ghi chú", "Số tiền", "Tính vào chi tiêu", "Thẻ", "Loại thẻ")

// Bỏ BOM ở đầu và tách theo CRLF. Dòng nào cũng kết thúc bằng CRLF nên phần tử cuối luôn là "".
function lines(csv: string): string[] {
  return csv.slice(1).split("\r\n")
}

function untagged(id: number, note: string): Expense {
  return { id, dayKey: "2026-12-01", amount: 1, tag: null, note }
}

describe("buildExpenseCsv", () => {
  it("uses a comma between columns", () => {
    expect(CSV_DELIMITER).toBe(",")
  })

  it("starts with a UTF-8 BOM and the header, ending every line with CRLF", () => {
    expect(buildExpenseCsv([], CARDS)).toBe(`\uFEFF${HEADER}\r\n`)
  })

  it("writes day, tag, note, amount, counted amount, card and card kind for each expense", () => {
    const expenses: Expense[] = [
      { id: 1, dayKey: "2026-12-05", amount: 3_000_000, tag: null, note: "Tiền nhà" },
      { id: 2, dayKey: "2026-12-05", amount: 400_000, tag: SWIPE_TAG, card: { kind: "swipe", cardId: "legacy:Visa" } },
      { id: 3, dayKey: "2026-12-06", amount: 200_000, tag: PAY_TAG, card: { kind: "payment", cardId: null } },
      { id: 4, dayKey: "2026-12-07", amount: 45_000, tag: FOOD },
    ]

    expect(lines(buildExpenseCsv(expenses, CARDS))).toEqual([
      HEADER,
      row("05/12/2026", "Không gắn thẻ", "Tiền nhà", "3000000", "3000000", "", ""),
      row("05/12/2026", "Quẹt thẻ", "", "400000", "0", "Visa", "Quẹt thẻ"),
      row("06/12/2026", "Trả nợ thẻ", "", "200000", "200000", "Thẻ đã xoá", "Trả nợ thẻ"),
      row("07/12/2026", "Ăn uống", "", "45000", "45000", "", ""),
      "",
    ])
  })

  it("writes the card's name now, and Thẻ đã xoá for a card id that matches no card", () => {
    const expenses: Expense[] = [
      { id: 1, dayKey: "2026-12-05", amount: 400_000, tag: SWIPE_TAG, card: { kind: "swipe", cardId: "legacy:Visa" } },
      { id: 2, dayKey: "2026-12-06", amount: 100_000, tag: SWIPE_TAG, card: { kind: "swipe", cardId: "c-da-xoa" } },
    ]

    expect(lines(buildExpenseCsv(expenses, [{ id: "legacy:Visa", name: "Visa Gold" }])).slice(1, -1)).toEqual([
      row("05/12/2026", "Quẹt thẻ", "", "400000", "0", "Visa Gold", "Quẹt thẻ"),
      row("06/12/2026", "Quẹt thẻ", "", "100000", "0", "Thẻ đã xoá", "Quẹt thẻ"),
    ])
  })

  it("lists the oldest day first, then the lower id, whatever order it is given", () => {
    const expenses: Expense[] = [
      { id: 9, dayKey: "2026-12-02", amount: 1, tag: null, note: "c" },
      { id: 3, dayKey: "2026-12-02", amount: 1, tag: null, note: "b" },
      { id: 7, dayKey: "2025-01-31", amount: 1, tag: null, note: "a" },
    ]

    const notes = lines(buildExpenseCsv(expenses, CARDS))
      .slice(1, -1)
      .map((line) => line.split(D)[2])
    expect(notes).toEqual(["a", "b", "c"])
  })

  it("writes a big amount as a bare whole number, with no thousands separator", () => {
    const csv = buildExpenseCsv([{ id: 1, dayKey: "2026-12-01", amount: 999_999_999_999, tag: null }], CARDS)

    expect(lines(csv)[1]).toBe(row("01/12/2026", "Không gắn thẻ", "", "999999999999", "999999999999", "", ""))
  })

  it("quotes a cell holding the delimiter, a quote or a line break, doubling its quotes", () => {
    const expenses: Expense[] = [
      untagged(1, `Bún${D} phở "ngon"`),
      { id: 2, dayKey: "2026-12-02", amount: 1, tag: { ...FOOD, label: `Ăn${D} uống` }, note: "dòng 1\ndòng 2" },
    ]

    expect(lines(buildExpenseCsv(expenses, CARDS)).slice(1, -1)).toEqual([
      row("01/12/2026", "Không gắn thẻ", `"Bún${D} phở ""ngon"""`, "1", "1", "", ""),
      row("02/12/2026", `"Ăn${D} uống"`, '"dòng 1\ndòng 2"', "1", "1", "", ""),
    ])
    expect(buildExpenseCsv([untagged(1, "a\r\nb")], CARDS)).toContain(`${D}"a\r\nb"${D}`)
  })

  it("keeps a cell that would start a spreadsheet formula as plain text", () => {
    const expenses = ["=1+1", "+84 912", "-5", "@SUM(A1)", "\tTab"].map((note, i) => untagged(i + 1, note))
    const card: Expense = {
      id: 6,
      dayKey: "2026-12-01",
      amount: 1,
      tag: { ...FOOD, label: "=HYPERLINK(1)" },
      card: { kind: "swipe", cardId: "legacy:@Visa" },
    }

    expect(lines(buildExpenseCsv([...expenses, card], CARDS)).slice(1, -1)).toEqual([
      row("01/12/2026", "Không gắn thẻ", "'=1+1", "1", "1", "", ""),
      row("01/12/2026", "Không gắn thẻ", "'+84 912", "1", "1", "", ""),
      row("01/12/2026", "Không gắn thẻ", "'-5", "1", "1", "", ""),
      row("01/12/2026", "Không gắn thẻ", "'@SUM(A1)", "1", "1", "", ""),
      row("01/12/2026", "Không gắn thẻ", "'\tTab", "1", "1", "", ""),
      row("01/12/2026", "'=HYPERLINK(1)", "", "1", "0", "'@Visa", "Quẹt thẻ"),
    ])
    expect(buildExpenseCsv([untagged(1, "\rCR")], CARDS)).toContain(`${D}"'\rCR"${D}`)
  })

  it("writes a day key that is not a real date as it is stored", () => {
    const csv = buildExpenseCsv([{ id: 1, dayKey: "2026-9-5", amount: 1, tag: null }], CARDS)

    expect(lines(csv)[1]).toBe(row("2026-9-5", "Không gắn thẻ", "", "1", "1", "", ""))
  })
})

describe("expenseCsvFileName", () => {
  function name(range: ExpenseRange, currentMonth = "2026-12", today = "2026-12-27") {
    return expenseCsvFileName({ ...DEFAULT_EXPENSE_FILTER, range }, currentMonth, today)
  }

  it("names the file after the range, in plain ASCII", () => {
    expect(name("this-month")).toBe("chi-tieu-2026-12.csv")
    expect(name("last-month")).toBe("chi-tieu-2026-11.csv")
    expect(name("3-months")).toBe("chi-tieu-2026-10-den-2026-12.csv")
    expect(name("this-year")).toBe("chi-tieu-nam-2026.csv")
    expect(name("all")).toBe("chi-tieu-tat-ca-2026-12-27.csv")
  })

  it("counts last month and the 3 months back across a new year", () => {
    expect(name("last-month", "2026-01", "2026-01-03")).toBe("chi-tieu-2025-12.csv")
    expect(name("3-months", "2026-01", "2026-01-03")).toBe("chi-tieu-2025-11-den-2026-01.csv")
  })

  it("marks a file narrowed by tag or words", () => {
    const today = "2026-12-27"
    expect(expenseCsvFileName({ range: "this-month", tags: ["Ăn uống"], query: "" }, "2026-12", today)).toBe(
      "chi-tieu-2026-12-loc.csv"
    )
    expect(expenseCsvFileName({ range: "all", tags: [], query: "phở" }, "2026-12", today)).toBe(
      "chi-tieu-tat-ca-2026-12-27-loc.csv"
    )
    expect(expenseCsvFileName({ range: "all", tags: [], query: "  " }, "2026-12", today)).toBe(
      "chi-tieu-tat-ca-2026-12-27.csv"
    )
  })
})
