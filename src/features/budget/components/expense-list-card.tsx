"use client"

import { useState } from "react"
import { CalendarRange, ChevronDown, Pencil, Trash2 } from "lucide-react"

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
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { formatMoney } from "@/lib/format"
import { formatDayKey } from "@/lib/date"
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
import {
  DEFAULT_EXPENSE_FILTER,
  EXPENSE_RANGES,
  filterExpenses,
  isDefaultFilter,
  rangeLabel,
  rangeTitle,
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

// Nút mở menu chọn mốc thời gian (và các nút lọc khác trên thanh lọc): viền như nút outline, cỡ nhỏ.
const FILTER_BUTTON = buttonVariants({ variant: "outline", size: "sm" })

interface ExpenseListCardProps {
  // MỌI khoản chi, không chỉ tháng này — thẻ tự lọc theo mốc thời gian (mặc định "Tháng này").
  expenses: Expense[]
  // Tháng đang chạy (YYYY-MM): các mốc thời gian tính theo tháng này.
  currentMonth: string
  // Các lần tất toán bấm trong tháng — chỉ để vẽ khối "Chốt sổ" ở đầu danh sách, KHÔNG phải khoản chi:
  // không đi qua groupExpensesByDay nên không vào tổng ngày, "· N khoản" hay các biểu đồ.
  settlements?: SettlementListItem[]
  // Các lần tặng và bán vàng/bạc trong tháng — khối "Vàng/bạc tháng này" ngay dưới khối "Chốt sổ", cũng
  // KHÔNG phải khoản chi.
  metalMoves?: MetalMonthItem[]
  // Nhận đúng khoản chi đang hiện trong hộp xác nhận — hook so với bản đang lưu trước khi xoá.
  onRemove: (expense: Expense) => void
  onEdit: (expense: Expense) => void
}

function ExpenseListCard({
  expenses,
  currentMonth,
  settlements = [],
  metalMoves = [],
  onRemove,
  onEdit,
}: ExpenseListCardProps) {
  const { hidden } = useMoneyVisibility()
  // Bộ lọc chỉ sống trong thẻ: mở lại trang là về "Tháng này", không lưu đi đâu.
  const [filter, setFilter] = useState<ExpenseFilter>(DEFAULT_EXPENSE_FILTER)
  const filtered = !isDefaultFilter(filter)
  const matched = filterExpenses(expenses, filter, currentMonth)
  const days = groupExpensesByDay(matched)
  // Cùng cách tính với tổng ngày: khoản quẹt thẻ là 1 khoản nhưng tính 0 vào "đã chi".
  const matchedSpent = matched.reduce((sum, e) => sum + countedAmount(e), 0)
  // Chưa từng ghi khoản chi nào thì thanh lọc không có gì để lọc — thẻ y như trước. Vẫn hiện khi đang lọc để còn
  // "Xoá lọc" nếu khoản cuối cùng vừa bị xoá ở tab khác.
  const showFilterBar = expenses.length > 0 || filtered
  // Như mọi nút xoá ở trang Tài chính: thùng rác chỉ mở hộp xác nhận. Giữ bản chụp khoản chi lúc bấm; khoản đó
  // không còn y nguyên trên danh sách hiện tại (tab khác vừa xoá, sửa, hay 1 khoản mới lấy lại id) thì hộp tự đóng.
  const [deletingSnapshot, setDeletingSnapshot] = useState<Expense | null>(null)
  const deleting = deletingSnapshot && expenses.some((e) => sameExpense(e, deletingSnapshot)) ? deletingSnapshot : null
  // Keyed by dayKey (not index) so a day keeps its open/closed state when a newer day is added above it.
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({})

  // Đổi bộ lọc là ra 1 danh sách khác: bỏ các ngày đã tự đóng/mở của danh sách cũ, về lại mặc định.
  function changeFilter(next: ExpenseFilter) {
    setFilter(next)
    setOpenDays({})
  }

  return (
    <Card label={rangeTitle(filter.range)} className="min-w-0 w-full">
      {showFilterBar ? (
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={`Khoảng thời gian: ${rangeLabel(filter.range)}`} className={FILTER_BUTTON}>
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
        </div>
      ) : null}
      {filtered ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p data-testid="expense-filter-result" className="text-[13px] text-[var(--ob-color-text-muted)]">
            {`${matched.length} khoản · đã chi ${formatMoney(matchedSpent, hidden)}`}
          </p>
          <Button variant="secondary" size="sm" type="button" onClick={() => changeFilter(DEFAULT_EXPENSE_FILTER)}>
            Xoá lọc
          </Button>
        </div>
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
        {days.map((day, dayIdx) => {
          const tone = DAY_TONES[dayIdx % DAY_TONES.length]
          const expanded = openDays[day.dayKey] ?? dayIdx === 0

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
                  {formatDayKey(day.dayKey)}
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
                                {e.card.cardName === null ? "Thẻ đã xoá" : `Thẻ ${e.card.cardName}`}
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
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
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
              {deleting.card && deleting.card.cardName !== null
                ? ` Nợ thẻ "${deleting.card.cardName}" sẽ ${deleting.card.kind === "swipe" ? "giảm" : "tăng"} ${formatMoney(deleting.amount, hidden)}.`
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
