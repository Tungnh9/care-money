import { dayKeyFromIso, daysInMonth, isMonthKey, monthKeyFromDayKey } from "@/lib/date"
import type { Expense, Income, MonthlySalary, RecurringExpense, Settlement } from "@/lib/budget/types"
import { resolveFundRef } from "@/lib/finance/fund-ref"
import { takeoutsInMonth } from "@/lib/finance/metal-calculations"
import { GOLD_NAMING, SILVER_NAMING, type MetalNaming } from "@/lib/finance/metal-naming"
import type { MetalGift, MetalSale, SavingsFund } from "@/lib/finance/types"

const UNTAGGED_LABEL = "Không gắn thẻ"
const UNTAGGED_EMOJI = "🏷️"
const UNTAGGED_TINT = "#F2E9DC"

// Trần số tiền gõ tay ở 3 form Chi tiêu (lương, ghi khoản chi, sửa khoản chi). budget-storage đọc số
// tiền bằng z.number().int(), mà zod 4 coi số > Number.MAX_SAFE_INTEGER là không hợp lệ — 1 số 16–17
// chữ số gõ nhầm sẽ hiện bình thường cho tới lần tải lại trang rồi mất hẳn. Chặn ở form, xa dưới
// ngưỡng đó (không thêm .max() vào schema: sẽ âm thầm bỏ luôn bản ghi cũ vượt trần đang có trong máy).
const MAX_BUDGET_AMOUNT = 999_999_999_999
const BUDGET_AMOUNT_LIMIT_HINT = `Tối đa ${MAX_BUDGET_AMOUNT.toLocaleString("vi-VN")} đ`

// `amount` là chuỗi chữ số của ô Field (group) — chuỗi rỗng là 0, không vượt.
function exceedsBudgetAmountLimit(amount: string): boolean {
  return Number(amount) > MAX_BUDGET_AMOUNT
}

// Khoản quẹt thẻ tín dụng chưa phải tiền ra khỏi túi (chỉ cộng vào nợ thẻ), nên tính 0 vào chi tiêu;
// tiền chỉ ra khi trả nợ thẻ. Khoản cũ không có `card` (kể cả nhãn "Trả nợ thẻ") tính đủ như trước.
function countedAmount(e: Expense): number {
  return e.card?.kind === "swipe" ? 0 : e.amount
}

// Phần còn lại của countedAmount: số tiền đã quẹt thẻ, không tính vào chi tiêu.
function swipedAmount(e: Expense): number {
  return e.card?.kind === "swipe" ? e.amount : 0
}

function swipedTotal(expenses: Expense[], months: string[]): number {
  return expenses
    .filter((e) => months.includes(monthKeyFromDayKey(e.dayKey)))
    .reduce((sum, e) => sum + swipedAmount(e), 0)
}

// Không tính khoản quẹt thẻ (xem countedAmount).
function totalExpensesForMonth(expenses: Expense[], month: string): number {
  return expenses.filter((e) => monthKeyFromDayKey(e.dayKey) === month).reduce((sum, e) => sum + countedAmount(e), 0)
}

function salaryForMonth(salaries: MonthlySalary[], month: string): number {
  return salaries.find((s) => s.month === month)?.amount ?? 0
}

// salaryForMonth trả 0 cho cả "chưa nhập lương" lẫn "đã nhập 0 đ" — hàm này phân biệt 2 trường hợp đó.
function hasSalaryRecord(salaries: MonthlySalary[], month: string): boolean {
  return salaries.some((s) => s.month === month)
}

// Nhãn và emoji của từng nguồn thu ngoài lương: Income chỉ lưu key, chỗ hiển thị tra bảng này. Thứ tự key là thứ tự
// các nút chọn nguồn ở hộp "Ghi khoản thu khác".
const INCOME_SOURCES: Record<Income["source"], { label: string; emoji: string }> = {
  bonus: { label: "Thưởng", emoji: "🎉" },
  "side-job": { label: "Làm thêm", emoji: "💼" },
  gift: { label: "Được cho", emoji: "🧧" },
  other: { label: "Khác", emoji: "💰" },
}

// Tổng các khoản thu ngoài lương (thưởng, làm thêm…) ghi trong `month`.
function otherIncomeForMonth(incomes: Income[], month: string): number {
  return incomes.filter((i) => monthKeyFromDayKey(i.dayKey) === month).reduce((sum, i) => sum + i.amount, 0)
}

// Thu nhập của tháng = lương + khoản thu ngoài lương — mốc để tính dư/thiếu và tất toán. Tháng có được tất toán hay
// không vẫn theo bản ghi lương (hasSalaryRecord): khoản thu khác không thay được việc nhập lương.
function incomeForMonth(salaries: MonthlySalary[], incomes: Income[], month: string): number {
  return salaryForMonth(salaries, month) + otherIncomeForMonth(incomes, month)
}

// Như sameExpense, cho hộp xác nhận xoá khoản thu: cùng id mà khác nội dung là khoản khác (id được dùng lại sau khi
// xoá khoản có id lớn nhất) hoặc đã đổi ở nơi khác.
function sameIncome(a: Income, b: Income): boolean {
  return a.id === b.id && a.dayKey === b.dayKey && a.amount === b.amount && a.source === b.source && a.note === b.note
}

function signedSettledForMonth(settlements: Settlement[], month: string): number {
  return settlements
    .filter((s) => s.month === month)
    .reduce((sum, s) => sum + (s.direction === "deposit" ? s.amount : -s.amount), 0)
}

// Luôn tính lại từ dữ liệu gốc (không cache) — đúng với mọi số lần chốt (0, 1, hoặc nhiều lần
// từng phần) mà không cần khoá tháng hay theo dõi trạng thái riêng. Phần thu gồm cả khoản thu ngoài lương
// (incomeForMonth): thưởng, làm thêm… cũng là tiền của tháng phải chốt.
function remainingToSettle(
  salaries: MonthlySalary[],
  expenses: Expense[],
  settlements: Settlement[],
  incomes: Income[],
  month: string
): number {
  const net = incomeForMonth(salaries, incomes, month) - totalExpensesForMonth(expenses, month)
  return net - signedSettledForMonth(settlements, month)
}

interface UnsettledMonth {
  month: string
  remaining: number
}

// Mọi tháng đã qua CÓ bản ghi lương (kể cả 0 đ) mà còn dư/thiếu ≠ 0, mới nhất trước. Không giới hạn khoảng
// cách: tháng cũ nằm lại đến khi tất toán xong (thay "Quyết định 1" của plan 2026-09-29-fix-2-budget, vốn
// chỉ nhắc tháng liền trước). Tháng hiện tại và tương lai không vào danh sách; tháng không có bản ghi lương
// cũng không, dù có khoản chi hay khoản thu ngoài lương — chưa nhập lương thì chưa có gì để chốt; khoản thu
// khác chỉ cộng vào số dư/thiếu của tháng đã có lương. Mỗi tháng chỉ 1 dòng dù lương bị ghi trùng (bản đầu
// thắng, như salaryForMonth), và key không đúng dạng YYYY-MM (dữ liệu import hỏng) bị bỏ.
// Khoản chi và khoản thu luôn ghi vào hôm nay nên tháng đã qua chỉ còn đổi được qua tất toán — phần lệch phát
// sinh sát lúc sang tháng (ghi thêm khoản chi sau khi đã tất toán, hay quên tất toán trước nửa đêm) chỉ
// còn đường này để nạp/rút. Tính lại từ dữ liệu gốc như remainingToSettle, không lưu trạng thái gì.
function unsettledPastMonths(
  salaries: MonthlySalary[],
  expenses: Expense[],
  settlements: Settlement[],
  incomes: Income[],
  currentMonth: string
): UnsettledMonth[] {
  // YYYY-MM đệm số 0 nên so chuỗi cũng là so thời gian — nhưng chỉ khi key đúng dạng, vì vậy lọc dạng trước.
  const months = [...new Set(salaries.map((s) => s.month))].filter((month) => isMonthKey(month) && month < currentMonth)
  return months
    .sort((a, b) => (a < b ? 1 : -1))
    .map((month) => ({ month, remaining: remainingToSettle(salaries, expenses, settlements, incomes, month) }))
    .filter((entry) => entry.remaining !== 0)
}

// Khoản chi người dùng đã mở (hộp sửa, hộp xác nhận xoá) có còn y nguyên như bản đang lưu không. So từng trường:
// cùng id mà khác nội dung là khoản khác (id được dùng lại sau khi xoá khoản có id lớn nhất) hoặc đã bị sửa ở nơi khác.
function sameExpense(a: Expense, b: Expense): boolean {
  return (
    a.id === b.id &&
    a.dayKey === b.dayKey &&
    a.amount === b.amount &&
    a.note === b.note &&
    a.tag?.label === b.tag?.label &&
    a.tag?.emoji === b.tag?.emoji &&
    a.tag?.tint === b.tag?.tint &&
    a.card?.kind === b.card?.kind &&
    a.card?.cardName === b.card?.cardName &&
    a.recurringId === b.recurringId
  )
}

// Như sameExpense, cho hộp sửa / xác nhận xoá / ghi của 1 khoản định kỳ: cùng id mà khác nội dung là mẫu đã bị sửa ở
// nơi khác, hay 1 mẫu mới lấy lại id của mẫu đã xoá (nextId = id lớn nhất + 1).
function sameRecurring(a: RecurringExpense, b: RecurringExpense): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.amount === b.amount &&
    a.dueDay === b.dueDay &&
    a.tag?.label === b.tag?.label &&
    a.tag?.emoji === b.tag?.emoji &&
    a.tag?.tint === b.tag?.tint
  )
}

// Khoản chi ghi từ khoản định kỳ `recurringId` trong `month`; có nhiều (vd. 2 máy cùng ghi rồi đồng bộ) thì lấy khoản
// sớm nhất, cùng ngày thì id nhỏ (ghi trước). null: tháng đó chưa ghi.
function recordedFromRecurring(expenses: Expense[], recurringId: number, month: string): Expense | null {
  let first: Expense | null = null
  for (const e of expenses) {
    if (e.recurringId !== recurringId || monthKeyFromDayKey(e.dayKey) !== month) continue
    if (!first || e.dayKey < first.dayKey || (e.dayKey === first.dayKey && e.id < first.id)) first = e
  }
  return first
}

interface RecurringStatus {
  template: RecurringExpense
  // Khoản chi đã ghi từ mẫu trong tháng (sớm nhất); null = chưa ghi.
  recorded: Expense | null
  // Chưa ghi mà hôm nay đã tới hoặc qua ngày hạn của tháng.
  due: boolean
}

// Mẫu không có hạn xếp sau mọi ngày 1–31.
const NO_DUE_DAY_ORDER = 32

// Trạng thái từng khoản định kỳ trong `month`, tính lại từ khoản chi mang recurringId (không lưu cờ "đã ghi" trên mẫu):
// xoá khoản chi đã ghi thì mẫu tự về "chưa ghi". Hạn 31 ở tháng 30 ngày (hay 29–31 ở tháng 2) là ngày cuối tháng.
// `today` không thuộc `month` thì không mẫu nào "Đến hạn". Xếp theo hạn tăng dần, mẫu không có hạn xuống cuối, cùng
// hạn thì theo tên.
function recurringStatusForMonth(
  recurring: RecurringExpense[],
  expenses: Expense[],
  month: string,
  today: string
): RecurringStatus[] {
  const lastDay = daysInMonth(month)
  const todayInMonth = monthKeyFromDayKey(today) === month
  const todayDate = Number(today.split("-")[2])
  return recurring
    .map((template) => {
      const recorded = recordedFromRecurring(expenses, template.id, month)
      const due =
        recorded === null &&
        template.dueDay !== undefined &&
        todayInMonth &&
        todayDate >= Math.min(template.dueDay, lastDay)
      return { template, recorded, due }
    })
    .sort(
      (a, b) =>
        (a.template.dueDay ?? NO_DUE_DAY_ORDER) - (b.template.dueDay ?? NO_DUE_DAY_ORDER) ||
        a.template.name.localeCompare(b.template.name, "vi")
    )
}

type SettlementListItem = Settlement & { dayKey: string; fundDeleted: boolean }

// Các lần tất toán BẤM trong `month` — theo ngày giờ máy của `at`, không theo `month` của bản ghi (tháng
// được tất toán): chốt trễ tháng 8 vào ngày 1/9 là bản ghi `month: "2026-08"` nhưng thuộc danh sách
// tháng 9. Bản ghi có `at` không đọc được thì bỏ. Mới nhất trước theo thời điểm thật (Date.parse hiểu cả
// múi giờ lệch UTC), bằng nhau thì id cao trước. `fundName` là tên hiện tại của quỹ trong `savings`; quỹ không còn
// thì tên chụp lúc tất toán và `fundDeleted` (xem resolveFundRef).
function settlementsMadeInMonth(
  settlements: Settlement[],
  month: string,
  savings: Pick<SavingsFund, "id" | "name">[]
): SettlementListItem[] {
  const items: SettlementListItem[] = []
  for (const s of settlements) {
    const day = dayKeyFromIso(s.at)
    if (day === null || monthKeyFromDayKey(day) !== month) continue
    items.push({ ...s, dayKey: day, ...resolveFundRef(s, savings) })
  }
  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id - a.id)
}

type MetalMonthItem =
  | (MetalGift & { kind: "gift"; dayKey: string; naming: MetalNaming })
  | (MetalSale & { kind: "sale"; dayKey: string; naming: MetalNaming; fundDeleted: boolean })

interface MetalMoves {
  goldGifts: MetalGift[]
  silverGifts: MetalGift[]
  goldSales: MetalSale[]
  silverSales: MetalSale[]
}

// Các lần tặng và bán vàng/bạc có ngày thuộc `month` — chỉ để vẽ khối "Vàng/bạc tháng này" trong danh sách
// khoản chi, KHÔNG phải khoản chi: tiền mua đã tính lúc mua, tiền bán đã vào sổ tiết kiệm, nên không cộng vào
// "đã chi" hay chốt sổ. Mới nhất trước; cùng ngày thì vàng tặng, bạc tặng, vàng bán, bạc bán (sort ổn định),
// trong mỗi nhóm id cao (ghi sau) trước. Lần bán mang tên hiện tại của sổ nhận tiền trong `savings` (sổ đã xoá: tên
// lúc bán và `fundDeleted`) — như settlementsMadeInMonth.
function metalMovesMadeInMonth(
  { goldGifts, silverGifts, goldSales, silverSales }: MetalMoves,
  month: string,
  savings: Pick<SavingsFund, "id" | "name">[]
): MetalMonthItem[] {
  const saleItem = (sale: MetalSale & { dayKey: string }, naming: MetalNaming) => ({
    ...sale,
    ...resolveFundRef(sale, savings),
    kind: "sale" as const,
    naming,
  })
  const items: MetalMonthItem[] = [
    ...takeoutsInMonth(goldGifts, month).map((gift) => ({ ...gift, kind: "gift" as const, naming: GOLD_NAMING })),
    ...takeoutsInMonth(silverGifts, month).map((gift) => ({ ...gift, kind: "gift" as const, naming: SILVER_NAMING })),
    ...takeoutsInMonth(goldSales, month).map((sale) => saleItem(sale, GOLD_NAMING)),
    ...takeoutsInMonth(silverSales, month).map((sale) => saleItem(sale, SILVER_NAMING)),
  ]
  return items.sort((a, b) => b.dayKey.localeCompare(a.dayKey))
}

interface TagBreakdownEntry {
  label: string
  emoji: string
  tint: string
  total: number
}

// Bỏ hẳn khoản quẹt thẻ (không tính vào chi tiêu nên không có lát/series riêng); tổng quẹt xem swipedTotal.
function breakdownByTag(expenses: Expense[], month: string): TagBreakdownEntry[] {
  const buckets = new Map<string, TagBreakdownEntry>()

  for (const e of expenses) {
    if (monthKeyFromDayKey(e.dayKey) !== month || e.card?.kind === "swipe") continue
    const label = e.tag?.label ?? UNTAGGED_LABEL
    const emoji = e.tag?.emoji ?? UNTAGGED_EMOJI
    const tint = e.tag?.tint ?? UNTAGGED_TINT
    const existing = buckets.get(label)
    if (existing) {
      existing.total += e.amount
    } else {
      buckets.set(label, { label, emoji, tint, total: e.amount })
    }
  }

  return [...buckets.values()]
}

interface DayGroup {
  dayKey: string
  expenses: Expense[]
  total: number
}

// Khoản quẹt thẻ vẫn nằm trong danh sách của ngày nhưng không cộng vào `total`.
function groupExpensesByDay(expenses: Expense[]): DayGroup[] {
  const buckets = new Map<string, Expense[]>()

  for (const e of expenses) {
    const list = buckets.get(e.dayKey)
    if (list) list.push(e)
    else buckets.set(e.dayKey, [e])
  }

  return [...buckets.entries()]
    .map(([dayKey, list]) => ({ dayKey, expenses: list, total: list.reduce((sum, e) => sum + countedAmount(e), 0) }))
    .sort((a, b) => (a.dayKey < b.dayKey ? 1 : -1))
}

interface MonthlyExpensePoint {
  month: string
  total: number
}

function monthlyExpenseTotals(expenses: Expense[], months: string[]): MonthlyExpensePoint[] {
  return months.map((month) => ({ month, total: totalExpensesForMonth(expenses, month) }))
}

// tag.tint là màu pastel rất nhạt (dùng cho badge tròn nhỏ trong Cài đặt/danh sách chi tiêu),
// không đủ rực để phân biệt trên chart — dùng chung 1 bảng màu rực cố định cho mọi chart liên quan
// tới nhãn (donut "Chi theo nhãn" + cột "Xu hướng theo nhãn"). 12 màu = 12 nhãn mặc định trong Cài
// đặt, không màu nào lặp lại giữa chúng; xám để riêng cho "Không gắn thẻ".
const CHART_PALETTE = [
  "#FF6B9D",
  "#3DCFB6",
  "#FFA94D",
  "#748FFC",
  "#9775FA",
  "#51CF66",
  "#FCC419",
  "#FA5252",
  "#22B8CF",
  "#94D82D",
  "#E599F7",
  "#1C7ED6",
]
const UNTAGGED_CHART_COLOR = "#A0AEC0"

// Màu của mỗi nhãn theo VỊ TRÍ của nhãn trong Cài đặt (tính cả nhãn đang tắt — tắt 1 nhãn không làm
// nhãn khác đổi màu), không theo thứ tự xuất hiện trong từng chart: donut xếp nhãn theo khoản chi
// đầu tiên của tháng này, chart 6 tháng theo lần xuất hiện đầu tiên trong 6 tháng — tô theo thứ tự
// đó thì cùng 1 nhãn mang 2 màu trên cùng 1 trang. Nhãn không còn trong Cài đặt (đã xoá/đổi tên,
// chỉ còn trong snapshot cũ) lấy các màu kế tiếp sau nhãn cuối của Cài đặt.
function tagChartColors(labels: string[], tags: { label: string }[]): Map<string, string> {
  const order = tags.map((t) => t.label)
  for (const label of labels) {
    if (label !== UNTAGGED_LABEL && !order.includes(label)) order.push(label)
  }

  const colors = new Map<string, string>()
  for (const label of labels) {
    colors.set(
      label,
      label === UNTAGGED_LABEL ? UNTAGGED_CHART_COLOR : CHART_PALETTE[order.indexOf(label) % CHART_PALETTE.length]
    )
  }
  return colors
}

interface MonthlyTagSeries {
  label: string
  emoji: string
  tint: string
  data: number[]
}

// Pivot breakdownByTag (theo TỪNG tháng) thành 1 series/nhãn xuyên suốt nhiều tháng — nhãn nào
// không phát sinh chi tiêu ở 1 tháng bất kỳ trong khoảng vẫn có mặt, giá trị tháng đó = 0 (thay vì
// bị thiếu điểm dữ liệu, gây lệch trục X khi vẽ stacked bar).
function monthlyTagBreakdown(expenses: Expense[], months: string[]): MonthlyTagSeries[] {
  const perMonth = months.map((month) => breakdownByTag(expenses, month))

  const order: string[] = []
  const meta = new Map<string, { emoji: string; tint: string }>()
  for (const entries of perMonth) {
    for (const entry of entries) {
      if (!meta.has(entry.label)) {
        meta.set(entry.label, { emoji: entry.emoji, tint: entry.tint })
        order.push(entry.label)
      }
    }
  }

  return order.map((label) => {
    const { emoji, tint } = meta.get(label) as { emoji: string; tint: string }
    return {
      label,
      emoji,
      tint,
      data: perMonth.map((entries) => entries.find((e) => e.label === label)?.total ?? 0),
    }
  })
}

export {
  countedAmount,
  sameExpense,
  sameRecurring,
  recordedFromRecurring,
  recurringStatusForMonth,
  swipedAmount,
  swipedTotal,
  totalExpensesForMonth,
  salaryForMonth,
  hasSalaryRecord,
  INCOME_SOURCES,
  otherIncomeForMonth,
  incomeForMonth,
  sameIncome,
  signedSettledForMonth,
  remainingToSettle,
  unsettledPastMonths,
  settlementsMadeInMonth,
  metalMovesMadeInMonth,
  breakdownByTag,
  groupExpensesByDay,
  monthlyExpenseTotals,
  monthlyTagBreakdown,
  tagChartColors,
  exceedsBudgetAmountLimit,
  CHART_PALETTE,
  UNTAGGED_CHART_COLOR,
  UNTAGGED_LABEL,
  UNTAGGED_EMOJI,
  MAX_BUDGET_AMOUNT,
  BUDGET_AMOUNT_LIMIT_HINT,
  type RecurringStatus,
  type TagBreakdownEntry,
  type UnsettledMonth,
  type SettlementListItem,
  type MetalMonthItem,
  type DayGroup,
  type MonthlyExpensePoint,
  type MonthlyTagSeries,
}
