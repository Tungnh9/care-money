import { isMonthKey } from "@/lib/date"
import type { SavingsFund } from "@/lib/finance/types"

// Dòng hạn mục tiêu dưới 1 quỹ: còn kịp thì mỗi tháng cần gửi thêm bao nhiêu, qua hạn mà chưa đạt thì báo quá hạn.
type FundDeadlinePlan =
  { status: "monthly"; perMonth: number; deadline: string } | { status: "overdue"; deadline: string }

function monthIndex(year: number, month: number): number {
  return year * 12 + month - 1
}

// Số còn thiếu (mục tiêu − số dư) chia cho số tháng từ tháng này tới tháng hạn, tính cả 2 đầu (hạn là tháng này → 1
// tháng), làm tròn LÊN tới đồng — gửi đúng số này mỗi tháng thì không thiếu 1 đồng nào. Đã đạt (kể cả mục tiêu 0) hay
// không có hạn → null: thanh tiến độ đã nói đủ.
function fundDeadlinePlan(
  fund: Pick<SavingsFund, "amount" | "target" | "deadline">,
  now: Date = new Date()
): FundDeadlinePlan | null {
  const { deadline } = fund
  if (!deadline || !isMonthKey(deadline) || fund.amount >= fund.target) return null
  const [year, month] = deadline.split("-").map(Number)
  const months = monthIndex(year, month) - monthIndex(now.getFullYear(), now.getMonth() + 1) + 1
  if (months < 1) return { status: "overdue", deadline }
  return { status: "monthly", perMonth: Math.ceil((fund.target - fund.amount) / months), deadline }
}

export { fundDeadlinePlan, type FundDeadlinePlan }
