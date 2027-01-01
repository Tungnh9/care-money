import { UNTAGGED_EMOJI, UNTAGGED_LABEL } from "@/lib/budget/budget-calculations"
import { monthKeyFromDayKey, shiftMonth } from "@/lib/date"
import type { Expense } from "@/lib/budget/types"
import { cardLinkLabel } from "@/lib/budget/card-link"
import type { CreditCard } from "@/lib/finance/types"

type CardNames = Pick<CreditCard, "id" | "name">[]

// Mốc thời gian của thẻ "Khoản chi" — luôn tính theo tháng đang chạy, không lưu qua lần mở trang.
type ExpenseRange = "this-month" | "last-month" | "3-months" | "this-year" | "all"

interface ExpenseFilter {
  range: ExpenseRange
  // Nhãn đang chọn, theo tên (khoản không gắn nhãn: UNTAGGED_LABEL). Rỗng = mọi nhãn; nhiều nhãn = khớp 1 trong số đó.
  tags: string[]
  // Chữ người dùng gõ ở ô tìm, giữ nguyên như gõ — so khớp qua normalizeSearch.
  query: string
}

interface TagOption {
  label: string
  emoji: string
}

const DEFAULT_EXPENSE_FILTER: ExpenseFilter = { range: "this-month", tags: [], query: "" }

// Thứ tự trong menu chọn mốc.
const EXPENSE_RANGES: ExpenseRange[] = ["this-month", "last-month", "3-months", "this-year", "all"]

const RANGE_TEXT: Record<ExpenseRange, { label: string; title: string }> = {
  "this-month": { label: "Tháng này", title: "Khoản chi tháng này" },
  "last-month": { label: "Tháng trước", title: "Khoản chi tháng trước" },
  "3-months": { label: "3 tháng gần nhất", title: "Khoản chi 3 tháng gần nhất" },
  "this-year": { label: "Năm nay", title: "Khoản chi năm nay" },
  all: { label: "Tất cả", title: "Tất cả khoản chi" },
}

// Chữ trên nút chọn mốc và trong menu.
function rangeLabel(range: ExpenseRange): string {
  return RANGE_TEXT[range].label
}

// Tiêu đề thẻ ở mốc đó — mốc mặc định giữ đúng tiêu đề cũ "Khoản chi tháng này".
function rangeTitle(range: ExpenseRange): string {
  return RANGE_TEXT[range].title
}

// Khoản chi ngày `dayKey` có thuộc mốc `range` không, tính theo tháng đang chạy `currentMonth`. So chuỗi YYYY-MM
// (đệm số 0) như mọi chỗ khác. "3 tháng gần nhất" gồm cả tháng này; "Năm nay" là cả năm dương lịch của tháng này.
function inRange(dayKey: string, range: ExpenseRange, currentMonth: string): boolean {
  const month = monthKeyFromDayKey(dayKey)
  switch (range) {
    case "this-month":
      return month === currentMonth
    case "last-month":
      return month === shiftMonth(currentMonth, -1)
    case "3-months":
      return month >= shiftMonth(currentMonth, -2) && month <= currentMonth
    case "this-year":
      return month.slice(0, 4) === currentMonth.slice(0, 4)
    case "all":
      return true
  }
}

// Gõ "ca phe" vẫn ra "Cà phê": NFD tách dấu thành ký tự kết hợp (U+0300–U+036F) rồi bỏ đi; "đ" là 1 chữ riêng,
// không tách dấu được, nên đổi tay. Không phân biệt hoa/thường, khoảng trắng thừa gộp làm 1.
function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim()
}

// Đang thu hẹp theo nhãn hay chữ tìm (không chỉ theo thời gian) — khi đó mở sẵn mọi ngày, và tên file CSV có "-loc".
function filtersByContent(filter: ExpenseFilter): boolean {
  return filter.tags.length > 0 || normalizeSearch(filter.query) !== ""
}

// Ô tìm chỉ có khoảng trắng vẫn là mặc định — thẻ không đổi sang chế độ lọc chỉ vì 1 dấu cách.
function isDefaultFilter(filter: ExpenseFilter): boolean {
  return filter.range === DEFAULT_EXPENSE_FILTER.range && !filtersByContent(filter)
}

// Tìm trên đúng chữ hiện ở dòng khoản chi đó: ghi chú, tên nhãn (kể cả "Không gắn thẻ") và dòng thẻ ("Thẻ Visa" theo
// tên hiện tại của thẻ, "Thẻ đã xoá").
function searchText(e: Expense, cards: CardNames): string {
  const card = e.card ? cardLinkLabel(e.card, cards) : ""
  return normalizeSearch([e.note ?? "", e.tag?.label ?? UNTAGGED_LABEL, card].join(" "))
}

// Mọi chữ gõ vào đều phải có mặt (thứ tự nào cũng được). Giữ nguyên thứ tự đầu vào — nhóm theo ngày là việc của
// groupExpensesByDay.
// `cards`: thẻ đang có ở trang Tài chính — để tìm theo tên hiện tại của thẻ mà khoản chi gắn vào.
function filterExpenses(expenses: Expense[], filter: ExpenseFilter, currentMonth: string, cards: CardNames): Expense[] {
  const words = normalizeSearch(filter.query).split(" ").filter(Boolean)
  return expenses.filter((e) => {
    if (!inRange(e.dayKey, filter.range, currentMonth)) return false
    if (filter.tags.length > 0 && !filter.tags.includes(e.tag?.label ?? UNTAGGED_LABEL)) return false
    if (words.length === 0) return true
    const text = searchText(e, cards)
    return words.every((word) => text.includes(word))
  })
}

// Các nhãn để bật/tắt: mọi nhãn có khoản chi trong mốc thời gian (kể cả "Không gắn thẻ"), cộng các nhãn đang chọn mà
// mốc không có — vẫn phải hiện để bỏ chọn được. Xếp theo tên kiểu tiếng Việt, "Không gắn thẻ" cuối cùng. Emoji lấy
// từ khoản chi đầu tiên mang nhãn đó (kể cả ngoài mốc); không thấy khoản nào thì dùng emoji của "Không gắn thẻ".
function tagOptions(expenses: Expense[], range: ExpenseRange, currentMonth: string, selected: string[]): TagOption[] {
  const emojis = new Map<string, string>()
  const labels = new Set(selected)
  for (const e of expenses) {
    const label = e.tag?.label ?? UNTAGGED_LABEL
    if (!emojis.has(label)) emojis.set(label, e.tag?.emoji ?? UNTAGGED_EMOJI)
    if (inRange(e.dayKey, range, currentMonth)) labels.add(label)
  }
  return [...labels]
    .sort((a, b) => (a === UNTAGGED_LABEL ? 1 : b === UNTAGGED_LABEL ? -1 : a.localeCompare(b, "vi")))
    .map((label) => ({ label, emoji: emojis.get(label) ?? UNTAGGED_EMOJI }))
}

export {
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
  type ExpenseRange,
  type TagOption,
}
