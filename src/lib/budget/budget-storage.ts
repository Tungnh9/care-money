import { z } from "zod"

import { notifyDataChanged } from "@/lib/data-change-bus"
import { safeArray } from "@/lib/safe-array"
import type { Expense, Income, MonthlySalary, RecurringExpense, Settlement } from "@/lib/budget/types"

interface BudgetState {
  salaries: MonthlySalary[]
  expenses: Expense[]
  settlements: Settlement[]
  incomes: Income[]
  recurring: RecurringExpense[]
}

const BUDGET_STORAGE_KEY = "budget-data"

const DEFAULT_BUDGET_STATE: BudgetState = { salaries: [], expenses: [], settlements: [], incomes: [], recurring: [] }

const tagSnapshotSchema = z.object({
  label: z.string(),
  emoji: z.string(),
  tint: z.string(),
})

const cardLinkSchema = z.object({
  kind: z.enum(["swipe", "payment"]),
  cardName: z.string().nullable(),
})

const expenseSchema: z.ZodType<Expense> = z.object({
  id: z.number(),
  dayKey: z.string(),
  amount: z.number().int().nonnegative(),
  note: z.string().optional(),
  tag: tagSnapshotSchema.nullable(),
  // Liên kết thẻ hỏng thì chỉ mất liên kết, không mất khoản chi (khoản chi là lịch sử tiền thật).
  card: cardLinkSchema.optional().catch(undefined),
  recurringId: z.number().optional().catch(undefined),
})

const monthlySalarySchema: z.ZodType<MonthlySalary> = z.object({
  month: z.string(),
  amount: z.number().int().nonnegative(),
})

const settlementSchema: z.ZodType<Settlement> = z.object({
  id: z.number(),
  month: z.string(),
  at: z.string(),
  direction: z.enum(["deposit", "withdraw"]),
  amount: z.number().int().positive(),
  fundName: z.string(),
  // Số dư sổ có thể lẻ khi nhập từ file (savingsFundSchema.amount là z.number()); bỏ bản ghi thì tháng mở lại, dễ bị tất toán hai lần.
  fundAmountBefore: z.number(),
  fundAmountAfter: z.number(),
  fundRemoved: z.boolean().optional().catch(undefined),
})

// Khoản thu là tiền thật đã nhận: nguồn lạ (bản sao từ 1 bản app mới hơn có thêm nguồn, hay "interest" — nguồn
// "Lãi/cổ tức" đã bỏ) đọc thành "Khác", ghi chú hỏng thì chỉ mất ghi chú — không bỏ cả khoản thu.
const incomeSchema: z.ZodType<Income> = z.object({
  id: z.number(),
  dayKey: z.string(),
  amount: z.number().int().nonnegative(),
  source: z.enum(["bonus", "side-job", "gift", "other"]).catch("other"),
  note: z.string().optional().catch(undefined),
})

// Mẫu khoản chi định kỳ — bản ghi dữ liệu người dùng tự nhập: tên rỗng hay số tiền không phải số nguyên dương thì bỏ
// riêng mẫu đó; hạn hỏng (ngoài 1–31, số lẻ) chỉ mất hạn, không mất cả mẫu.
const recurringExpenseSchema: z.ZodType<RecurringExpense> = z.object({
  id: z.number(),
  name: z.string().refine((name) => name.trim() !== ""),
  amount: z.number().int().positive(),
  tag: tagSnapshotSchema.nullable(),
  dueDay: z.number().int().min(1).max(31).optional().catch(undefined),
})

// expenses/settlements là lịch sử tích luỹ dài hạn — 1 bản ghi hỏng chỉ bị bỏ riêng nó (safeArray),
// không kéo mất cả mảng.
function parseBudgetState(value: unknown): BudgetState {
  const parsed = (value ?? {}) as Record<string, unknown>
  return {
    salaries: safeArray(monthlySalarySchema, parsed.salaries),
    expenses: safeArray(expenseSchema, parsed.expenses),
    settlements: safeArray(settlementSchema, parsed.settlements),
    incomes: safeArray(incomeSchema, parsed.incomes),
    recurring: safeArray(recurringExpenseSchema, parsed.recurring),
  }
}

function getStoredBudget(): BudgetState {
  try {
    const raw = window.localStorage.getItem(BUDGET_STORAGE_KEY)
    if (!raw) return DEFAULT_BUDGET_STATE
    return parseBudgetState(JSON.parse(raw))
  } catch {
    return DEFAULT_BUDGET_STATE
  }
}

function setStoredBudget(state: BudgetState) {
  window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify(state))
  notifyDataChanged()
}

// Settlement chỉ là lịch sử đã đóng băng (fundAmountBefore/After đã lưu đủ) — đổi tên quỹ
// vẫn cascade để lịch sử hiển thị đúng tên hiện tại, nhưng xoá quỹ thì không cần chặn gì
// (khác removeGoldStore) vì không có tính toán sống nào phụ thuộc quỹ còn tồn tại. Lần tất toán đã gắn cờ
// `fundRemoved` là của 1 quỹ đã xoá — giữ nguyên tên; lần còn mang sẵn tên mới là của 1 quỹ đã xoá trùng tên —
// gắn cờ trước khi quỹ đổi tên chiếm tên đó.
function renameFundInSettlements(oldName: string, newName: string) {
  const state = getStoredBudget()
  setStoredBudget({
    ...state,
    settlements: state.settlements.map((s) => {
      if (s.fundRemoved) return s
      if (s.fundName === newName) return { ...s, fundRemoved: true }
      return s.fundName === oldName ? { ...s, fundName: newName } : s
    }),
  })
}

// 1 quỹ mới sắp mang tên `name`: lần tất toán còn mang tên này (chưa gắn cờ) là của 1 quỹ đã xoá — gắn cờ để
// "Chốt sổ" vẫn ghi "(đã xoá)" thay vì gán chúng cho quỹ mới. Chỉ ghi khi có lần cần gắn.
function markFundRemovedInSettlements(name: string) {
  const state = getStoredBudget()
  if (!state.settlements.some((s) => s.fundName === name && !s.fundRemoved)) return
  setStoredBudget({
    ...state,
    settlements: state.settlements.map((s) => (s.fundName === name ? { ...s, fundRemoved: true } : s)),
  })
}

// Khoản chi gắn thẻ lưu TÊN thẻ — trang Tài chính gọi hàm này khi người dùng đổi tên thẻ để các
// khoản quẹt/trả nợ cũ vẫn trỏ đúng thẻ (xoá khoản sau này mới trừ/cộng đúng nợ thẻ tên mới).
function renameCardInExpenses(oldName: string, newName: string) {
  const state = getStoredBudget()
  setStoredBudget({
    ...state,
    expenses: state.expenses.map((e) =>
      e.card?.cardName === oldName ? { ...e, card: { ...e.card, cardName: newName } } : e
    ),
  })
}

// Trang Tài chính gọi khi xoá thẻ. Gỡ liên kết (cardName: null, giữ kind) thay vì xoá khoản chi:
// tiền đã quẹt/trả là lịch sử thật, và một thẻ mới cùng tên tạo sau này không được bị khoản cũ đụng tới.
function detachCardFromExpenses(name: string) {
  const state = getStoredBudget()
  setStoredBudget({
    ...state,
    expenses: state.expenses.map((e) =>
      e.card?.cardName === name ? { ...e, card: { ...e.card, cardName: null } } : e
    ),
  })
}

export {
  BUDGET_STORAGE_KEY,
  DEFAULT_BUDGET_STATE,
  getStoredBudget,
  setStoredBudget,
  parseBudgetState,
  renameFundInSettlements,
  markFundRemovedInSettlements,
  renameCardInExpenses,
  detachCardFromExpenses,
  type BudgetState,
}
