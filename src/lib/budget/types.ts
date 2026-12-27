interface TagSnapshot {
  label: string
  emoji: string
  tint: string
}

type CardLinkKind = "swipe" | "payment"

// `cardName` null: thẻ đã bị xoá khỏi trang Tài chính — khoản chi vẫn giữ loại liên kết để tính đúng.
interface CardLink {
  kind: CardLinkKind
  cardName: string | null
}

// Liên kết của 1 khoản chi đang được THÊM: luôn trỏ 1 thẻ đang có. `cardName: null` chỉ xuất hiện trên
// khoản đã lưu, sau khi thẻ bị xoá — thêm mới với null sẽ tính 0 vào chi tiêu mà không cộng nợ thẻ nào.
interface ActiveCardLink extends CardLink {
  cardName: string
}

interface Expense {
  id: number
  dayKey: string
  amount: number
  note?: string
  tag: TagSnapshot | null
  card?: CardLink
}

interface MonthlySalary {
  month: string
  amount: number
}

// Nguồn của 1 khoản thu ngoài lương. Lưu key; nhãn/emoji hiển thị ở INCOME_SOURCES (budget-calculations.ts).
type IncomeSource = "bonus" | "side-job" | "interest" | "gift" | "other"

// 1 khoản thu ngoài lương (thưởng, làm thêm…) — luôn ghi vào hôm nay như khoản chi.
interface Income {
  id: number
  dayKey: string
  amount: number
  source: IncomeSource
  note?: string
}

type SettlementDirection = "deposit" | "withdraw"

interface Settlement {
  id: number
  month: string
  at: string
  direction: SettlementDirection
  amount: number
  fundName: string
  fundAmountBefore: number
  fundAmountAfter: number
  // true: quỹ của lần tất toán đã bị xoá và sau đó có quỹ khác mang lại đúng tên này — lần tất toán không thuộc quỹ
  // mới (như MetalSale.fundRemoved): "Chốt sổ" ghi "(đã xoá)", đổi tên quỹ mới không kéo theo.
  fundRemoved?: boolean
}

export type {
  CardLinkKind,
  CardLink,
  ActiveCardLink,
  TagSnapshot,
  Expense,
  MonthlySalary,
  IncomeSource,
  Income,
  Settlement,
  SettlementDirection,
}
