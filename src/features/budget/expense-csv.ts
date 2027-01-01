import { countedAmount, UNTAGGED_LABEL } from "@/lib/budget/budget-calculations"
import { formatDayInput, isDayKey, shiftMonth } from "@/lib/date"
import type { Expense } from "@/lib/budget/types"
import { linkedCard } from "@/lib/budget/card-link"
import type { CreditCard } from "@/lib/finance/types"
import { filtersByContent, type ExpenseFilter, type ExpenseRange } from "./expense-filter"

// Dấu ngăn cột. Dấu phẩy theo RFC 4180: Google Sheets, Numbers và Excel đặt định dạng vùng English mở đúng cột. Excel
// trên Windows đặt định dạng vùng Việt Nam lấy ";" làm dấu ngăn danh sách nên bấm đúp file thì dồn hết vào 1 cột — gặp
// vậy thì đổi hằng này thành ";" (Q3 của plan 2026-12-27-budget-3), mọi chỗ khác tự theo.
const CSV_DELIMITER = ","

const CSV_HEADER = ["Ngày", "Nhãn", "Ghi chú", "Số tiền", "Tính vào chi tiêu", "Thẻ", "Loại thẻ"]

// Ô chữ bắt đầu bằng = + - @ (hay tab, CR) bị Excel/Sheets đọc thành công thức: ghi chú "=HYPERLINK(…)" sẽ chạy khi
// mở file. Thêm "'" đứng đầu để ô luôn là chữ.
const FORMULA_START = /^[=+\-@\t\r]/

// 1 ô chữ: chặn công thức trước, rồi bọc "…" (nhân đôi dấu " bên trong) khi ô có dấu ngăn cột, dấu " hay xuống dòng.
function textCell(value: string): string {
  const text = FORMULA_START.test(value) ? `'${value}` : value
  return text.includes(CSV_DELIMITER) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function cardKind(e: Expense): string {
  if (e.card?.kind === "swipe") return "Quẹt thẻ"
  if (e.card?.kind === "payment") return "Trả nợ thẻ"
  return ""
}

// Số tiền là số nguyên trần (không dấu chấm nghìn, không "₫") để bảng tính cộng được. "Tính vào chi tiêu" là
// countedAmount — khoản quẹt thẻ ghi 0, đúng như tổng ngày và "đã chi" trên trang.
function expenseRow(e: Expense, cards: Pick<CreditCard, "id" | "name">[]): string {
  return [
    // dayKey sai dạng (chỉ có từ file sửa tay) ghi nguyên văn thay vì thành "undefined/undefined/…".
    textCell(isDayKey(e.dayKey) ? formatDayInput(e.dayKey) : e.dayKey),
    textCell(e.tag?.label ?? UNTAGGED_LABEL),
    textCell(e.note ?? ""),
    String(e.amount),
    String(countedAmount(e)),
    textCell(e.card ? (linkedCard(e.card, cards)?.name ?? "Thẻ đã xoá") : ""),
    cardKind(e),
  ].join(CSV_DELIMITER)
}

// Nội dung file CSV của các khoản chi: BOM UTF-8 ở đầu (thiếu nó Excel đọc tiếng Việt thành ký tự lạ), mỗi dòng kết
// thúc bằng CRLF như RFC 4180. Ngày cũ trước, cùng ngày thì id nhỏ (ghi trước) trước — đúng thứ tự đọc sổ. Cột "Thẻ"
// là tên hiện tại của thẻ trong `cards` (thẻ đang có ở trang Tài chính).
function buildExpenseCsv(expenses: Expense[], cards: Pick<CreditCard, "id" | "name">[]): string {
  const sorted = [...expenses].sort((a, b) => (a.dayKey < b.dayKey ? -1 : a.dayKey > b.dayKey ? 1 : a.id - b.id))
  const lines = [CSV_HEADER.map(textCell).join(CSV_DELIMITER), ...sorted.map((e) => expenseRow(e, cards))]
  return `\uFEFF${lines.join("\r\n")}\r\n`
}

function rangeFilePart(range: ExpenseRange, currentMonth: string, today: string): string {
  switch (range) {
    case "this-month":
      return currentMonth
    case "last-month":
      return shiftMonth(currentMonth, -1)
    case "3-months":
      return `${shiftMonth(currentMonth, -2)}-den-${currentMonth}`
    case "this-year":
      return `nam-${currentMonth.slice(0, 4)}`
    case "all":
      return `tat-ca-${today}`
  }
}

// Tên file chỉ ASCII (không dấu) để mọi trình duyệt/hệ điều hành giữ nguyên: chi-tieu-2026-12.csv,
// chi-tieu-nam-2026.csv, chi-tieu-tat-ca-2026-12-27.csv (mốc "Tất cả" ghi ngày xuất). Đang lọc theo nhãn/chữ thì thêm
// "-loc" để không nhầm với file đủ cả mốc.
function expenseCsvFileName(filter: ExpenseFilter, currentMonth: string, today: string): string {
  const narrowed = filtersByContent(filter) ? "-loc" : ""
  return `chi-tieu-${rangeFilePart(filter.range, currentMonth, today)}${narrowed}.csv`
}

export { buildExpenseCsv, CSV_DELIMITER, expenseCsvFileName }
