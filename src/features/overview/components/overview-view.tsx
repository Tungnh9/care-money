"use client"

import { useEffect } from "react"

import { goldReferencePricePerPhan, summarizeFinance } from "@/lib/finance/finance-calculations"
import { useFinance } from "@/lib/finance/use-finance"
import { getGoals } from "@/lib/goals/get-goals"
import { useCarGoalFund } from "@/lib/goals/use-car-goal-fund"
import { useJournal } from "@/lib/journal/use-journal"
import { useBudget } from "@/lib/budget/use-budget"
import {
  otherIncomeForMonth,
  remainingToSettle,
  salaryForMonth,
  totalExpensesForMonth,
} from "@/lib/budget/budget-calculations"
import { useStudy } from "@/lib/study/use-study"
import { ensureReviewStates, getTodayQueue } from "@/lib/study/srs-calculations"
import type { GrammarEntry, VocabEntry } from "@/lib/study/types"
import { useSettings } from "@/lib/settings/use-settings"
import { useWork } from "@/lib/work/use-work"
import { Snake } from "@/components/ob/snake"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { dayKey, longDate, monthKey } from "@/lib/date"
import { formatMoney } from "@/lib/format"
import { useNetWorthHistory } from "@/lib/net-worth/use-net-worth-history"
import {
  detectMoodSpendingCorrelation,
  detectSpendingAnomaly,
  detectTagAnomaly,
  forecastSavingsGoal,
  type Insight,
} from "../insights-calculations"
import { splitGreeting } from "@/lib/settings/greeting"
import { BackupReminderCard } from "./backup-reminder-card"
import { BudgetSummarySection } from "./budget-summary-section"
import { FinanceSummarySection } from "./finance-summary-section"
import { GoalsSummarySection } from "./goals-summary-section"
import { InsightsSection } from "./insights-section"
import { JournalSummarySection } from "./journal-summary-section"
import { SectionHead } from "./section-head"
import { StudySummarySection } from "./study-summary-section"
import { WorkSummarySection } from "./work-summary-section"

interface OverviewViewProps {
  vocab: VocabEntry[]
  grammar: GrammarEntry[]
}

function OverviewView({ vocab, grammar }: OverviewViewProps) {
  const { hidden } = useMoneyVisibility()
  const { settings, dismissInsight } = useSettings()
  const {
    savings,
    cards,
    gold,
    goldStores,
    goldGifts,
    goldSales,
    silver,
    silverStores,
    silverGifts,
    silverSales,
    invests,
    hydrated: financeHydrated,
  } = useFinance()
  const { entries } = useJournal()
  const { salaries, expenses, settlements, incomes } = useBudget()
  const { tasks, toggleTask, learned, wordReviews } = useStudy()
  const { fundName } = useCarGoalFund()
  const { tasks: workTasks, toggleTask: toggleWorkTask } = useWork()

  function enabled(key: string): boolean {
    return settings.modules.find((m) => m.key === key)?.on ?? true
  }

  const summary = summarizeFinance({
    savings,
    cards,
    gold,
    goldStores,
    goldGifts,
    goldSales,
    silver,
    silverStores,
    silverGifts,
    silverSales,
    invests,
  })

  const currentMonth = monthKey()
  const monthSalary = salaryForMonth(salaries, currentMonth)
  const monthOtherIncome = otherIncomeForMonth(incomes, currentMonth)
  const monthSpent = totalExpensesForMonth(expenses, currentMonth)
  const monthRemaining = remainingToSettle(salaries, expenses, settlements, incomes, currentMonth)

  // Đúng với cách trang Học tập tính "từ cần ôn" — không dùng pickDaily/learnedToday nữa, vì
  // 2 trang phải khớp cùng 1 khái niệm "hôm nay cần ôn từ nào" thay vì mỗi nơi tính 1 kiểu.
  const studyQueue = getTodayQueue(ensureReviewStates(wordReviews, vocab, learned, dayKey()), vocab, dayKey())

  const goldPricePerPhan = goldReferencePricePerPhan(summary, goldStores)
  const { goals, avg: avgGoal } = getGoals(
    {
      savingsTotal: summary.savingsTotal,
      goldPhan: summary.goldPhan,
      goldPricePerPhan,
      savings,
      carFundName: fundName,
    },
    hidden
  )

  const { history: netWorthHistory, recordSnapshot } = useNetWorthHistory()

  useEffect(() => {
    // Chờ useFinance hydrate xong thật sự — nếu không, lượt effect ĐẦU TIÊN (chạy cùng lượt với
    // effect hydrate của useFinance, trước khi nó kịp set dữ liệu thật) sẽ ghi snapshot hôm nay
    // với net/savingsTotal = 0 (giá trị mặc định), rồi tự sửa lại ở lượt effect kế tiếp — mỗi lần
    // sửa lại đều gọi setStoredNetWorthHistory (ghi localStorage + notifyDataChanged), nghĩa là
    // MỞ trang Tổng quan thôi cũng vô tình lên lịch đồng bộ cloud dù người dùng không đổi gì.
    if (!financeHydrated) return
    recordSnapshot(summary.net, summary.savingsTotal)
  }, [financeHydrated, recordSnapshot, summary.net, summary.savingsTotal])

  const today = dayKey()
  const savingsGoal = goals.find((g) => g.key === "savings")
  const insights: Insight[] = [
    enabled("chitieu") ? detectSpendingAnomaly(expenses, currentMonth, today) : null,
    enabled("chitieu") ? detectTagAnomaly(expenses, currentMonth, today) : null,
    enabled("chitieu") && enabled("nhatky") && enabled("tamtrang")
      ? detectMoodSpendingCorrelation(expenses, entries, today)
      : null,
    enabled("muctieu") && savingsGoal ? forecastSavingsGoal(netWorthHistory, savingsGoal.target, today) : null,
  ]
    .filter((i): i is Insight => i !== null)
    .filter((i) => !settings.dismissedInsights.includes(i.id))

  const greeting = splitGreeting(settings.profile.greeting, settings.profile.displayName)

  return (
    <div>
      <div className="mb-5 flex items-center gap-[14px]">
        <Snake pose="wave" size={56} />
        <div>
          <h1 className="mb-1 [font:var(--ob-text-h2)] tracking-[var(--ob-track-heading)]">
            {greeting.prefix}
            {greeting.name ? (
              <>
                , <span className="ob-hi">{greeting.name}</span>
              </>
            ) : null}
          </h1>
          <p className="text-sm text-[var(--ob-color-text-subtle)]">{longDate()}</p>
        </div>
      </div>

      <BackupReminderCard />

      <InsightsSection insights={insights} onDismiss={dismissInsight} />

      {enabled("taichinh") ? (
        <>
          <SectionHead
            icon="wallet"
            title="Tài chính"
            hint={`tài sản ròng ${formatMoney(summary.net, hidden)}`}
            href="/finance"
          />
          <FinanceSummarySection savings={savings} cards={cards} invests={invests} summary={summary} />
        </>
      ) : null}

      {enabled("chitieu") ? (
        <>
          <SectionHead
            icon="card"
            title="Chi tiêu"
            hint={
              monthRemaining >= 0
                ? `dư ${formatMoney(monthRemaining, hidden)}`
                : `thiếu ${formatMoney(Math.abs(monthRemaining), hidden)}`
            }
            href="/budget"
          />
          <BudgetSummarySection
            salary={monthSalary}
            otherIncome={monthOtherIncome}
            spent={monthSpent}
            remaining={monthRemaining}
          />
        </>
      ) : null}

      {enabled("nhatky") ? (
        <>
          <SectionHead
            icon="book"
            title="Nhật ký"
            hint={entries.length ? `${entries.length} bài đã viết` : "chưa có bài nào"}
            href="/journal"
          />
          <JournalSummarySection entries={entries} />
        </>
      ) : null}

      {enabled("hoctap") ? (
        <>
          <SectionHead
            icon="cap"
            title="Học tập"
            hint={`${studyQueue.reviews.length} từ cần ôn · ${studyQueue.fresh.length} từ mới`}
            href="/study"
          />
          <StudySummarySection
            vocab={vocab}
            grammar={grammar}
            tasks={tasks}
            onToggleTask={toggleTask}
            learned={learned}
            dueWords={[...studyQueue.reviews, ...studyQueue.fresh]}
          />
        </>
      ) : null}

      {enabled("lamviec") ? (
        <>
          <SectionHead icon="check" title="Làm việc" href="/work" />
          <WorkSummarySection tasks={workTasks} today={today} onToggleTask={toggleWorkTask} />
        </>
      ) : null}

      {enabled("muctieu") ? (
        <>
          <SectionHead icon="target" title="Mục tiêu" hint={`trung bình ${avgGoal}%`} href="/goals" />
          <GoalsSummarySection goals={goals} savings={savings} />
        </>
      ) : null}
    </div>
  )
}

export { OverviewView }
