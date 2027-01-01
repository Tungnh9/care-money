"use client"

import { useCallback, useEffect, useState } from "react"

import { toast } from "sonner"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import {
  applyCardBalanceDelta,
  applySavingsFundDelta,
  getStoredFinance,
  type ApplyCardBalanceDeltaResult,
} from "@/lib/finance/finance-storage"
import type { EntityId } from "@/lib/entity-id"
import { formatMonthKey, monthKeyFromDayKey } from "@/lib/date"
import { formatMoney } from "@/lib/format"
import { nextId } from "@/lib/next-id"
import { useStorageSync } from "@/lib/use-storage-sync"
import {
  BUDGET_STORAGE_KEY,
  DEFAULT_BUDGET_STATE,
  getStoredBudget,
  setStoredBudget,
  type BudgetState,
} from "@/lib/budget/budget-storage"
import { cardDebtDelta } from "@/lib/budget/card-link"
import { recordedFromRecurring, sameExpense, sameIncome, sameRecurring } from "@/lib/budget/budget-calculations"
import type {
  ActiveCardLink,
  CardLink,
  Expense,
  Income,
  IncomeSource,
  RecurringExpense,
  Settlement,
  SettlementDirection,
} from "@/lib/budget/types"

interface AddExpenseInput {
  dayKey: string
  amount: number
  note?: string
  tag: Expense["tag"]
  // Có thì `cardId` là id 1 thẻ đang có ở trang Tài chính — nợ thẻ đó đổi theo khoản chi.
  card?: ActiveCardLink
}

interface UpdateExpenseInput {
  amount: number
  note?: string
  tag: Expense["tag"]
}

// Hộp sửa / hộp xác nhận xoá mở trên 1 bản chụp khoản chi; trong lúc mở, tab khác có thể đã xoá khoản đó (rồi 1
// khoản mới lấy lại đúng id — nextId = id lớn nhất + 1) hoặc sửa nó. Tra theo id rồi so cả nội dung: lệch là từ
// chối, không ghi đè/xoá nhầm (và không đổi nợ thẻ qua liên kết của) 1 khoản người dùng chưa từng thấy.
function findOpenedExpense(expenses: Expense[], opened: Expense): Expense | null {
  const original = expenses.find((e) => e.id === opened.id)
  if (!original) {
    toast.error("Không tìm thấy khoản chi này nữa.")
    return null
  }
  if (!sameExpense(original, opened)) {
    toast.error("Khoản chi này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    return null
  }
  return original
}

// Nội dung 1 khoản định kỳ ở hộp thêm/sửa — id do hook cấp.
type RecurringExpenseInput = Omit<RecurringExpense, "id">

// 1 lần ghi khoản định kỳ thành khoản chi: ngày (hôm nay), số tiền (sửa được — hoá đơn điện/nước đổi mỗi tháng) và
// nhãn đã giải theo Cài đặt lúc bấm.
interface RecordRecurringInput {
  dayKey: string
  amount: number
  tag: Expense["tag"]
}

// Như findOpenedExpense, cho hộp sửa / xác nhận xoá / ghi của 1 khoản định kỳ: tra theo id rồi so cả nội dung, lệch là
// từ chối — không sửa/xoá/ghi theo 1 mẫu người dùng chưa từng thấy (tab khác vừa sửa, hay xoá rồi 1 mẫu mới lấy lại id).
function findOpenedRecurring(recurring: RecurringExpense[], opened: RecurringExpense): RecurringExpense | null {
  const original = recurring.find((r) => r.id === opened.id)
  if (!original) {
    toast.error("Không tìm thấy khoản định kỳ này nữa.")
    return null
  }
  if (!sameRecurring(original, opened)) {
    toast.error("Khoản định kỳ này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    return null
  }
  return original
}

// Chỉ lấy đúng các trường của mẫu, không spread `input`: 1 trường lạ lọt vào sẽ được lưu theo.
function recurringFrom(id: number, input: RecurringExpenseInput): RecurringExpense {
  return { id, name: input.name, amount: input.amount, tag: input.tag, dueDay: input.dueDay }
}

// applySavingsFundDelta ghi thẳng finance-data nên có thể ném (localStorage đầy) — gói lại để
// confirmSettlement luôn tự báo lỗi bằng toast thay vì để lỗi văng ra khỏi click handler.
function applyFundDeltaSafely(
  fundId: EntityId,
  direction: SettlementDirection,
  amount: number
): ReturnType<typeof applySavingsFundDelta> | null {
  try {
    return applySavingsFundDelta(fundId, direction, amount)
  } catch {
    return null
  }
}

// Như applyFundDeltaSafely: applyCardBalanceDelta ghi thẳng finance-data nên có thể ném.
function applyCardDeltaSafely(cardId: EntityId, delta: number): ApplyCardBalanceDeltaResult | null {
  try {
    return applyCardBalanceDelta(cardId, delta)
  } catch {
    return null
  }
}

// Kết quả bước 1 (ghi nợ thẻ) của 1 lần thêm/sửa/xoá khoản chi. "none": không đụng nợ thẻ — khoản
// không gắn thẻ (kể cả khoản "Trả nợ thẻ" cũ), thẻ bị xoá trước khi thẻ có id (cardId null), hoặc số tiền không
// đổi. "card-missing": id không còn thẻ nào — thẻ đã bị xoá (kể cả ở tab khác lúc form đang mở).
type CardDebtStep =
  | { status: "none" }
  | { status: "applied"; cardId: EntityId; cardName: string; delta: number }
  | { status: "card-missing" }
  | { status: "insufficient-debt"; cardName: string; balance: number }
  | { status: "write-failed"; cardName: string }

// `amountChange`: số tiền khoản chi đổi bao nhiêu (thêm: +amount, sửa: mới − cũ, xoá: −amount).
function syncCardDebt(link: CardLink | undefined, amountChange: number): CardDebtStep {
  if (!link || link.cardId === null) return { status: "none" }
  const delta = cardDebtDelta(link.kind, amountChange)
  if (delta === 0) return { status: "none" }

  const { cardId } = link
  // Tên thẻ cho lời báo — đọc tươi như applyCardBalanceDelta, nên là tên hiện tại dù thẻ vừa đổi tên.
  const cardName = getStoredFinance().cards.find((c) => c.id === cardId)?.name
  if (cardName === undefined) return { status: "card-missing" }
  const result = applyCardDeltaSafely(cardId, delta)
  // Số tiền không phải số hữu hạn (invalid-delta) thì không ghi gì vào nợ thẻ — báo như ghi lỗi.
  if (!result || (!result.ok && result.reason === "invalid-delta")) return { status: "write-failed", cardName }
  if (result.ok) return { status: "applied", cardId, cardName, delta }
  if (result.reason === "card-not-found") return { status: "card-missing" }
  return { status: "insufficient-debt", cardName, balance: result.balance }
}

function cardWriteFailedMessage(cardName: string): string {
  return `Không thể cập nhật nợ thẻ "${cardName}". Vui lòng thử lại.`
}

function useBudget() {
  const [state, setState] = useState<BudgetState>(DEFAULT_BUDGET_STATE)
  // false cho tới khi effect mount đọc xong localStorage: trước đó `state` là DEFAULT_BUDGET_STATE nên
  // "chưa có lương" chỉ là chưa đọc, không phải chưa nhập — chỗ nào hiện lời nhắc thì chờ cờ này.
  const [hydrated, setHydrated] = useState(false)
  const { hidden } = useMoneyVisibility()

  useEffect(() => {
    // localStorage không có lúc SSR, chỉ đọc được thật sau khi mount trên client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(getStoredBudget())
    setHydrated(true)
  }, [])

  // Tab khác thêm khoản chi, hay 1 lần tải xuống/nhập file ghi budget-data sau khi trang này đã mở.
  const reload = useCallback(() => setState(getStoredBudget()), [])
  useStorageSync(BUDGET_STORAGE_KEY, reload)

  const persist = useCallback((next: BudgetState) => {
    setStoredBudget(next)
    setState(next)
  }, [])

  // Mọi thao tác ghi dựng từ getStoredBudget() đọc tươi, không từ `state` trong closure — kể cả
  // nextId, để khoản chi mới không trùng id với khoản tab khác vừa thêm.

  const setSalary = useCallback(
    (month: string, amount: number): boolean => {
      const current = getStoredBudget()
      try {
        const exists = current.salaries.some((s) => s.month === month)
        persist({
          ...current,
          salaries: exists
            ? current.salaries.map((s) => (s.month === month ? { ...s, amount } : s))
            : [...current.salaries, { month, amount }],
        })
        toast.success(`Đã lưu lương ${formatMonthKey(month).toLowerCase()}`)
        return true
      } catch {
        toast.error("Không thể lưu lương. Vui lòng thử lại.")
        return false
      }
    },
    [persist]
  )

  // Bước 2 của thêm/sửa/xoá khoản chi: ghi budget-data. Ghi lỗi mà bước 1 đã đổi nợ thẻ thì đảo đúng
  // `delta` vừa áp, để nợ thẻ không lệch với danh sách khoản chi. Trả true khi ghi được.
  const persistExpenses = useCallback(
    (next: BudgetState, step: CardDebtStep, plainErrorMessage: string): boolean => {
      try {
        persist(next)
        return true
      } catch {
        if (step.status !== "applied") {
          toast.error(plainErrorMessage)
          return false
        }
        const reverted = applyCardDeltaSafely(step.cardId, -step.delta)
        toast.error(
          reverted?.ok
            ? `Không thể lưu khoản chi — nợ thẻ "${step.cardName}" vẫn giữ nguyên. Vui lòng thử lại.`
            : `Không thể lưu khoản chi và không trả lại được nợ thẻ "${step.cardName}". Kiểm tra lại dư nợ ở màn Tài chính.`
        )
        return false
      }
    },
    [persist]
  )

  // addExpense/updateExpense/removeExpense trả true khi khoản chi (và nợ thẻ nếu có) đã ghi xong — form
  // chỉ xoá ô nhập, modal chỉ đóng khi true. Mọi nhánh lỗi đã tự báo toast. Thứ tự ghi như
  // confirmSettlement: nợ thẻ trước (applyCardBalanceDelta đọc tươi finance-data), rồi khoản chi.

  const addExpense = useCallback(
    (input: AddExpenseInput): boolean => {
      // Thêm mà không thấy thẻ thì chặn: thẻ có thể vừa bị xoá ở tab khác.
      const step = syncCardDebt(input.card, input.amount)
      if (step.status === "write-failed") {
        toast.error(cardWriteFailedMessage(step.cardName))
        return false
      }
      if (step.status === "card-missing") {
        toast.error("Không tìm thấy thẻ đã chọn — có thể thẻ vừa bị xoá. Vui lòng chọn lại.")
        return false
      }
      if (step.status === "insufficient-debt") {
        toast.error(`Thẻ "${step.cardName}" chỉ còn nợ ${formatMoney(step.balance, hidden)}.`)
        return false
      }

      const current = getStoredBudget()
      const expense: Expense = { ...input, id: nextId(current.expenses) }
      return persistExpenses(
        { ...current, expenses: [expense, ...current.expenses] },
        step,
        "Không thể ghi khoản chi. Vui lòng thử lại."
      )
    },
    [persistExpenses, hidden]
  )

  const updateExpense = useCallback(
    (opened: Expense, input: UpdateExpenseInput): boolean => {
      const current = getStoredBudget()
      const original = findOpenedExpense(current.expenses, opened)
      if (!original) return false
      const step = syncCardDebt(original.card, input.amount - original.amount)
      if (step.status === "write-failed") {
        toast.error(cardWriteFailedMessage(step.cardName))
        return false
      }
      if (step.status === "insufficient-debt") {
        toast.error(`Không thể lưu: thẻ "${step.cardName}" chỉ còn nợ ${formatMoney(step.balance, hidden)}.`)
        return false
      }

      // Khoản đã gắn thẻ giữ nguyên tag và card gốc (đổi nhãn/thẻ = xoá rồi ghi lại). Chỉ lấy đúng các
      // trường của UpdateExpenseInput, không spread `input`: 1 `card` lọt vào sẽ gắn thẻ mà chưa cộng nợ.
      const edited = (e: Expense): Expense => ({
        ...e,
        amount: input.amount,
        note: input.note,
        tag: e.card ? e.tag : input.tag,
      })
      const saved = persistExpenses(
        { ...current, expenses: current.expenses.map((e) => (e.id === original.id ? edited(e) : e)) },
        step,
        "Không thể cập nhật khoản chi. Vui lòng thử lại."
      )
      if (!saved) return false
      // Thẻ không còn ("card-missing"): khoản của 1 thẻ đã xoá — sửa như khoản đã gỡ thẻ, nợ thẻ nào cũng không đổi.
      toast.success("Đã cập nhật khoản chi")
      return true
    },
    [persistExpenses, hidden]
  )

  const removeExpense = useCallback(
    (opened: Expense): boolean => {
      const current = getStoredBudget()
      const original = findOpenedExpense(current.expenses, opened)
      if (!original) return false
      const amount = original.amount
      const step = syncCardDebt(original.card, -amount)
      if (step.status === "write-failed") {
        toast.error(cardWriteFailedMessage(step.cardName))
        return false
      }
      if (step.status === "insufficient-debt") {
        // Xoá chỉ làm nợ giảm khi đó là khoản quẹt, nên chỉ khoản quẹt tới được nhánh này.
        toast.error(
          `Không thể xoá: thẻ "${step.cardName}" chỉ còn nợ ${formatMoney(step.balance, hidden)}, ít hơn khoản quẹt ${formatMoney(amount, hidden)} này.`
        )
        return false
      }

      const saved = persistExpenses(
        { ...current, expenses: current.expenses.filter((e) => e.id !== original.id) },
        step,
        "Không thể xoá khoản chi. Vui lòng thử lại."
      )
      if (!saved) return false
      toast.success("Đã xoá khoản chi")
      return true
    },
    [persistExpenses, hidden]
  )

  // Trả true khi CẢ số dư quỹ lẫn lịch sử tất toán đã ghi xong — SettleMonthModal chỉ đóng khi true.
  // Mọi nhánh lỗi đã tự báo toast.
  const confirmSettlement = useCallback(
    (month: string, fundId: EntityId, direction: SettlementDirection, amount: number): boolean => {
      // Tên quỹ cho lời báo và bản chụp trong lịch sử — đọc tươi như applySavingsFundDelta. Quỹ vừa bị xoá (tab khác)
      // trong lúc hộp tất toán mở thì dừng ở đây.
      const fundName = getStoredFinance().savings.find((f) => f.id === fundId)?.name
      if (fundName === undefined) {
        toast.error("Không tìm thấy quỹ đã chọn — có thể quỹ vừa bị xoá. Vui lòng chọn lại.")
        return false
      }
      const result = applyFundDeltaSafely(fundId, direction, amount)
      if (!result) {
        toast.error(`Không thể cập nhật số dư quỹ "${fundName}". Vui lòng thử lại.`)
        return false
      }
      if (!result.ok) {
        toast.error(
          result.reason === "fund-not-found"
            ? `Không tìm thấy quỹ "${fundName}".`
            : result.reason === "invalid-amount"
              ? "Số tiền tất toán không hợp lệ."
              : `Quỹ "${fundName}" không đủ số dư để rút ${formatMoney(amount, hidden)}.`
        )
        return false
      }

      const current = getStoredBudget()
      try {
        const settlement: Settlement = {
          id: nextId(current.settlements),
          month,
          at: new Date().toISOString(),
          direction,
          amount,
          fundId,
          fundName,
          fundAmountBefore: result.before,
          fundAmountAfter: result.after,
        }
        persist({ ...current, settlements: [...current.settlements, settlement] })
      } catch {
        // Quỹ đã đổi mà lịch sử không ghi được: số còn phải tất toán không đổi, nút vẫn sáng — bấm lại
        // sẽ cộng/trừ quỹ thêm 1 lần nữa. Đảo lại đúng số tiền vừa áp để quỹ về như trước.
        const reverted = applyFundDeltaSafely(fundId, direction === "deposit" ? "withdraw" : "deposit", amount)
        toast.error(
          reverted?.ok
            ? "Không thể ghi lại lịch sử tất toán — số dư quỹ vẫn giữ nguyên. Vui lòng thử lại."
            : `Không thể ghi lại lịch sử tất toán và không trả lại được số dư quỹ "${fundName}". Kiểm tra lại số dư ở màn Tài chính.`
        )
        return false
      }
      toast.success(`Đã tất toán ${formatMonthKey(month).toLowerCase()}`)
      return true
    },
    [persist, hidden]
  )

  // Khoản thu ngoài lương chỉ ghi vào budget-data, không đụng quỹ hay thẻ nào: tiền thu làm tháng dư thêm và tới quỹ
  // qua tất toán. Trả true khi đã ghi — thẻ "Thu nhập khác tháng này" chỉ xoá ô nhập khi true.
  const addIncome = useCallback(
    (input: { dayKey: string; amount: number; source: IncomeSource; note?: string }): boolean => {
      const current = getStoredBudget()
      try {
        const income: Income = { ...input, id: nextId(current.incomes) }
        persist({ ...current, incomes: [income, ...current.incomes] })
      } catch {
        toast.error("Không thể ghi khoản thu. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã ghi khoản thu")
      return true
    },
    [persist]
  )

  // Hộp xác nhận xoá gửi lên đúng khoản thu người dùng đã mở; trong lúc hộp mở, tab khác có thể đã xoá nó (rồi 1 khoản
  // mới lấy lại đúng id). Tra theo id rồi so cả nội dung như findOpenedExpense: lệch là từ chối, không xoá nhầm.
  const removeIncome = useCallback(
    (opened: Income): boolean => {
      const current = getStoredBudget()
      const original = current.incomes.find((i) => i.id === opened.id)
      if (!original) {
        toast.error("Không tìm thấy khoản thu này nữa.")
        return false
      }
      if (!sameIncome(original, opened)) {
        toast.error("Khoản thu này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
        return false
      }
      try {
        persist({ ...current, incomes: current.incomes.filter((i) => i.id !== original.id) })
      } catch {
        toast.error("Không thể xoá khoản thu. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã xoá khoản thu")
      return true
    },
    [persist]
  )

  // Khoản định kỳ chỉ là MẪU: thêm/sửa/xoá mẫu không đụng nợ thẻ (mẫu không gắn thẻ), và không đổi khoản chi nào
  // trừ việc gỡ recurringId lúc xoá mẫu. Như khoản chi: trả true khi đã ghi xong, hộp chỉ đóng khi true; mọi nhánh lỗi
  // tự báo toast.

  const addRecurring = useCallback(
    (input: RecurringExpenseInput): boolean => {
      const current = getStoredBudget()
      try {
        persist({ ...current, recurring: [...current.recurring, recurringFrom(nextId(current.recurring), input)] })
      } catch {
        toast.error("Không thể thêm khoản định kỳ. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã thêm khoản định kỳ")
      return true
    },
    [persist]
  )

  // Sửa mẫu chỉ đổi các lần ghi SAU: khoản chi đã ghi giữ số tiền/nhãn/ghi chú của lúc ghi (như mọi khoản chi khác), vẫn
  // mang recurringId nên mẫu vẫn "Đã ghi" tháng này.
  const updateRecurring = useCallback(
    (opened: RecurringExpense, input: RecurringExpenseInput): boolean => {
      const current = getStoredBudget()
      const original = findOpenedRecurring(current.recurring, opened)
      if (!original) return false
      const edited = recurringFrom(original.id, input)
      try {
        persist({ ...current, recurring: current.recurring.map((r) => (r.id === original.id ? edited : r)) })
      } catch {
        toast.error("Không thể cập nhật khoản định kỳ. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã cập nhật khoản định kỳ")
      return true
    },
    [persist]
  )

  // Khoản chi đã ghi từ mẫu là tiền đã chi thật — giữ nguyên, chỉ gỡ recurringId trong CÙNG lần ghi: nextId = id lớn
  // nhất + 1 nên 1 mẫu thêm sau có thể lấy lại đúng id này và bị coi là "Đã ghi" nhờ khoản chi của mẫu đã xoá.
  const removeRecurring = useCallback(
    (opened: RecurringExpense): boolean => {
      const current = getStoredBudget()
      const original = findOpenedRecurring(current.recurring, opened)
      if (!original) return false
      try {
        persist({
          ...current,
          recurring: current.recurring.filter((r) => r.id !== original.id),
          expenses: current.expenses.map((e) => (e.recurringId === original.id ? { ...e, recurringId: undefined } : e)),
        })
      } catch {
        toast.error("Không thể xoá khoản định kỳ. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã xoá khoản định kỳ")
      return true
    },
    [persist]
  )

  // Ghi 1 khoản định kỳ thành khoản chi vào `input.dayKey` (hôm nay). Đọc tươi nên thấy cả lần ghi tab khác vừa làm
  // trong lúc hộp ghi ở tab này còn mở: tháng đó đã có khoản chi của mẫu thì từ chối, không ghi tiền nhà 2 lần. Không
  // đụng nợ thẻ: mẫu không gắn thẻ nên khoản chi ghi ra không có `card`.
  const recordRecurring = useCallback(
    (opened: RecurringExpense, input: RecordRecurringInput): boolean => {
      const current = getStoredBudget()
      const template = findOpenedRecurring(current.recurring, opened)
      if (!template) return false
      if (recordedFromRecurring(current.expenses, template.id, monthKeyFromDayKey(input.dayKey))) {
        toast.error(`"${template.name}" đã ghi tháng này.`)
        return false
      }
      const expense: Expense = {
        id: nextId(current.expenses),
        dayKey: input.dayKey,
        amount: input.amount,
        note: template.name,
        tag: input.tag,
        recurringId: template.id,
      }
      try {
        persist({ ...current, expenses: [expense, ...current.expenses] })
      } catch {
        toast.error("Không thể ghi khoản chi. Vui lòng thử lại.")
        return false
      }
      toast.success(`Đã ghi "${template.name}"`)
      return true
    },
    [persist]
  )

  return {
    salaries: state.salaries,
    expenses: state.expenses,
    settlements: state.settlements,
    incomes: state.incomes,
    recurring: state.recurring,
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
    replaceBudget: persist,
  }
}

export { useBudget }
