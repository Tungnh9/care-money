"use client"

import { useState } from "react"
import { CalendarRange, ChevronDown, Download, Pencil, Search, Tags, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field } from "@/components/ui/field"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { downloadBlob } from "@/lib/download-file"
import { formatMoney } from "@/lib/format"
import { dayKey, formatDayKey, formatDayKeyWithYear, monthKeyFromDayKey } from "@/lib/date"
import { cn } from "@/lib/utils"
import {
  countedAmount,
  groupExpensesByDay,
  sameExpense,
  UNTAGGED_EMOJI,
  UNTAGGED_LABEL,
  type MetalMonthItem,
  type SettlementListItem,
} from "@/lib/budget/budget-calculations"
import type { Expense } from "@/lib/budget/types"
import { cardLinkLabel, linkedCard } from "@/lib/budget/card-link"
import type { CreditCard } from "@/lib/finance/types"
import { buildExpenseCsv, expenseCsvFileName } from "../expense-csv"
import {
  DEFAULT_EXPENSE_FILTER,
  EXPENSE_RANGES,
  filterExpenses,
  filtersByContent,
  isDefaultFilter,
  rangeLabel,
  rangeTitle,
  tagOptions,
  type ExpenseFilter,
  type ExpenseRange,
} from "../expense-filter"
import { ClosingBlock } from "./closing-block"
import { MetalMonthBlock } from "./metal-month-block"

// Mỗi ngày là 1 khối liền (không còn xen kẽ theo từng dòng giao dịch) — 2 tông xen kẽ theo NGÀY
// để phân biệt ngày này với ngày kế tiếp; trong 1 ngày, các giao dịch chỉ ngăn nhau bằng 1 gạch
// dưới mờ. Header đậm hơn dòng giao dịch (cùng tông màu, khác độ đậm) để vẫn nhận ra ngay đâu là
// header dù đã gộp chung 1 khối với các dòng bên dưới.
const DAY_TONES = [
  {
    headerBg: "bg-[var(--ob-color-action-soft)]",
    rowBg: "bg-[var(--ob-color-action-soft)]/40",
    accent: "text-[var(--ob-color-action-strong)]",
  },
  {
    headerBg: "bg-[#EAF1FE]",
    rowBg: "bg-[#EAF1FE]/50",
    accent: "text-[var(--ob-color-info)]",
  },
]

// Số nhóm ngày vẽ mỗi lần: mốc "Tất cả" có thể là hàng nghìn khoản — vẽ dần qua nút "Xem thêm" thay vì vẽ hết 1 lần.
// 31 = 1 tháng đủ ngày, nên mốc mặc định "Tháng này" không bao giờ có nút này.
const DAY_PAGE = 31

const NO_CARDS: Pick<CreditCard, "id" | "name">[] = []

// Nút mở menu chọn mốc thời gian và nút "Nhãn" trên thanh lọc: viền như nút outline, cỡ nhỏ.
const FILTER_BUTTON = buttonVariants({ variant: "outline", size: "sm" })

// Chip bật/tắt 1 nhãn trong hộp "Nhãn" — cùng dáng chip chọn nhãn ở form ghi khoản chi (TagPicker).
const TAG_CHIP =
  "inline-flex min-h-[var(--ob-hit-min)] items-center gap-[9px] rounded-[var(--ob-radius-pill)] border-[1.5px] px-[15px] py-[9px] text-[13px] font-semibold"

interface ExpenseListCardProps {
  // MỌI khoản chi, không chỉ tháng này — thẻ tự lọc theo mốc thời gian (mặc định "Tháng này").
  expenses: Expense[]
  // Tháng đang chạy (YYYY-MM): các mốc thời gian tính theo tháng này; chỉ khoản của tháng này có nút Sửa/Xoá; ngày khác
  // năm của tháng này thì ghi kèm năm.
  currentMonth: string
  // Các lần tất toán bấm trong tháng — chỉ để vẽ khối "Chốt sổ" ở đầu danh sách, KHÔNG phải khoản chi:
  // không đi qua groupExpensesByDay nên không vào tổng ngày, "· N khoản" hay các biểu đồ.
  settlements?: SettlementListItem[]
  // Các lần tặng và bán vàng/bạc trong tháng — khối "Vàng/bạc tháng này" ngay dưới khối "Chốt sổ", cũng
  // KHÔNG phải khoản chi.
  metalMoves?: MetalMonthItem[]
  // Thẻ đang có ở trang Tài chính: dòng thẻ của khoản chi gắn thẻ (và ô tìm, file CSV) hiện tên HIỆN TẠI của thẻ theo
  // id; id không còn thẻ nào thì "Thẻ đã xoá".
  cards?: Pick<CreditCard, "id" | "name">[]
  // Nhận đúng khoản chi đang hiện trong hộp xác nhận — hook so với bản đang lưu trước khi xoá.
  onRemove: (expense: Expense) => void
  onEdit: (expense: Expense) => void
}

function ExpenseListCard({
  expenses,
  currentMonth,
  settlements = [],
  metalMoves = [],
  cards = NO_CARDS,
  onRemove,
  onEdit,
}: ExpenseListCardProps) {
  const { hidden } = useMoneyVisibility()
  // Bộ lọc chỉ sống trong thẻ: mở lại trang là về "Tháng này", không lưu đi đâu.
  const [filter, setFilter] = useState<ExpenseFilter>(DEFAULT_EXPENSE_FILTER)
  const filtered = !isDefaultFilter(filter)
  const matched = filterExpenses(expenses, filter, currentMonth, cards)
  const days = groupExpensesByDay(matched)
  const [visibleDays, setVisibleDays] = useState(DAY_PAGE)
  const shownDays = days.slice(0, visibleDays)
  const currentYear = currentMonth.slice(0, 4)
  const listsPastMonths = matched.some((e) => monthKeyFromDayKey(e.dayKey) !== currentMonth)
  // Cùng cách tính với tổng ngày: khoản quẹt thẻ là 1 khoản nhưng tính 0 vào "đã chi".
  const matchedSpent = matched.reduce((sum, e) => sum + countedAmount(e), 0)
  // Chưa từng ghi khoản chi nào thì thanh lọc không có gì để lọc — thẻ y như trước. Vẫn hiện khi đang lọc để còn
  // "Xoá lọc" nếu khoản cuối cùng vừa bị xoá ở tab khác.
  const showFilterBar = expenses.length > 0 || filtered
  const tagChips = tagOptions(expenses, filter.range, currentMonth, filter.tags)
  // Đang lọc theo chữ hay nhãn thì mở sẵn mọi ngày — khoản khớp nằm ngay trong ngày, không phải bấm mở từng ngày.
  // Chỉ đổi mốc thời gian thì như mặc định: chỉ ngày mới nhất mở, các ngày khác là 1 dòng tổng gọn.
  const openAllDays = filtersByContent(filter)
  // Như mọi nút xoá ở trang Tài chính: thùng rác chỉ mở hộp xác nhận. Giữ bản chụp khoản chi lúc bấm; khoản đó
  // không còn y nguyên trên danh sách hiện tại (tab khác vừa xoá, sửa, hay 1 khoản mới lấy lại id) thì hộp tự đóng.
  const [deletingSnapshot, setDeletingSnapshot] = useState<Expense | null>(null)
  const deleting = deletingSnapshot && expenses.some((e) => sameExpense(e, deletingSnapshot)) ? deletingSnapshot : null
  // Thẻ đã xoá thì xoá khoản chi không đụng nợ thẻ nào (xem syncCardDebt) — hộp xác nhận không hứa đổi nợ.
  const deletingCard = deleting?.card ? linkedCard(deleting.card, cards) : undefined
  // Keyed by dayKey (not index) so a day keeps its open/closed state when a newer day is added above it.
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({})

  // Đổi bộ lọc là ra 1 danh sách khác: về lại trang đầu, bỏ các ngày đã tự đóng/mở của danh sách cũ.
  function changeFilter(next: ExpenseFilter) {
    setFilter(next)
    setVisibleDays(DAY_PAGE)
    setOpenDays({})
  }

  function toggleTag(label: string) {
    const tags = filter.tags.includes(label) ? filter.tags.filter((t) => t !== label) : [...filter.tags, label]
    changeFilter({ ...filter, tags })
  }

  // Xuất đúng các khoản đang khớp bộ lọc — cả các ngày chưa vẽ vì "Xem thêm". Số tiền thật kể cả khi đang bật "Ẩn số
  // tiền", như file JSON sao lưu ở Cài đặt: file là để mở ở nơi khác, che số thì file vô dụng.
  function exportCsv() {
    try {
      const blob = new Blob([buildExpenseCsv(matched, cards)], { type: "text/csv;charset=utf-8" })
      downloadBlob(expenseCsvFileName(filter, currentMonth, dayKey()), blob)
      toast.success(`Đã xuất ${matched.length} khoản chi`)
    } catch {
      toast.error("Không xuất được file CSV. Vui lòng thử lại.")
    }
  }

  return (
    <Card label={rangeTitle(filter.range)} className="min-w-0 w-full">
      {showFilterBar ? (
        // Thẻ hẹp (điện thoại): ô tìm 1 hàng, các nút lọc 1 hàng bên dưới; thẻ rộng từ 576px: chung 1 hàng.
        <div className="flex flex-col gap-2 @xl:flex-row @xl:items-center">
          <Field
            type="search"
            aria-label="Tìm khoản chi"
            placeholder="Tìm theo ghi chú, nhãn, thẻ"
            prefix={<Search size={16} aria-hidden />}
            value={filter.query}
            onChange={(e) => changeFilter({ ...filter, query: e.target.value })}
            className="min-w-0 @xl:flex-1"
          />
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`Khoảng thời gian: ${rangeLabel(filter.range)}`}
                className={FILTER_BUTTON}
              >
                <CalendarRange size={15} aria-hidden />
                {rangeLabel(filter.range)}
                <ChevronDown size={15} aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuRadioGroup
                  value={filter.range}
                  onValueChange={(range: ExpenseRange) => changeFilter({ ...filter, range })}
                >
                  <DropdownMenuLabel>Khoảng thời gian</DropdownMenuLabel>
                  {EXPENSE_RANGES.map((range) => (
                    <DropdownMenuRadioItem key={range} value={range} closeOnClick>
                      {rangeLabel(range)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {/* Chip nhãn nằm trong hộp bật ra thay vì 1 hàng luôn hiện: mỗi tháng có thể hơn chục nhãn, hàng chip
                sẽ đẩy danh sách xuống. Hộp không tự đóng khi bấm chip — chọn được nhiều nhãn liền. */}
            <Popover>
              <PopoverTrigger className={FILTER_BUTTON}>
                <Tags size={15} aria-hidden />
                {filter.tags.length > 0 ? `Nhãn (${filter.tags.length})` : "Nhãn"}
              </PopoverTrigger>
              <PopoverContent align="start">
                {tagChips.length > 0 ? (
                  <div role="group" aria-label="Lọc theo nhãn" className="flex flex-wrap gap-2">
                    {tagChips.map((chip) => {
                      const picked = filter.tags.includes(chip.label)
                      return (
                        <button
                          key={chip.label}
                          type="button"
                          aria-pressed={picked}
                          onClick={() => toggleTag(chip.label)}
                          className={cn(
                            TAG_CHIP,
                            picked
                              ? "border-[var(--ob-color-action)] bg-[var(--ob-color-action-soft)] text-[var(--ob-color-action-strong)]"
                              : "border-[var(--ob-color-border)] text-[var(--ob-color-text-muted)]"
                          )}
                        >
                          <span aria-hidden className="text-base leading-none">
                            {chip.emoji}
                          </span>
                          {chip.label}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-[13px] text-[var(--ob-color-text-subtle)]">
                    Chưa có khoản chi nào trong khoảng thời gian này.
                  </p>
                )}
              </PopoverContent>
            </Popover>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              disabled={matched.length === 0}
              onClick={exportCsv}
              className="ml-auto"
            >
              <Download size={15} aria-hidden />
              Xuất CSV
            </Button>
          </div>
        </div>
      ) : null}
      {filtered ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {/* Số khoản đậm, tổng tiền đỏ đậm + đậm: 2 con số cần đọc nhanh nổi lên trên phần chữ nối. */}
          <p data-testid="expense-filter-result" className="text-[13px] text-[var(--ob-color-text-muted)]">
            <strong data-testid="expense-filter-count" className="font-bold text-[var(--ob-color-text)]">
              {matched.length}
            </strong>{" "}
            khoản · đã chi{" "}
            <strong data-testid="expense-filter-spent" className="font-bold text-[var(--ob-color-expense-strong)]">
              {formatMoney(matchedSpent, hidden)}
            </strong>
          </p>
          <Button variant="secondary" size="sm" type="button" onClick={() => changeFilter(DEFAULT_EXPENSE_FILTER)}>
            Xoá lọc
          </Button>
        </div>
      ) : null}
      {/* Khoản chi luôn ghi vào hôm nay và tháng đã qua chỉ còn đổi được qua tất toán (xem unsettledPastMonths): sửa
          hay xoá 1 khoản cũ sẽ làm lệch tháng đã tất toán và đổi nợ thẻ của 1 lần quẹt đã cũ. */}
      {listsPastMonths ? (
        <p className="mt-1 text-[12.5px] text-[var(--ob-color-text-subtle)]">
          Khoản chi của các tháng đã qua chỉ để xem, không sửa hay xoá được.
        </p>
      ) : null}
      <div>
        {/* "Chốt sổ" và "Vàng/bạc tháng này" thuộc riêng tháng này, không phải khoản chi: đang lọc thì ẩn để danh
            sách chỉ còn đúng các khoản khớp bộ lọc. */}
        {filtered ? null : (
          <>
            <ClosingBlock settlements={settlements} />
            <MetalMonthBlock items={metalMoves} />
          </>
        )}
        {shownDays.map((day, dayIdx) => {
          const tone = DAY_TONES[dayIdx % DAY_TONES.length]
          const expanded = openDays[day.dayKey] ?? (openAllDays || dayIdx === 0)
          const editable = monthKeyFromDayKey(day.dayKey) === currentMonth

          return (
            <div key={day.dayKey}>
              <button
                type="button"
                data-testid="expense-day-header"
                aria-expanded={expanded}
                onClick={() => setOpenDays((prev) => ({ ...prev, [day.dayKey]: !expanded }))}
                className={cn(
                  "mt-3 flex w-full items-center justify-between gap-3 rounded-t-[var(--ob-radius-sm)] px-2 py-[7px] text-left text-[12.5px] font-semibold text-[var(--ob-color-text-subtle)] transition-[border-radius] duration-[var(--ob-dur-slow)] ease-[var(--ob-ease-out)] motion-reduce:transition-none",
                  !expanded && "rounded-b-[var(--ob-radius-sm)]",
                  tone.headerBg
                )}
              >
                <span className="flex items-center gap-[6px]">
                  <ChevronDown
                    size={15}
                    aria-hidden
                    className={cn(
                      "flex-none transition-transform duration-[var(--ob-dur-slow)] ease-[var(--ob-ease-out)] motion-reduce:transition-none",
                      expanded && "rotate-180"
                    )}
                  />
                  {/* Năm nay ghi gọn như cũ; ngày của năm khác (mốc "Tất cả") kèm năm cho khỏi lẫn. */}
                  {day.dayKey.slice(0, 4) === currentYear ? formatDayKey(day.dayKey) : formatDayKeyWithYear(day.dayKey)}
                  <span
                    aria-hidden={expanded}
                    className={cn(
                      "font-normal transition-opacity duration-[var(--ob-dur-slow)] ease-[var(--ob-ease-out)] motion-reduce:transition-none",
                      expanded ? "opacity-0" : "opacity-80"
                    )}
                  >
                    · {day.expenses.length} khoản
                  </span>
                </span>
                <span className={cn("[font-family:var(--ob-font-num)] text-sm font-bold", tone.accent)}>
                  {formatMoney(day.total, hidden)}
                </span>
              </button>
              {/* 0fr↔1fr grid rows animate the height without measuring it; inert keeps the hidden rows
                  out of tab order and the accessibility tree while collapsed. */}
              <div
                data-testid="expense-day-rows"
                inert={!expanded}
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-[var(--ob-dur-slow)] ease-[var(--ob-ease-out)] motion-reduce:transition-none",
                  expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                )}
              >
                <div className="min-h-0 overflow-hidden">
                  {day.expenses.map((e, i) => {
                    const isLast = i === day.expenses.length - 1
                    return (
                      <div
                        key={e.id}
                        data-testid="expense-row"
                        className={cn(
                          "flex items-center gap-[14px] px-2 py-[10px]",
                          tone.rowBg,
                          isLast ? "rounded-b-[var(--ob-radius-sm)]" : "border-b border-[var(--ob-color-border)]"
                        )}
                      >
                        <span
                          className="flex size-10 flex-none items-center justify-center rounded-full text-[21px] leading-none"
                          style={{ background: e.tag?.tint ?? "var(--ob-color-surface-sunken)" }}
                        >
                          {e.tag?.emoji ?? UNTAGGED_EMOJI}
                        </span>
                        {/* Nhãn và số tiền chung 1 cột tự xuống dòng: hàng hẹp (điện thoại 320–375px) thì số tiền
                            xuống dưới nhãn, căn phải, và tự ngắt (ở dấu "/" của khoản quẹt, hay giữa số khi
                            vẫn không vừa) thay vì đè lên nhãn hay đẩy nút Sửa/Xoá ra khỏi hàng. */}
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
                          <div className="min-w-0 flex-[1_1_8rem]">
                            <div className="text-sm font-bold">{e.tag?.label ?? UNTAGGED_LABEL}</div>
                            {e.note ? (
                              <div className="mt-0.5 text-[12.5px] text-[var(--ob-color-text-subtle)]">{e.note}</div>
                            ) : null}
                            {e.card ? (
                              <div className="mt-0.5 text-[12.5px] text-[var(--ob-color-text-subtle)]">
                                {cardLinkLabel(e.card, cards)}
                              </div>
                            ) : null}
                          </div>
                          <div className="ml-auto min-w-0 text-right wrap-anywhere [font-family:var(--ob-font-num)] text-sm text-[var(--ob-color-text-muted)]">
                            {e.card?.kind === "swipe" ? (
                              <>
                                {/* "0 ₫ /" cùng màu các số tiền khác (không tính vào chi tiêu tháng); phần đã quẹt sau
                                    dấu "/" tô đỏ màu chi tiêu — chủ repo chọn để nhìn là biết mình đang chi bằng thẻ. */}
                                {`${formatMoney(0, hidden)} / `}
                                <span className="text-[var(--ob-color-expense)]">{formatMoney(e.amount, hidden)}</span>
                              </>
                            ) : (
                              formatMoney(e.amount, hidden)
                            )}
                          </div>
                        </div>
                        {editable ? (
                          <div className="flex flex-none items-center">
                            <ActionTooltip label="Sửa">
                              <button
                                type="button"
                                aria-label={`Sửa khoản chi ${e.tag?.label ?? UNTAGGED_LABEL}`}
                                onClick={() => onEdit(e)}
                                className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-action)]"
                              >
                                <Pencil size={17} />
                              </button>
                            </ActionTooltip>
                            <ActionTooltip label="Xoá">
                              <button
                                type="button"
                                aria-label={`Xoá khoản chi ${e.tag?.label ?? UNTAGGED_LABEL}`}
                                onClick={() => setDeletingSnapshot(e)}
                                className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)]"
                              >
                                <Trash2 size={17} />
                              </button>
                            </ActionTooltip>
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
        {days.length > visibleDays ? (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className="mt-3"
            onClick={() => setVisibleDays((count) => count + DAY_PAGE)}
          >
            {`Xem thêm ${Math.min(DAY_PAGE, days.length - visibleDays)} ngày`}
          </Button>
        ) : null}
        {!matched.length ? (
          <p
            className={cn(
              "text-[13.5px] text-[var(--ob-color-text-subtle)]",
              (showFilterBar || settlements.length > 0 || metalMoves.length > 0) && "mt-3"
            )}
          >
            {filtered ? "Không có khoản chi nào khớp bộ lọc." : "Chưa có khoản chi nào trong tháng này."}
          </p>
        ) : null}
      </div>
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeletingSnapshot(null)}
        title="Xoá khoản chi?"
        description={
          deleting ? (
            <>
              Xoá khoản chi &quot;<strong>{deleting.tag?.label ?? UNTAGGED_LABEL}</strong>&quot;{" "}
              {formatMoney(deleting.amount, hidden)} ({formatDayKey(deleting.dayKey)}) sẽ không thể hoàn tác.
              {deletingCard
                ? ` Nợ thẻ "${deletingCard.name}" sẽ ${deleting.card?.kind === "swipe" ? "giảm" : "tăng"} ${formatMoney(deleting.amount, hidden)}.`
                : null}
            </>
          ) : null
        }
        confirmLabel="Xoá"
        destructive
        onConfirm={() => {
          if (deleting) onRemove(deleting)
        }}
      />
    </Card>
  )
}

export { ExpenseListCard }
