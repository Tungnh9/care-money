"use client"

import { useEffect, useId, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { useFinance } from "@/lib/finance/use-finance"
import { useSettings } from "@/lib/settings/use-settings"
import { formatMoney } from "@/lib/format"
import { dayKey, formatMonthKey, monthKey, monthKeyFromDayKey, monthsFrom, shiftMonth } from "@/lib/date"
import { useBudget } from "@/lib/budget/use-budget"
import { CARD_SWIPE_TAG_EMOJI, CARD_SWIPE_TAG_LABEL } from "@/lib/budget/card-link"
import {
  breakdownByTag,
  recurringStatusForMonth,
  hasSalaryRecord,
  otherIncomeForMonth,
  monthlyTagBreakdown,
  tagChartColors,
  remainingToSettle,
  salaryForMonth,
  settlementsMadeInMonth,
  metalMovesMadeInMonth,
  swipedTotal,
  totalExpensesForMonth,
  unsettledPastMonths,
} from "@/lib/budget/budget-calculations"
import { SalaryCard } from "./salary-card"
import { IncomeCard } from "./income-card"
import { ExpenseEntryForm } from "./expense-entry-form"
import { ExpenseListCard } from "./expense-list-card"
import { EditExpenseModal } from "./edit-expense-modal"
import { TagBreakdownChart } from "./tag-breakdown-chart"
import { MonthlyTagTrendChart } from "./monthly-tag-trend-chart"
import { MonthSpendingSummary } from "./month-spending-summary"
import { SettleMonthModal } from "./settle-month-modal"
import { RecurringExpensesCard } from "./recurring-expenses-card"
import type { Expense } from "@/lib/budget/types"

// Thay câu "Bạn đang dư/thiếu" ở thẻ Tất toán khi tháng này chưa có bản ghi lương (kể cả 0 đ).
const MISSING_SALARY_HINT = "Chưa nhập lương tháng này. Nhập lương (kể cả 0 đ) ở thẻ Lương tháng này rồi mới tất toán."

function BudgetView() {
  const { hidden } = useMoneyVisibility()
  const {
    salaries,
    expenses,
    settlements,
    incomes,
    recurring,
    hydrated,
    setSalary,
    addExpense,
    updateExpense,
    removeExpense,
    confirmSettlement,
    addIncome,
    removeIncome,
    addRecurring,
    updateRecurring,
    removeRecurring,
    recordRecurring,
  } = useBudget()
  const { savings, cards, goldGifts, silverGifts, goldSales, silverSales, hydrated: cardsReady } = useFinance()
  const { settings } = useSettings()
  // null = modal tất toán đang đóng; ngược lại là tháng đang tất toán (tháng này, hoặc 1 tháng đã qua còn lệch).
  const [settleMonth, setSettleMonth] = useState<string | null>(null)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  // Tháng đang xem ở thẻ "Tổng hợp chi tiêu tháng" (chọn ở icon lịch sau tiêu đề, hay bấm 1 cột của biểu đồ 6
  // tháng); null = tháng này.
  const [pickedMonth, setPickedMonth] = useState<string | null>(null)
  const settleCardRef = useRef<HTMLElement>(null)
  const settleButtonRef = useRef<HTMLButtonElement>(null)
  // Tháng (tháng này hoặc tháng cũ) vừa tất toán xong qua hộp thoại, chờ effect bên dưới xem có phải chuyển
  // focus không: ghi ở onConfirm, đọc ở effect.
  const settledMonthRef = useRef<string | null>(null)
  // Nút "Tất toán tháng" khoá vì thiếu lương thì lấy lời nhắc làm mô tả (aria-describedby): trình đọc màn hình
  // đọc được lý do khoá, còn tên nút vẫn đúng là "Tất toán tháng".
  const missingSalaryHintId = useId()

  const currentMonth = monthKey()
  // Thẻ "Khoản chi định kỳ": mẫu nào đã ghi tháng này (tính lại từ khoản chi mang recurringId), mẫu nào đã tới hạn.
  const today = dayKey()
  const recurringStatuses = recurringStatusForMonth(recurring, expenses, currentMonth, today)

  const salary = salaryForMonth(salaries, currentMonth)
  // Khoản thu ngoài lương ghi trong tháng này (thưởng, làm thêm…) — cộng với lương thành "thu nhập" ở dòng tóm tắt
  // dưới tiêu đề; số còn phải tất toán đã tự tính cả phần này (remainingToSettle).
  const monthIncomes = incomes.filter((i) => monthKeyFromDayKey(i.dayKey) === currentMonth)
  const otherIncome = otherIncomeForMonth(incomes, currentMonth)
  const totalIncome = salary + otherIncome
  // "đã chi" là tổng khoản chi của tháng — KHÔNG suy ra từ salary - remaining: remaining đã trừ cả
  // các lần tất toán (gửi/rút quỹ), nên cách đó cộng tiền gửi quỹ vào "đã chi". Cùng công thức với
  // thẻ "Chi tiêu tháng này" ở Tổng quan.
  const spent = totalExpensesForMonth(expenses, currentMonth)
  // Khối "Chốt sổ" chỉ để xem lại: tính riêng, KHÔNG gộp vào `expenses` của danh sách khoản chi — gộp vào thì lần
  // tất toán thành 1 dòng chi trong nhóm ngày, bị cộng vào tổng ngày và "· N khoản", bị lọc/tìm và xuất CSV như 1
  // khoản chi. Lọc theo ngày BẤM chứ không theo tháng được tất toán — xem settlementsMadeInMonth.
  const monthSettlements = settlementsMadeInMonth(
    settlements,
    currentMonth,
    savings.map((f) => f.name)
  )
  // Lần tặng và bán vàng/bạc trong tháng: chỉ để xem (khối "Vàng/bạc tháng này"), không phải khoản chi — tiền
  // mua đã tính lúc mua, tiền bán đã vào sổ tiết kiệm, nên không vào danh sách khoản chi, "đã chi" hay số còn
  // phải tất toán.
  const monthMetalMoves = metalMovesMadeInMonth({ goldGifts, silverGifts, goldSales, silverSales }, currentMonth)
  const remaining = remainingToSettle(salaries, expenses, settlements, incomes, currentMonth)
  const tagBreakdown = breakdownByTag(expenses, currentMonth)
  const pastUnsettled = unsettledPastMonths(salaries, expenses, settlements, incomes, currentMonth)
  const settleTarget = settleMonth ?? currentMonth
  const settleRemaining = remainingToSettle(salaries, expenses, settlements, incomes, settleTarget)
  const salaryRecorded = hasSalaryRecord(salaries, currentMonth)
  // Khoá nút khi không còn gì để tất toán, hoặc khi tháng này chưa có bản ghi lương: salary mặc định 0 nên
  // "Bạn đang thiếu" sẽ đúng bằng cả số đã chi, và tất toán sẽ rút từ quỹ cả tháng chi tiêu. Khoản thu ngoài
  // lương không mở khoá nút — tháng vẫn phải có bản ghi lương (kể cả 0 đ), như danh sách tháng cũ còn lệch.
  const settleDisabled = remaining === 0 || !salaryRecorded
  // Chỉ nhắc khi đã đọc xong storage: trước đó salaries là mặc định rỗng, "chưa có lương" chỉ là chưa đọc xong.
  const showMissingSalaryHint = hydrated && !salaryRecorded

  // Modal chỉ biết trả focus về đúng nút đã mở nó, mà sau khi tất toán đủ thì nút đó không dùng được nữa:
  // nút của tháng cũ bị gỡ khỏi danh sách, còn nút "Tất toán tháng" của tháng này tự khoá vì không còn gì để
  // tất toán. focus() lên phần tử đã gỡ hay đã khoá không làm gì, nên focus rơi xuống <body>. Effect này chạy
  // sau mỗi lần render: thấy nút mở hộp thoại không còn dùng được thì chuyển focus tới nút của tháng cũ đầu
  // tiên còn lại, hết tháng cũ thì tới nút "Tất toán tháng" nếu bấm được, không thì tới chính thẻ Tất toán
  // (tabIndex=-1). Tất toán một phần thì nút vẫn ở đó, vẫn bấm được và Modal tự trả focus về nó — chỉ xoá ghi nhớ.
  useEffect(() => {
    const settledMonth = settledMonthRef.current
    if (settledMonth === null) return
    settledMonthRef.current = null
    const openerStillUsable =
      settledMonth === currentMonth ? !settleDisabled : pastUnsettled.some((past) => past.month === settledMonth)
    if (openerStillUsable) return

    const target =
      settleCardRef.current?.querySelector<HTMLElement>("[data-settle-month]") ??
      (settleDisabled ? null : settleButtonRef.current) ??
      settleCardRef.current
    target?.focus()
  })

  // "Xu hướng chi tiêu" nhìn về 6 tháng gần nhất TÍNH ĐẾN tháng hiện tại (bao gồm cả tháng này), chia theo nhãn.
  const trendMonths = monthsFrom(shiftMonth(currentMonth, -5), 6)
  const tagTrend = monthlyTagBreakdown(expenses, trendMonths)
  // Thẻ "Tổng hợp chi tiêu tháng" chọn được mọi tháng từ tháng có khoản chi sớm nhất tới tháng này (chưa có khoản chi
  // nào thì chỉ tháng này) — không giới hạn trong 6 tháng của biểu đồ.
  const summaryMonth = pickedMonth !== null && pickedMonth <= currentMonth ? pickedMonth : currentMonth
  const spendingMonths = new Set(expenses.map((e) => monthKeyFromDayKey(e.dayKey)))
  const firstExpenseMonth = [...spendingMonths].reduce((first, month) => (month < first ? month : first), currentMonth)
  const summaryEntries = breakdownByTag(expenses, summaryMonth)
  // 1 bảng màu cho donut, chart 6 tháng và thẻ tổng hợp, theo vị trí nhãn trong Cài đặt — cùng 1 nhãn luôn cùng 1
  // màu dù mỗi nơi xếp nhãn theo 1 thứ tự khác nhau.
  const tagColors = tagChartColors(
    [...tagTrend.map((s) => s.label), ...tagBreakdown.map((e) => e.label), ...summaryEntries.map((e) => e.label)],
    settings.tags
  )

  const swiped = {
    label: CARD_SWIPE_TAG_LABEL,
    emoji: settings.tags.find((t) => t.label === CARD_SWIPE_TAG_LABEL)?.emoji ?? CARD_SWIPE_TAG_EMOJI,
    total: swipedTotal(expenses, [summaryMonth]),
  }

  return (
    <div>
      <h1 className="mb-1 [font:var(--ob-text-h2)] tracking-[var(--ob-track-heading)]">Chi tiêu</h1>
      <p className="mb-5 text-sm text-[var(--ob-color-text-subtle)]">
        {otherIncome > 0 ? "Thu nhập" : "Lương"} {formatMoney(totalIncome, hidden)} · đã chi{" "}
        {/* Số đã chi tách màu khỏi số thu nhập cùng dòng: còn trong mức thu nhập (lương + khoản thu khác) thì xanh, chi
            vượt thì đỏ (chi đúng bằng vẫn là chưa vượt). Tháng chưa có khoản thu khác thì vẫn ghi "Lương" như trước. */}
        <span
          className="font-semibold"
          style={{ color: spent > totalIncome ? "var(--ob-color-expense)" : "var(--ob-color-income)" }}
        >
          {formatMoney(spent, hidden)}
        </span>{" "}
        tháng này
      </p>
      <div className="ob-card-grid flex flex-col gap-5">
        {/* Các thẻ xếp thành cặp gần cao bằng nhau: Lương | Tất toán, Thu nhập khác | Khoản chi định kỳ, Ghi khoản chi |
            Chi theo nhãn. Chỉ thẻ Lương (con đầu) không giãn theo hàng: thẻ Tất toán dài ra theo số tháng cũ thì thẻ
            Lương vẫn gọn, còn lúc thẻ Tất toán ngắn hơn thì nó giãn ra, 2 thẻ cao bằng nhau. */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 [&>:first-child]:self-start">
          <SalaryCard month={currentMonth} salary={salary} recorded={salaryRecorded} onSave={setSalary} />

          <Card
            ref={settleCardRef}
            tabIndex={-1}
            aria-label="Tất toán tháng"
            label="Tất toán tháng"
            className="min-w-0"
          >
            <p className="mb-[14px] text-[13.5px] leading-[1.55] text-[var(--ob-color-text-muted)]">
              {showMissingSalaryHint ? (
                <span id={missingSalaryHintId}>{MISSING_SALARY_HINT}</span>
              ) : (
                <>
                  {remaining >= 0 ? "Bạn đang dư " : "Bạn đang thiếu "}
                  <span
                    className="font-bold"
                    style={{ color: remaining >= 0 ? "var(--ob-color-income)" : "var(--ob-color-expense)" }}
                  >
                    {formatMoney(Math.abs(remaining), hidden)}
                  </span>{" "}
                  tháng này.
                </>
              )}
            </p>
            <Button
              ref={settleButtonRef}
              variant="primary"
              size="sm"
              type="button"
              disabled={settleDisabled}
              aria-describedby={showMissingSalaryHint ? missingSalaryHintId : undefined}
              onClick={() => setSettleMonth(currentMonth)}
            >
              Tất toán tháng
            </Button>

            {pastUnsettled.map((past) => (
              <div key={past.month} className="mt-4 border-t border-[var(--ob-color-border)] pt-[14px]">
                <p className="mb-[10px] text-[13px] leading-[1.55] text-[var(--ob-color-text-muted)]">
                  {formatMonthKey(past.month)} còn {past.remaining > 0 ? "dư" : "thiếu"}{" "}
                  <span
                    className="font-bold"
                    style={{ color: past.remaining > 0 ? "var(--ob-color-income)" : "var(--ob-color-expense)" }}
                  >
                    {formatMoney(Math.abs(past.remaining), hidden)}
                  </span>{" "}
                  chưa tất toán.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  data-settle-month={past.month}
                  onClick={() => setSettleMonth(past.month)}
                >
                  Tất toán {formatMonthKey(past.month).toLowerCase()}
                </Button>
              </div>
            ))}
          </Card>
        </div>

        {/* Tiền vào ngoài lương | tiền ra cố định hằng tháng — 2 danh sách cùng kiểu (nút "Thêm" mở hộp nhập), đứng
            trước ô "Ghi khoản chi" vì mỗi tháng thường ghi các khoản định kỳ trước. */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {/* Khoản thu luôn ghi vào hôm nay, như khoản chi. */}
          <IncomeCard
            incomes={monthIncomes}
            onAdd={(input) => addIncome({ ...input, dayKey: dayKey() })}
            onRemove={removeIncome}
          />
          <RecurringExpensesCard
            statuses={recurringStatuses}
            tags={settings.tags}
            onAdd={addRecurring}
            onUpdate={updateRecurring}
            onRemove={removeRecurring}
            // Như ô "Ghi khoản chi": khoản chi ghi từ mẫu luôn vào hôm nay — lấy ngày lúc bấm, không lúc vẽ trang.
            onRecord={(template, input) => recordRecurring(template, { ...input, dayKey: dayKey() })}
          />
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <ExpenseEntryForm
            tags={settings.tags}
            cards={cards}
            cardsReady={cardsReady}
            onAdd={(input) => addExpense({ ...input, dayKey: dayKey() })}
          />

          <Card label="Chi theo nhãn (tháng này)" className="min-w-0">
            <TagBreakdownChart data={tagBreakdown} colors={tagColors} />
          </Card>
        </div>

        <ExpenseListCard
          expenses={expenses}
          currentMonth={currentMonth}
          settlements={monthSettlements}
          metalMoves={monthMetalMoves}
          onRemove={removeExpense}
          onEdit={setEditingExpense}
        />

        {/* Tiêu đề (kèm icon lịch chọn tháng) do MonthSpendingSummary tự dựng. */}
        <Card className="min-w-0 w-full">
          <MonthSpendingSummary
            month={summaryMonth}
            firstMonth={firstExpenseMonth}
            currentMonth={currentMonth}
            monthsWithSpending={spendingMonths}
            entries={summaryEntries}
            colors={tagColors}
            swiped={swiped}
            onSelectMonth={setPickedMonth}
          />
        </Card>

        <Card label="Xu hướng chi tiêu (6 tháng gần nhất)" className="min-w-0 w-full">
          <MonthlyTagTrendChart
            months={trendMonths}
            series={tagTrend}
            colors={tagColors}
            selectedMonth={summaryMonth}
            onSelectMonth={setPickedMonth}
          />
        </Card>
      </div>

      <SettleMonthModal
        open={settleMonth !== null}
        onOpenChange={(open) => {
          if (!open) setSettleMonth(null)
        }}
        month={settleTarget}
        remaining={settleRemaining}
        savings={savings}
        onConfirm={(fundName, direction, amount) => {
          const settled = confirmSettlement(settleTarget, fundName, direction, amount)
          // Ghi nhớ mọi tháng vừa tất toán, kể cả tháng này: tất toán đủ tháng này thì nút "Tất toán tháng" tự
          // khoá và Modal không trả focus về nó được. Effect ở trên quyết định có phải chuyển focus hay không.
          if (settled) settledMonthRef.current = settleTarget
          return settled
        }}
      />

      <EditExpenseModal
        expense={editingExpense}
        tags={settings.tags}
        cards={cards}
        onOpenChange={(open) => !open && setEditingExpense(null)}
        onSave={updateExpense}
      />
    </div>
  )
}

export { BudgetView }
