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
  // Khoản chi này được ghi từ khoản định kỳ có id này — để biết mẫu đó "đã ghi" tháng nào. Xoá mẫu thì gỡ trường này.
  recurringId?: number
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

// Mẫu 1 khoản chi lặp lại mỗi tháng (tiền nhà, internet, gói đăng ký…) — KHÔNG phải khoản chi: mỗi tháng người dùng
// bấm "Ghi" mới thành 1 khoản chi hôm nay (mang `recurringId`). Không gắn thẻ tín dụng.
interface RecurringExpense {
  id: number
  name: string
  // Số tiền điền sẵn lúc ghi — sửa được ở từng lần ghi (hoá đơn điện/nước đổi mỗi tháng).
  amount: number
  tag: TagSnapshot | null
  // Ngày hạn trong tháng (1–31); tháng ngắn hơn thì hạn là ngày cuối tháng. Không có thì không bao giờ "Đến hạn".
  dueDay?: number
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
  RecurringExpense,
  Settlement,
  SettlementDirection,
}
