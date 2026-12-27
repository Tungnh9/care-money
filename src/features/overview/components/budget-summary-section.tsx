import { CountMoney } from "@/components/ob/count-money"
import { Card } from "@/components/ui/card"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"

interface BudgetSummarySectionProps {
  salary: number
  // Tổng khoản thu ngoài lương của tháng (thưởng, làm thêm…) — không truyền là 0.
  otherIncome?: number
  spent: number
  remaining: number
}

function BudgetSummarySection({ salary, otherIncome = 0, spent, remaining }: BudgetSummarySectionProps) {
  const { hidden } = useMoneyVisibility()
  // Mốc của thẻ là thu nhập cả tháng = lương + khoản thu khác, cùng mốc với số dư/thiếu (remainingToSettle). Tháng
  // không có khoản thu khác thì đúng bằng lương và chữ vẫn ghi "trên lương" như trước.
  const income = salary + otherIncome
  const isSurplus = remaining >= 0
  const overBudget = income > 0 && spent > income
  // Thanh progress chỉ thể hiện % THU NHẬP đã chi tới giờ (spent/income) — không dùng "remaining" để
  // tính vì remaining đã trừ luôn các khoản tất toán giữa tháng (gửi/rút quỹ), nên spent+remaining
  // chưa chắc bằng income. Số dư/thiếu hiển thị ở delta bên dưới vẫn dùng đúng remaining thật,
  // khớp với hint "dư/thiếu" đã hiện ở SectionHead phía trên card này.
  const headroom = Math.max(0, income - spent)

  return (
    <div className="ob-card-grid flex flex-wrap gap-5">
      <Card label="Chi tiêu tháng này" className="min-w-0 w-full">
        <CountMoney value={spent} />
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px]">
          <span
            className="font-bold"
            style={{ color: isSurplus ? "var(--ob-color-income)" : "var(--ob-color-expense)" }}
          >
            {isSurplus ? "▲" : "▼"} {formatMoney(Math.abs(remaining), hidden)}
          </span>
          <span className="text-[var(--ob-color-text-subtle)]">
            trên {otherIncome > 0 ? "thu nhập" : "lương"} {formatMoney(income, hidden)}
          </span>
        </p>
        <div className="mt-5 flex h-2 gap-1.5 overflow-hidden rounded-[var(--ob-radius-pill)]">
          {income <= 0 ? (
            <span className="flex-1" style={{ background: "var(--ob-color-border)" }} />
          ) : overBudget ? (
            <span data-testid="segment-spent" className="flex-1" style={{ background: "var(--ob-color-expense)" }} />
          ) : (
            <>
              <span data-testid="segment-spent" style={{ flex: spent, background: "var(--ob-color-expense)" }} />
              <span data-testid="segment-headroom" style={{ flex: headroom, background: "var(--ob-color-income)" }} />
            </>
          )}
        </div>
        {income > 0 ? (
          <div className="mt-2.5 flex flex-wrap gap-3.5 text-xs text-[var(--ob-color-text-subtle)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: "var(--ob-color-expense)" }} />
              Đã chi
            </span>
            {!overBudget ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: "var(--ob-color-income)" }} />
                Còn lại
              </span>
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  )
}

export { BudgetSummarySection }
