import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"
import { createElement, type ReactNode } from "react"
import { toast } from "sonner"

import { MoneyVisibilityProvider, useMoneyVisibility } from "@/components/money-visibility-provider"
import { useBudget } from "@/lib/budget/use-budget"
import { BUDGET_STORAGE_KEY, DEFAULT_BUDGET_STATE, getStoredBudget, setStoredBudget } from "@/lib/budget/budget-storage"
import { totalExpensesForMonth } from "@/lib/budget/budget-calculations"
import type { ActiveCardLink, CardLink, Expense, Income } from "@/lib/budget/types"
import { dayKeyFromIso } from "@/lib/date"
import { formatMoney } from "@/lib/format"
import {
  DEFAULT_FINANCE_STATE,
  FINANCE_STORAGE_KEY,
  getStoredFinance,
  setStoredFinance,
} from "@/lib/finance/finance-storage"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

// Hộp sửa / hộp xác nhận xoá luôn mở trên bản khoản chi đang lưu — test lấy đúng bản đó như UI.
function openedExpense(id: number): Expense {
  const expense = getStoredBudget().expenses.find((e) => e.id === id)
  if (!expense) throw new Error(`Không có khoản chi id ${id}`)
  return expense
}

describe("useBudget", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("seeds an empty state when localStorage is empty", async () => {
    const { result } = renderHook(() => useBudget())

    await waitFor(() => expect(result.current.salaries).toEqual(DEFAULT_BUDGET_STATE.salaries))
    expect(result.current.expenses).toEqual([])
    expect(result.current.settlements).toEqual([])
  })

  it("reports hydrated only once the stored data has been read", async () => {
    const seen: boolean[] = []
    renderHook(() => {
      const budget = useBudget()
      seen.push(budget.hydrated)
      return budget
    })

    expect(seen[0]).toBe(false)
    await waitFor(() => expect(seen[seen.length - 1]).toBe(true))
  })

  it("setSalary creates a new entry when none exists for that month", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.salaries).toEqual([]))

    act(() => {
      result.current.setSalary("2026-09", 20_000_000)
    })

    expect(result.current.salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
    expect(getStoredBudget().salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
  })

  it("setSalary upserts (updates) the existing entry for that month instead of duplicating it", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.salaries).toEqual([]))

    act(() => result.current.setSalary("2026-09", 20_000_000))
    act(() => result.current.setSalary("2026-09", 22_000_000))

    expect(result.current.salaries).toEqual([{ month: "2026-09", amount: 22_000_000 }])
  })

  it("names the month in words in the salary toast", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.salaries).toEqual([]))

    act(() => result.current.setSalary("2026-09", 20_000_000))

    expect(toast.success).toHaveBeenCalledWith("Đã lưu lương tháng 9, 2026")
  })

  it("setSalary returns true once saved, and false while keeping the old salary when storage is full", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    let saved: boolean | undefined
    act(() => {
      saved = result.current.setSalary("2026-09", 20_000_000)
    })
    expect(saved).toBe(true)

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })
    act(() => {
      saved = result.current.setSalary("2026-09", 25_000_000)
    })
    spy.mockRestore()

    expect(saved).toBe(false)
    expect(getStoredBudget().salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
    expect(toast.error).toHaveBeenCalledWith("Không thể lưu lương. Vui lòng thử lại.")
  })

  it("addExpense appends an expense with a freshly generated unique id", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.expenses).toEqual([]))

    act(() => {
      result.current.addExpense({ dayKey: "2026-09-01", amount: 50_000, tag: null })
    })

    expect(result.current.expenses).toHaveLength(1)
    expect(result.current.expenses[0]).toMatchObject({ dayKey: "2026-09-01", amount: 50_000, tag: null })
    expect(typeof result.current.expenses[0].id).toBe("number")
  })

  it("removeExpense removes only the targeted id", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.expenses).toEqual([]))

    act(() => result.current.addExpense({ dayKey: "2026-09-01", amount: 10_000, tag: null }))
    act(() => result.current.addExpense({ dayKey: "2026-09-02", amount: 20_000, tag: null }))
    const keepId = result.current.expenses[0].id
    const removeId = result.current.expenses[1].id

    act(() => result.current.removeExpense(openedExpense(removeId)))

    expect(result.current.expenses.map((e) => e.id)).toEqual([keepId])
  })

  it("updateExpense changes only the targeted expense's fields, leaving its id and others untouched", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.expenses).toEqual([]))

    act(() => result.current.addExpense({ dayKey: "2026-09-01", amount: 10_000, tag: null }))
    act(() => result.current.addExpense({ dayKey: "2026-09-02", amount: 20_000, tag: null }))
    const keepId = result.current.expenses[0].id
    const editId = result.current.expenses[1].id

    act(() =>
      result.current.updateExpense(openedExpense(editId), {
        amount: 99_000,
        tag: { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF" },
        note: "Sửa rồi",
      })
    )

    expect(result.current.expenses.find((e) => e.id === editId)).toMatchObject({
      amount: 99_000,
      tag: { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF" },
      note: "Sửa rồi",
    })
    expect(result.current.expenses.find((e) => e.id === keepId)).toMatchObject({ amount: 20_000 })
    expect(getStoredBudget().expenses.find((e) => e.id === editId)).toMatchObject({ amount: 99_000 })
  })

  describe("confirmSettlement", () => {
    beforeEach(() => {
      setStoredFinance({
        ...DEFAULT_FINANCE_STATE,
        savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 100_000, target: 500_000 }],
      })
    })

    it("writes fundAmountBefore/After from a fresh read of the fund and appends a settlement", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      act(() => {
        result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 50_000)
      })

      expect(result.current.settlements).toHaveLength(1)
      expect(result.current.settlements[0]).toMatchObject({
        month: "2026-09",
        fundId: "legacy:Quỹ A",
        fundName: "Quỹ A",
        direction: "deposit",
        amount: 50_000,
        fundAmountBefore: 100_000,
        fundAmountAfter: 150_000,
      })
    })

    it("settles into the fund picked by id after it was renamed, keeping its name at that time in the history", async () => {
      setStoredFinance({
        ...DEFAULT_FINANCE_STATE,
        savings: [{ id: "legacy:Quỹ A", name: "Quỹ A mới", amount: 100_000, target: 500_000 }],
      })
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      act(() => {
        result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 50_000)
      })

      expect(getStoredFinance().savings[0].amount).toBe(150_000)
      expect(result.current.settlements[0]).toMatchObject({ fundId: "legacy:Quỹ A", fundName: "Quỹ A mới" })
    })

    it("stamps the settlement with the moment of confirmation as an ISO string", async () => {
      vi.setSystemTime(new Date(2026, 8, 30, 23, 30))
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      act(() => {
        result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 50_000)
      })

      const at = result.current.settlements[0].at
      expect(at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
      expect(dayKeyFromIso(at)).toBe("2026-09-30")
    })

    it("aborts and writes nothing to budget storage when the fund no longer exists", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      act(() => {
        result.current.confirmSettlement("2026-09", "Quỹ không tồn tại", "deposit", 50_000)
      })

      expect(result.current.settlements).toEqual([])
      expect(toast.error).toHaveBeenCalledWith("Không tìm thấy quỹ đã chọn — có thể quỹ vừa bị xoá. Vui lòng chọn lại.")
    })

    it("aborts when the fund's current balance is insufficient for a withdraw", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      act(() => {
        result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "withdraw", 999_999)
      })

      expect(result.current.settlements).toEqual([])
      expect(toast.error).toHaveBeenCalled()
    })

    it("hides the amount in the not-enough-balance toast while money is hidden", async () => {
      window.localStorage.setItem("hide-money", "1")
      const wrapper = ({ children }: { children: ReactNode }) => createElement(MoneyVisibilityProvider, null, children)
      const { result } = renderHook(() => ({ budget: useBudget(), visibility: useMoneyVisibility() }), {
        wrapper,
      })
      await waitFor(() => expect(result.current.visibility.hidden).toBe(true))

      act(() => {
        result.current.budget.confirmSettlement("2026-09", "legacy:Quỹ A", "withdraw", 999_999)
      })

      expect(toast.error).toHaveBeenCalledWith('Quỹ "Quỹ A" không đủ số dư để rút •••••••• ₫.')
    })

    it("two settlements in the same month for the same fund both persist", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      act(() => result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 10_000))
      act(() => result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 20_000))

      expect(result.current.settlements).toHaveLength(2)
    })

    it("reports whether the settlement went through", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      const outcomes: boolean[] = []
      act(() => {
        outcomes.push(result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 50_000))
        outcomes.push(result.current.confirmSettlement("2026-09", "Quỹ không tồn tại", "deposit", 50_000))
        outcomes.push(result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "withdraw", 999_999))
      })

      expect(outcomes).toEqual([true, false, false])
      expect(toast.success).toHaveBeenCalledTimes(1)
    })

    it("names the settled month in the success toast", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      act(() => {
        result.current.confirmSettlement("2026-08", "legacy:Quỹ A", "deposit", 50_000)
      })

      expect(toast.success).toHaveBeenCalledWith("Đã tất toán tháng 8, 2026")
    })

    it("takes a deposit back out of the fund when the settlement history cannot be saved", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      const realSetItem = Storage.prototype.setItem
      const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
        if (key === BUDGET_STORAGE_KEY) throw new Error("QuotaExceededError")
        realSetItem.call(window.localStorage, key, value)
      })
      let ok: boolean | undefined
      act(() => {
        ok = result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 50_000)
      })
      spy.mockRestore()

      expect(ok).toBe(false)
      expect(getStoredFinance().savings[0].amount).toBe(100_000)
      expect(getStoredBudget().settlements).toEqual([])
      expect(toast.error).toHaveBeenCalledWith(
        "Không thể ghi lại lịch sử tất toán — số dư quỹ vẫn giữ nguyên. Vui lòng thử lại."
      )
      expect(toast.success).not.toHaveBeenCalled()
    })

    it("puts a withdrawal back when the settlement history cannot be saved", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      const realSetItem = Storage.prototype.setItem
      const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
        if (key === BUDGET_STORAGE_KEY) throw new Error("QuotaExceededError")
        realSetItem.call(window.localStorage, key, value)
      })
      let ok: boolean | undefined
      act(() => {
        ok = result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "withdraw", 30_000)
      })
      spy.mockRestore()

      expect(ok).toBe(false)
      expect(getStoredFinance().savings[0].amount).toBe(100_000)
      expect(getStoredBudget().settlements).toEqual([])
    })

    it("tells the user to check the fund when neither the history nor the fund rollback can be saved", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      const realSetItem = Storage.prototype.setItem
      let financeWrites = 0
      const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
        if (key === BUDGET_STORAGE_KEY) throw new Error("QuotaExceededError")
        // Lần ghi quỹ đầu (áp tiền) qua được, lần thứ 2 (trả lại) cũng lỗi.
        if (key === FINANCE_STORAGE_KEY && ++financeWrites > 1) throw new Error("QuotaExceededError")
        realSetItem.call(window.localStorage, key, value)
      })
      let ok: boolean | undefined
      act(() => {
        ok = result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 50_000)
      })
      spy.mockRestore()

      expect(ok).toBe(false)
      expect(toast.error).toHaveBeenCalledWith(
        'Không thể ghi lại lịch sử tất toán và không trả lại được số dư quỹ "Quỹ A". Kiểm tra lại số dư ở màn Tài chính.'
      )
      expect(getStoredFinance().savings[0].amount).toBe(150_000)
    })

    it("shows an error instead of throwing when the fund balance itself cannot be saved", async () => {
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      // Lần setItem đầu tiên trong confirmSettlement là lần ghi quỹ của applySavingsFundDelta.
      const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
        throw new Error("QuotaExceededError")
      })
      let ok: boolean | undefined
      act(() => {
        ok = result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 50_000)
      })
      spy.mockRestore()

      expect(ok).toBe(false)
      expect(toast.error).toHaveBeenCalledWith('Không thể cập nhật số dư quỹ "Quỹ A". Vui lòng thử lại.')
      expect(toast.success).not.toHaveBeenCalled()
      expect(getStoredFinance().savings[0].amount).toBe(100_000)
      expect(getStoredBudget().settlements).toEqual([])
    })

    it("keeps the settlement after a reload when the fund balance had a fraction of a đồng", async () => {
      setStoredFinance({
        ...DEFAULT_FINANCE_STATE,
        savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 150_000.5, target: 500_000 }],
      })
      const { result } = renderHook(() => useBudget())
      await waitFor(() => expect(result.current.settlements).toEqual([]))

      act(() => {
        result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 300_000)
      })

      expect(getStoredBudget().settlements).toHaveLength(1)
      expect(getStoredBudget().settlements[0]).toMatchObject({
        fundAmountBefore: 150_000.5,
        fundAmountAfter: 450_000.5,
      })
    })
  })
})

describe("useBudget — dữ liệu do nơi khác ghi", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("keeps the salary and expenses another tab saved when adding an expense here, with a fresh id", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.expenses).toEqual([]))

    // Ghi thẳng, KHÔNG bắn sự kiện — khoảng hở trước khi hook kịp đọc lại.
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        salaries: [{ month: "2026-09", amount: 20_000_000 }],
        expenses: [{ id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }],
      })
    )
    act(() => {
      result.current.addExpense({ dayKey: "2026-09-02", amount: 10_000, tag: null })
    })

    expect(getStoredBudget().salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
    expect(
      getStoredBudget()
        .expenses.map((e) => e.id)
        .sort((a, b) => a - b)
    ).toEqual([1, 2])
  })

  it("keeps the expense and settlement another tab saved when confirming a settlement here, with a fresh id", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 100_000, target: 500_000 }],
    })
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.settlements).toEqual([]))

    // Ghi thẳng, KHÔNG bắn sự kiện — khoảng hở trước khi hook kịp đọc lại.
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        expenses: [{ id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }],
        settlements: [
          {
            id: 1,
            month: "2026-08",
            at: "2026-08-31T00:00:00.000Z",
            direction: "deposit",
            amount: 20_000,
            fundId: "legacy:Quỹ A",
            fundName: "Quỹ A",
            fundAmountBefore: 80_000,
            fundAmountAfter: 100_000,
          },
        ],
      })
    )
    act(() => {
      result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", 50_000)
    })

    const stored = getStoredBudget()
    expect(stored.expenses.map((e) => e.id)).toEqual([1])
    expect(stored.settlements.map((s) => s.id)).toEqual([1, 2])
    expect(stored.settlements[1]).toMatchObject({
      month: "2026-09",
      fundId: "legacy:Quỹ A",
      fundName: "Quỹ A",
      fundAmountBefore: 100_000,
      fundAmountAfter: 150_000,
    })
  })

  it("shows expenses another tab added without reloading the page", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.expenses).toEqual([]))

    act(() => {
      window.localStorage.setItem(
        BUDGET_STORAGE_KEY,
        JSON.stringify({
          ...DEFAULT_BUDGET_STATE,
          expenses: [{ id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }],
        })
      )
      window.dispatchEvent(new StorageEvent("storage", { key: BUDGET_STORAGE_KEY }))
    })

    expect(result.current.expenses).toHaveLength(1)
  })

  it("shows budget data written after this page mounted, e.g. a cloud pull that finished late", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.salaries).toEqual([]))

    // Trang Cài đặt đã unmount nhưng lần ghi của "Tải xuống" vẫn đi qua setStoredBudget (có notifyDataChanged).
    act(() => {
      setStoredBudget({ ...DEFAULT_BUDGET_STATE, salaries: [{ month: "2026-09", amount: 20_000_000 }] })
    })

    expect(result.current.salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
  })
})

describe("useBudget — nợ thẻ", () => {
  const TAG_SWIPE = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }
  const TAG_PAYMENT = { label: "Trả nợ thẻ", emoji: "🏦", tint: "#FFE0C7" }
  const TAG_FOOD = { label: "Ăn uống", emoji: "🍜", tint: "#FFF4D6" }
  const CARDS = [
    { id: "legacy:Visa", name: "Visa", balance: 2_000_000, min: 0, limit: 50_000_000, due: "15" },
    { id: "legacy:Master", name: "Master", balance: 0, min: 0, limit: 10_000_000, due: "5" },
  ]

  const debt = (name: string) => getStoredFinance().cards.find((c) => c.name === name)?.balance
  // Thẻ trong CARDS mang id dựng từ tên (legacy:<tên>) — liên kết viết theo tên thẻ cho dễ đọc; null = thẻ đã xoá.
  const cardIdOf = (cardName: string | null) => (cardName === null ? null : `legacy:${cardName}`)
  const swipeLink = (cardName: string | null = "Visa"): CardLink => ({ kind: "swipe", cardId: cardIdOf(cardName) })
  const paymentLink = (cardName: string | null = "Visa"): CardLink => ({ kind: "payment", cardId: cardIdOf(cardName) })
  // Đầu vào của addExpense: thẻ luôn có id (ActiveCardLink), khác khoản đã lưu có thể mang cardId null.
  const swipe = (amount: number, cardName = "Visa") => ({
    dayKey: "2026-11-03",
    amount,
    tag: TAG_SWIPE,
    card: { kind: "swipe", cardId: `legacy:${cardName}` } satisfies ActiveCardLink,
  })
  const payment = (amount: number) => ({
    dayKey: "2026-11-01",
    amount,
    tag: TAG_PAYMENT,
    card: { kind: "payment", cardId: "legacy:Visa" } satisfies ActiveCardLink,
  })
  const storedExpense = (id: number) => getStoredBudget().expenses.find((e) => e.id === id)
  const setVisaDebt = (balance: number) => {
    const finance = getStoredFinance()
    setStoredFinance({ ...finance, cards: finance.cards.map((c) => (c.name === "Visa" ? { ...c, balance } : c)) })
  }

  // act() không trả giá trị của callback — lấy giá trị trả về của addExpense/updateExpense/removeExpense.
  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderBudget() {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  // Thêm 1 khoản rồi trả id của nó (khoản mới nằm đầu mảng).
  function addAndGetId(
    result: { current: ReturnType<typeof useBudget> },
    input: ReturnType<typeof swipe> | ReturnType<typeof payment>
  ) {
    expect(run(() => result.current.addExpense(input))).toBe(true)
    return getStoredBudget().expenses[0].id
  }

  function seedExpenses(expenses: Expense[]) {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, expenses })
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: CARDS })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("a swipe raises the card's debt and is saved with its link", async () => {
    const result = await renderBudget()

    const ok = run(() => result.current.addExpense(swipe(500_000)))

    expect(ok).toBe(true)
    expect(debt("Visa")).toBe(2_500_000)
    expect(debt("Master")).toBe(0)
    expect(getStoredBudget().expenses).toEqual([
      expect.objectContaining({ dayKey: "2026-11-03", amount: 500_000, tag: TAG_SWIPE, card: swipeLink() }),
    ])
    expect(result.current.expenses).toHaveLength(1)
  })

  it("a payment lowers the card's debt and still counts as spending", async () => {
    const result = await renderBudget()

    const ok = run(() => result.current.addExpense(payment(800_000)))

    expect(ok).toBe(true)
    expect(debt("Visa")).toBe(1_200_000)
    expect(getStoredBudget().expenses).toEqual([expect.objectContaining({ amount: 800_000, card: paymentLink() })])
    expect(totalExpensesForMonth(getStoredBudget().expenses, "2026-11")).toBe(800_000)
  })

  it("refuses a payment larger than the debt and writes nothing", async () => {
    const result = await renderBudget()

    const ok = run(() => result.current.addExpense(payment(2_000_001)))

    expect(ok).toBe(false)
    expect(debt("Visa")).toBe(2_000_000)
    expect(getStoredBudget().expenses).toEqual([])
    expect(toast.error).toHaveBeenCalledWith(`Thẻ "Visa" chỉ còn nợ ${formatMoney(2_000_000)}.`)
  })

  it("refuses a swipe on a card that no longer exists", async () => {
    const result = await renderBudget()

    const ok = run(() => result.current.addExpense(swipe(500_000, "Amex")))

    expect(ok).toBe(false)
    expect(getStoredFinance().cards).toEqual(CARDS)
    expect(getStoredBudget().expenses).toEqual([])
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy thẻ đã chọn — có thể thẻ vừa bị xoá. Vui lòng chọn lại.")
  })

  it("editing a swipe's amount moves the debt by the difference only", async () => {
    const result = await renderBudget()
    const id = addAndGetId(result, swipe(500_000))

    expect(run(() => result.current.updateExpense(openedExpense(id), { amount: 700_000, tag: TAG_SWIPE }))).toBe(true)
    expect(debt("Visa")).toBe(2_700_000)
    expect(storedExpense(id)).toMatchObject({ amount: 700_000, card: swipeLink() })

    expect(run(() => result.current.updateExpense(openedExpense(id), { amount: 200_000, tag: TAG_SWIPE }))).toBe(true)
    expect(debt("Visa")).toBe(2_200_000)
    expect(getStoredBudget().expenses).toHaveLength(1)
    expect(storedExpense(id)).toMatchObject({ amount: 200_000, card: swipeLink() })
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật khoản chi")
  })

  it("editing a payment's amount moves the debt the other way", async () => {
    const result = await renderBudget()
    const id = addAndGetId(result, payment(500_000))
    expect(debt("Visa")).toBe(1_500_000)

    expect(run(() => result.current.updateExpense(openedExpense(id), { amount: 600_000, tag: TAG_PAYMENT }))).toBe(true)

    expect(debt("Visa")).toBe(1_400_000)
    expect(storedExpense(id)).toMatchObject({ amount: 600_000, card: paymentLink() })
  })

  it("does not touch the debt when an edit only changes the note", async () => {
    const result = await renderBudget()
    const id = addAndGetId(result, swipe(500_000))

    const ok = run(() =>
      result.current.updateExpense(openedExpense(id), { amount: 500_000, note: "Cà phê", tag: TAG_SWIPE })
    )

    expect(ok).toBe(true)
    expect(debt("Visa")).toBe(2_500_000)
    expect(storedExpense(id)).toMatchObject({ amount: 500_000, note: "Cà phê", card: swipeLink() })
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật khoản chi")
  })

  it("refuses an edit that would push the debt below zero", async () => {
    const result = await renderBudget()
    const id = addAndGetId(result, payment(2_000_000))
    expect(debt("Visa")).toBe(0)

    const ok = run(() => result.current.updateExpense(openedExpense(id), { amount: 2_100_000, tag: TAG_PAYMENT }))

    expect(ok).toBe(false)
    expect(debt("Visa")).toBe(0)
    expect(storedExpense(id)).toMatchObject({ amount: 2_000_000 })
    expect(toast.error).toHaveBeenCalledWith(`Không thể lưu: thẻ "Visa" chỉ còn nợ ${formatMoney(0)}.`)
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("keeps a linked expense's tag and card when an edit passes a different tag", async () => {
    const result = await renderBudget()
    const id = addAndGetId(result, swipe(500_000))

    const ok = run(() =>
      result.current.updateExpense(openedExpense(id), { amount: 600_000, note: "Sửa", tag: TAG_FOOD })
    )

    expect(ok).toBe(true)
    expect(debt("Visa")).toBe(2_600_000)
    expect(storedExpense(id)).toEqual({
      id,
      dayKey: "2026-11-03",
      amount: 600_000,
      note: "Sửa",
      tag: TAG_SWIPE,
      card: swipeLink(),
    })
  })

  it("deleting a swipe takes it back off the debt", async () => {
    const result = await renderBudget()
    const id = addAndGetId(result, swipe(500_000))
    expect(debt("Visa")).toBe(2_500_000)

    expect(run(() => result.current.removeExpense(openedExpense(id)))).toBe(true)

    expect(debt("Visa")).toBe(2_000_000)
    expect(getStoredBudget().expenses).toEqual([])
    expect(toast.success).toHaveBeenCalledWith("Đã xoá khoản chi")
  })

  it("deleting a payment puts it back on the debt", async () => {
    const result = await renderBudget()
    const id = addAndGetId(result, payment(500_000))
    expect(debt("Visa")).toBe(1_500_000)

    expect(run(() => result.current.removeExpense(openedExpense(id)))).toBe(true)

    expect(debt("Visa")).toBe(2_000_000)
    expect(getStoredBudget().expenses).toEqual([])
  })

  it("refuses to delete a swipe the card no longer owes, writing nothing", async () => {
    const result = await renderBudget()
    const id = addAndGetId(result, swipe(500_000))
    expect(debt("Visa")).toBe(2_500_000)
    // Đã trả bớt ở nơi khác (trang Tài chính / tab khác).
    act(() => setVisaDebt(200_000))

    const ok = run(() => result.current.removeExpense(openedExpense(id)))

    expect(ok).toBe(false)
    expect(storedExpense(id)).toMatchObject({ amount: 500_000, card: swipeLink() })
    expect(debt("Visa")).toBe(200_000)
    expect(toast.error).toHaveBeenCalledWith(
      `Không thể xoá: thẻ "Visa" chỉ còn nợ ${formatMoney(200_000)}, ít hơn khoản quẹt ${formatMoney(500_000)} này.`
    )
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("edits and deletes a linked expense whose card was deleted without touching any debt", async () => {
    seedExpenses([
      { id: 1, dayKey: "2026-11-03", amount: 500_000, tag: TAG_SWIPE, card: swipeLink(null) },
      { id: 2, dayKey: "2026-11-04", amount: 300_000, tag: TAG_PAYMENT, card: paymentLink(null) },
    ])
    const result = await renderBudget()

    expect(run(() => result.current.updateExpense(openedExpense(1), { amount: 900_000, tag: TAG_SWIPE }))).toBe(true)
    expect(run(() => result.current.updateExpense(openedExpense(2), { amount: 100_000, tag: TAG_PAYMENT }))).toBe(true)
    expect(storedExpense(1)).toMatchObject({ amount: 900_000, card: swipeLink(null) })
    expect(storedExpense(2)).toMatchObject({ amount: 100_000, card: paymentLink(null) })
    expect(getStoredFinance().cards).toEqual(CARDS)

    expect(run(() => result.current.removeExpense(openedExpense(1)))).toBe(true)
    expect(run(() => result.current.removeExpense(openedExpense(2)))).toBe(true)
    expect(getStoredBudget().expenses).toEqual([])
    expect(getStoredFinance().cards).toEqual(CARDS)
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật khoản chi")
    expect(toast.success).toHaveBeenCalledWith("Đã xoá khoản chi")
  })

  // Xoá thẻ không còn ghi gì vào budget-data: khoản chi giữ id của thẻ đã xoá — sửa/xoá nó như khoản đã gỡ thẻ.
  it("edits and deletes a linked expense whose card id matches no card like one whose card was deleted", async () => {
    seedExpenses([{ id: 1, dayKey: "2026-11-03", amount: 500_000, tag: TAG_SWIPE, card: swipeLink("Amex") }])
    const result = await renderBudget()

    expect(run(() => result.current.updateExpense(openedExpense(1), { amount: 600_000, tag: TAG_SWIPE }))).toBe(true)
    expect(storedExpense(1)).toMatchObject({ amount: 600_000, card: swipeLink("Amex") })
    expect(getStoredFinance().cards).toEqual(CARDS)
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật khoản chi")

    expect(run(() => result.current.removeExpense(openedExpense(1)))).toBe(true)
    expect(getStoredBudget().expenses).toEqual([])
    expect(getStoredFinance().cards).toEqual(CARDS)
    expect(toast.success).toHaveBeenCalledWith("Đã xoá khoản chi")
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("follows a card renamed after the expense was saved, since the link holds the card's id", async () => {
    seedExpenses([{ id: 1, dayKey: "2026-11-03", amount: 500_000, tag: TAG_SWIPE, card: swipeLink() }])
    const finance = getStoredFinance()
    setStoredFinance({
      ...finance,
      cards: finance.cards.map((c) => (c.name === "Visa" ? { ...c, name: "Visa Gold" } : c)),
    })
    const result = await renderBudget()

    expect(run(() => result.current.updateExpense(openedExpense(1), { amount: 800_000, tag: TAG_SWIPE }))).toBe(true)
    expect(debt("Visa Gold")).toBe(2_300_000)
    expect(run(() => result.current.removeExpense(openedExpense(1)))).toBe(true)
    expect(debt("Visa Gold")).toBe(1_500_000)

    expect(run(() => result.current.addExpense(payment(5_000_000)))).toBe(false)
    expect(toast.error).toHaveBeenCalledWith('Thẻ "Visa Gold" chỉ còn nợ 1.500.000 ₫.')
  })

  it("never touches the debt for an old Trả nợ thẻ expense without a card link", async () => {
    seedExpenses([{ id: 1, dayKey: "2026-10-05", amount: 5_317_725, tag: TAG_PAYMENT }])
    const result = await renderBudget()
    expect(totalExpensesForMonth(getStoredBudget().expenses, "2026-10")).toBe(5_317_725)

    expect(run(() => result.current.updateExpense(openedExpense(1), { amount: 5_000_000, tag: TAG_PAYMENT }))).toBe(
      true
    )
    expect(storedExpense(1)).toEqual({ id: 1, dayKey: "2026-10-05", amount: 5_000_000, tag: TAG_PAYMENT })
    expect(totalExpensesForMonth(getStoredBudget().expenses, "2026-10")).toBe(5_000_000)
    expect(getStoredFinance().cards).toEqual(CARDS)

    expect(run(() => result.current.removeExpense(openedExpense(1)))).toBe(true)
    expect(getStoredBudget().expenses).toEqual([])
    expect(getStoredFinance().cards).toEqual(CARDS)
  })

  it("does not link a plain expense to a card when an edit passes extra fields", async () => {
    seedExpenses([{ id: 1, dayKey: "2026-11-05", amount: 100_000, tag: TAG_FOOD }])
    const result = await renderBudget()
    const withStrayCard = { amount: 200_000, tag: TAG_SWIPE, card: swipeLink() }

    expect(run(() => result.current.updateExpense(openedExpense(1), withStrayCard))).toBe(true)

    expect(storedExpense(1)).toEqual({ id: 1, dayKey: "2026-11-05", amount: 200_000, tag: TAG_SWIPE })
    expect(getStoredFinance().cards).toEqual(CARDS)
  })

  describe("when budget-data cannot be saved", () => {
    let financeWritesLeft: number
    let spy: { mockRestore: () => void } | undefined

    // Ghi budget-data luôn lỗi; ghi finance-data chỉ qua được `financeWrites` lần đầu (Infinity = luôn qua).
    function breakBudgetWrites(financeWrites = Infinity) {
      financeWritesLeft = financeWrites
      const realSetItem = Storage.prototype.setItem
      spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
        if (key === BUDGET_STORAGE_KEY) throw new Error("QuotaExceededError")
        if (key === FINANCE_STORAGE_KEY && financeWritesLeft-- <= 0) throw new Error("QuotaExceededError")
        realSetItem.call(window.localStorage, key, value)
      })
    }

    afterEach(() => {
      spy?.mockRestore()
      spy = undefined
    })

    it("puts the debt back when the expense cannot be saved", async () => {
      const result = await renderBudget()

      breakBudgetWrites()
      const ok = run(() => result.current.addExpense(swipe(500_000)))

      expect(ok).toBe(false)
      expect(debt("Visa")).toBe(2_000_000)
      expect(getStoredBudget().expenses).toEqual([])
      expect(toast.error).toHaveBeenCalledWith(
        'Không thể lưu khoản chi — nợ thẻ "Visa" vẫn giữ nguyên. Vui lòng thử lại.'
      )
    })

    it("puts the debt back when an edit or a delete cannot be saved", async () => {
      const result = await renderBudget()
      const swipeId = addAndGetId(result, swipe(500_000))
      const paymentId = addAndGetId(result, payment(300_000))
      expect(debt("Visa")).toBe(2_200_000)

      breakBudgetWrites()
      const outcomes = [
        run(() => result.current.updateExpense(openedExpense(swipeId), { amount: 900_000, tag: TAG_SWIPE })),
        run(() => result.current.updateExpense(openedExpense(paymentId), { amount: 100_000, tag: TAG_PAYMENT })),
        run(() => result.current.removeExpense(openedExpense(swipeId))),
        run(() => result.current.removeExpense(openedExpense(paymentId))),
      ]

      expect(outcomes).toEqual([false, false, false, false])
      expect(debt("Visa")).toBe(2_200_000)
      expect(storedExpense(swipeId)).toMatchObject({ amount: 500_000 })
      expect(storedExpense(paymentId)).toMatchObject({ amount: 300_000 })
      expect(toast.error).toHaveBeenCalledTimes(4)
      expect(toast.error).toHaveBeenCalledWith(
        'Không thể lưu khoản chi — nợ thẻ "Visa" vẫn giữ nguyên. Vui lòng thử lại.'
      )
      expect(toast.success).not.toHaveBeenCalled()
    })

    it("tells the user to check the debt when neither the expense nor the rollback can be saved", async () => {
      const result = await renderBudget()

      // Lần ghi nợ đầu (cộng nợ) qua được, lần thứ 2 (đảo lại) cũng lỗi.
      breakBudgetWrites(1)
      const ok = run(() => result.current.addExpense(swipe(500_000)))

      expect(ok).toBe(false)
      expect(toast.error).toHaveBeenCalledWith(
        'Không thể lưu khoản chi và không trả lại được nợ thẻ "Visa". Kiểm tra lại dư nợ ở màn Tài chính.'
      )
      expect(debt("Visa")).toBe(2_500_000)
      expect(getStoredBudget().expenses).toEqual([])
    })

    it("keeps the plain error for an expense without a card link", async () => {
      const result = await renderBudget()

      breakBudgetWrites()
      const ok = run(() => result.current.addExpense({ dayKey: "2026-11-05", amount: 100_000, tag: TAG_FOOD }))

      expect(ok).toBe(false)
      expect(toast.error).toHaveBeenCalledWith("Không thể ghi khoản chi. Vui lòng thử lại.")
      expect(getStoredFinance().cards).toEqual(CARDS)
    })
  })

  it("shows an error instead of throwing when the debt itself cannot be saved", async () => {
    const result = await renderBudget()
    const id = addAndGetId(result, swipe(500_000))
    expect(debt("Visa")).toBe(2_500_000)

    const realSetItem = Storage.prototype.setItem
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      if (key === FINANCE_STORAGE_KEY) throw new Error("QuotaExceededError")
      realSetItem.call(window.localStorage, key, value)
    })
    const outcomes = [
      run(() => result.current.addExpense(swipe(100_000))),
      run(() => result.current.updateExpense(openedExpense(id), { amount: 700_000, tag: TAG_SWIPE })),
      run(() => result.current.removeExpense(openedExpense(id))),
    ]
    spy.mockRestore()

    expect(outcomes).toEqual([false, false, false])
    expect(toast.error).toHaveBeenCalledTimes(3)
    expect(toast.error).toHaveBeenCalledWith('Không thể cập nhật nợ thẻ "Visa". Vui lòng thử lại.')
    expect(toast.success).not.toHaveBeenCalled()
    expect(debt("Visa")).toBe(2_500_000)
    expect(getStoredBudget().expenses).toEqual([expect.objectContaining({ id, amount: 500_000 })])
  })

  it("only takes a card link that names a card when adding (checked by tsc --noEmit)", () => {
    type AddInput = Parameters<ReturnType<typeof useBudget>["addExpense"]>[0]
    const named: AddInput = {
      dayKey: "2026-11-03",
      amount: 1,
      tag: TAG_SWIPE,
      card: { kind: "swipe", cardId: "legacy:Visa" },
    }
    // Khoản mới gắn thẻ "đã xoá" sẽ tính 0 vào chi tiêu mà không cộng vào nợ thẻ nào.
    const orphan: AddInput = {
      dayKey: "2026-11-03",
      amount: 1,
      tag: TAG_SWIPE,
      // @ts-expect-error cardId null chỉ có ở khoản đã lưu, thẻ bị xoá trước khi thẻ có id
      card: { kind: "swipe", cardId: null },
    }

    expect([named, orphan]).toHaveLength(2)
  })

  it("refuses a linked expense whose amount is not a number instead of writing NaN into the debt", async () => {
    const result = await renderBudget()

    const ok = run(() => result.current.addExpense(swipe(NaN)))

    expect(ok).toBe(false)
    expect(toast.error).toHaveBeenCalledWith('Không thể cập nhật nợ thẻ "Visa". Vui lòng thử lại.')
    expect(getStoredFinance().cards).toEqual(CARDS)
    expect(getStoredBudget().expenses).toEqual([])
  })

  it("deletes a payment on a card whose imported debt is negative, putting the payment back on the debt", async () => {
    seedExpenses([{ id: 1, dayKey: "2026-11-01", amount: 300_000, tag: TAG_PAYMENT, card: paymentLink() }])
    setVisaDebt(-500_000)
    const result = await renderBudget()

    expect(run(() => result.current.removeExpense(openedExpense(1)))).toBe(true)

    expect(debt("Visa")).toBe(-200_000)
    expect(getStoredBudget().expenses).toEqual([])
    expect(toast.success).toHaveBeenCalledWith("Đã xoá khoản chi")
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("hides amounts in the debt toasts while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    const wrapper = ({ children }: { children: ReactNode }) => createElement(MoneyVisibilityProvider, null, children)
    const { result } = renderHook(() => ({ budget: useBudget(), visibility: useMoneyVisibility() }), { wrapper })
    await waitFor(() => expect(result.current.visibility.hidden).toBe(true))
    await waitFor(() => expect(result.current.budget.hydrated).toBe(true))

    expect(run(() => result.current.budget.addExpense(payment(2_000_001)))).toBe(false)
    expect(toast.error).toHaveBeenLastCalledWith('Thẻ "Visa" chỉ còn nợ •••••••• ₫.')

    expect(run(() => result.current.budget.addExpense(payment(2_000_000)))).toBe(true)
    const paymentId = getStoredBudget().expenses[0].id
    const editOk = run(() =>
      result.current.budget.updateExpense(openedExpense(paymentId), { amount: 2_100_000, tag: TAG_PAYMENT })
    )
    expect(editOk).toBe(false)
    expect(toast.error).toHaveBeenLastCalledWith('Không thể lưu: thẻ "Visa" chỉ còn nợ •••••••• ₫.')

    expect(run(() => result.current.budget.addExpense(swipe(500_000)))).toBe(true)
    const swipeId = getStoredBudget().expenses[0].id
    act(() => setVisaDebt(200_000))
    expect(run(() => result.current.budget.removeExpense(openedExpense(swipeId)))).toBe(false)
    expect(toast.error).toHaveBeenLastCalledWith(
      'Không thể xoá: thẻ "Visa" chỉ còn nợ •••••••• ₫, ít hơn khoản quẹt •••••••• ₫ này.'
    )
  })

  it("ends with the hand-computed debt after swipes, a start-of-month payment, an edit and a delete", async () => {
    const result = await renderBudget()

    const first = addAndGetId(result, swipe(300_000))
    const second = addAndGetId(result, swipe(450_000))
    addAndGetId(result, swipe(1_250_000))
    expect(debt("Visa")).toBe(4_000_000)

    addAndGetId(result, payment(2_000_000))
    expect(debt("Visa")).toBe(2_000_000)

    expect(run(() => result.current.updateExpense(openedExpense(second), { amount: 500_000, tag: TAG_SWIPE }))).toBe(
      true
    )
    expect(debt("Visa")).toBe(2_050_000)

    expect(run(() => result.current.removeExpense(openedExpense(first)))).toBe(true)

    expect(debt("Visa")).toBe(1_750_000)
    expect(debt("Master")).toBe(0)
    const expenses = getStoredBudget().expenses
    expect(expenses.map((e) => e.amount).sort((a, b) => a - b)).toEqual([500_000, 1_250_000, 2_000_000])
    expect(totalExpensesForMonth(expenses, "2026-11")).toBe(2_000_000)
  })

  it("keeps a swipe another tab saved when adding one here", async () => {
    const result = await renderBudget()

    // Tab khác vừa quẹt 300.000 ₫: ghi thẳng cả hai key, KHÔNG bắn sự kiện — khoảng hở trước khi hook kịp đọc lại.
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        expenses: [{ id: 1, dayKey: "2026-11-02", amount: 300_000, tag: TAG_SWIPE, card: swipeLink() }],
      })
    )
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...getStoredFinance(),
        cards: CARDS.map((c) => (c.name === "Visa" ? { ...c, balance: 2_300_000 } : c)),
      })
    )
    const ok = run(() => result.current.addExpense(swipe(500_000)))

    expect(ok).toBe(true)
    expect(debt("Visa")).toBe(2_800_000)
    const stored = getStoredBudget().expenses
    expect(stored.map((e) => e.id).sort((a, b) => a - b)).toEqual([1, 2])
    expect(stored.map((e) => e.amount).sort((a, b) => a - b)).toEqual([300_000, 500_000])
  })
})

describe("useBudget — sửa/xoá khoản chi đã đổi ở nơi khác", () => {
  const VISA = { id: "legacy:Visa", name: "Visa", balance: 2_500_000, min: 0, limit: 50_000_000, due: "15" }
  const OLDER: Expense = { id: 1, dayKey: "2026-11-02", amount: 30_000, tag: null }
  const LUNCH: Expense = { id: 2, dayKey: "2026-11-03", amount: 50_000, tag: null, note: "Ăn trưa" }
  // Tab khác xoá LUNCH rồi quẹt thẻ 1 khoản mới: nextId = id lớn nhất + 1 nên khoản mới lấy lại id 2.
  const REUSED: Expense = {
    id: 2,
    dayKey: "2026-11-04",
    amount: 400_000,
    tag: null,
    card: { kind: "swipe", cardId: "legacy:Visa" },
  }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderBudget() {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  // Tab khác ghi budget-data trong lúc hộp sửa / hộp xác nhận xoá ở tab này vẫn mở trên LUNCH.
  function writeFromOtherTab(expenses: Expense[]) {
    act(() => setStoredBudget({ ...getStoredBudget(), expenses }))
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [VISA] })
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, expenses: [LUNCH, OLDER] })
  })

  it("refuses to delete when the id now belongs to another expense, leaving it and the card debt alone", async () => {
    const result = await renderBudget()
    writeFromOtherTab([REUSED, OLDER])

    expect(run(() => result.current.removeExpense(LUNCH))).toBe(false)

    expect(getStoredBudget().expenses).toEqual([REUSED, OLDER])
    expect(getStoredFinance().cards[0].balance).toBe(2_500_000)
    expect(toast.error).toHaveBeenCalledWith("Khoản chi này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("refuses to save an edit over another expense that reused the id, leaving the card debt alone", async () => {
    const result = await renderBudget()
    writeFromOtherTab([REUSED, OLDER])

    const ok = run(() => result.current.updateExpense(LUNCH, { amount: 60_000, note: "Ăn trưa", tag: null }))

    expect(ok).toBe(false)
    expect(getStoredBudget().expenses).toEqual([REUSED, OLDER])
    expect(getStoredFinance().cards[0].balance).toBe(2_500_000)
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("says the expense is gone instead of reporting success when it was deleted elsewhere", async () => {
    const result = await renderBudget()
    writeFromOtherTab([OLDER])

    expect(run(() => result.current.updateExpense(LUNCH, { amount: 60_000, tag: null }))).toBe(false)
    expect(run(() => result.current.removeExpense(LUNCH))).toBe(false)

    expect(getStoredBudget().expenses).toEqual([OLDER])
    expect(toast.error).toHaveBeenCalledTimes(2)
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy khoản chi này nữa.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("does not overwrite an edit saved elsewhere while the edit box was open", async () => {
    const result = await renderBudget()
    writeFromOtherTab([{ ...LUNCH, amount: 55_000 }, OLDER])

    const ok = run(() => result.current.updateExpense(LUNCH, { amount: 60_000, note: "Ăn trưa", tag: null }))

    expect(ok).toBe(false)
    expect(getStoredBudget().expenses).toEqual([{ ...LUNCH, amount: 55_000 }, OLDER])
  })

  it("still edits and deletes an expense nobody else touched", async () => {
    const result = await renderBudget()

    const ok = run(() => result.current.updateExpense(LUNCH, { amount: 60_000, note: "Ăn trưa", tag: null }))
    expect(ok).toBe(true)
    const edited = { ...LUNCH, amount: 60_000 }
    expect(getStoredBudget().expenses).toEqual([edited, OLDER])

    expect(run(() => result.current.removeExpense(edited))).toBe(true)
    expect(getStoredBudget().expenses).toEqual([OLDER])
    expect(toast.error).not.toHaveBeenCalled()
  })
})

describe("useBudget — số tiền tất toán không hợp lệ", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 100_000, target: 0 }],
    })
  })

  it("refuses NaN without touching the fund or writing a settlement", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    let ok: boolean | undefined
    act(() => {
      ok = result.current.confirmSettlement("2026-09", "legacy:Quỹ A", "deposit", NaN)
    })

    expect(ok).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Số tiền tất toán không hợp lệ.")
    expect(getStoredFinance().savings).toEqual([{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 100_000, target: 0 }])
    expect(getStoredBudget().settlements).toEqual([])
  })
})

describe("useBudget — khoản thu ngoài lương", () => {
  const BONUS: Income = { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus", note: "Thưởng quý" }
  const SIDE_JOB: Income = { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderBudget() {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
  })

  it("reads the stored incomes and shows those another tab saves later", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [BONUS] })
    const result = await renderBudget()
    expect(result.current.incomes).toEqual([BONUS])

    act(() => setStoredBudget({ ...getStoredBudget(), incomes: [SIDE_JOB, BONUS] }))

    expect(result.current.incomes).toEqual([SIDE_JOB, BONUS])
  })

  it("addIncome puts the new income first with a fresh id, keeping what another tab saved and leaving funds alone", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 100_000, target: 0 }],
    })
    const result = await renderBudget()
    // Ghi thẳng, KHÔNG bắn sự kiện — khoảng hở trước khi hook kịp đọc lại.
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        salaries: [{ month: "2026-09", amount: 20_000_000 }],
        incomes: [BONUS],
      })
    )

    const ok = run(() => result.current.addIncome({ dayKey: "2026-09-12", amount: 500_000, source: "side-job" }))

    expect(ok).toBe(true)
    expect(getStoredBudget().incomes).toEqual([SIDE_JOB, BONUS])
    expect(getStoredBudget().salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
    expect(result.current.incomes).toEqual([SIDE_JOB, BONUS])
    expect(getStoredFinance().savings).toEqual([{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 100_000, target: 0 }])
    expect(toast.success).toHaveBeenCalledWith("Đã ghi khoản thu")
  })

  it("addIncome reports false and keeps the list when storage is full", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [BONUS] })
    const result = await renderBudget()
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    const ok = run(() => result.current.addIncome({ dayKey: "2026-09-12", amount: 500_000, source: "side-job" }))
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().incomes).toEqual([BONUS])
    expect(result.current.incomes).toEqual([BONUS])
    expect(toast.error).toHaveBeenCalledWith("Không thể ghi khoản thu. Vui lòng thử lại.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("removeIncome deletes the income the user opened", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [SIDE_JOB, BONUS] })
    const result = await renderBudget()

    expect(run(() => result.current.removeIncome(SIDE_JOB))).toBe(true)

    expect(getStoredBudget().incomes).toEqual([BONUS])
    expect(result.current.incomes).toEqual([BONUS])
    expect(toast.success).toHaveBeenCalledWith("Đã xoá khoản thu")
  })

  it("says the income is gone instead of reporting success when another tab deleted it", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [SIDE_JOB, BONUS] })
    const result = await renderBudget()
    // Ghi thẳng, KHÔNG bắn sự kiện — hộp xác nhận ở tab này vẫn đang mở trên SIDE_JOB.
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify({ ...DEFAULT_BUDGET_STATE, incomes: [BONUS] }))

    expect(run(() => result.current.removeIncome(SIDE_JOB))).toBe(false)

    expect(getStoredBudget().incomes).toEqual([BONUS])
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy khoản thu này nữa.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("refuses to delete when the id now belongs to another income", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [SIDE_JOB, BONUS] })
    const result = await renderBudget()
    // Tab khác xoá SIDE_JOB rồi ghi 1 khoản mới: nextId = id lớn nhất + 1 nên khoản mới lấy lại id 2.
    const reused: Income = { id: 2, dayKey: "2026-09-14", amount: 3_000_000, source: "gift" }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, incomes: [reused, BONUS] })
    )

    expect(run(() => result.current.removeIncome(SIDE_JOB))).toBe(false)

    expect(getStoredBudget().incomes).toEqual([reused, BONUS])
    expect(toast.error).toHaveBeenCalledWith("Khoản thu này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("removeIncome reports false and keeps the income when storage is full", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [SIDE_JOB, BONUS] })
    const result = await renderBudget()
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    const ok = run(() => result.current.removeIncome(SIDE_JOB))
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().incomes).toEqual([SIDE_JOB, BONUS])
    expect(result.current.incomes).toEqual([SIDE_JOB, BONUS])
    expect(toast.error).toHaveBeenCalledWith("Không thể xoá khoản thu. Vui lòng thử lại.")
  })
})

describe("useBudget — khoản chi định kỳ", () => {
  const TAG_RENT = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }
  const RENT = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: TAG_RENT, dueDay: 5 }
  const INTERNET = { id: 2, name: "Internet", amount: 250_000, tag: null }
  const OLDER: Expense = { id: 1, dayKey: "2026-09-01", amount: 30_000, tag: null }
  // Khoản chi đã ghi từ mẫu Tiền nhà tháng 9.
  const RENT_PAID: Expense = {
    id: 2,
    dayKey: "2026-09-05",
    amount: 3_000_000,
    note: "Tiền nhà",
    tag: TAG_RENT,
    recurringId: 1,
  }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderBudget() {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  function failNextWrite() {
    return vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, recurring: [RENT, INTERNET], expenses: [OLDER] })
  })

  it("adds a template with an id after those saved elsewhere, and says so", async () => {
    const result = await renderBudget()
    // Tab khác vừa thêm mẫu id 3 — hook ở tab này chưa kịp đọc lại.
    const netflix = { id: 3, name: "Netflix", amount: 260_000, tag: null }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...getStoredBudget(), recurring: [RENT, INTERNET, netflix] })
    )

    const ok = run(() => result.current.addRecurring({ name: "Gym", amount: 500_000, tag: null, dueDay: 10 }))

    expect(ok).toBe(true)
    const gym = { id: 4, name: "Gym", amount: 500_000, tag: null, dueDay: 10 }
    expect(getStoredBudget().recurring).toEqual([RENT, INTERNET, netflix, gym])
    expect(result.current.recurring).toEqual([RENT, INTERNET, netflix, gym])
    expect(toast.success).toHaveBeenCalledWith("Đã thêm khoản định kỳ")
  })

  it("keeps the list as it was when a new template cannot be saved", async () => {
    const result = await renderBudget()
    const spy = failNextWrite()

    const ok = run(() => result.current.addRecurring({ name: "Gym", amount: 500_000, tag: null }))
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().recurring).toEqual([RENT, INTERNET])
    expect(result.current.recurring).toEqual([RENT, INTERNET])
    expect(toast.error).toHaveBeenCalledWith("Không thể thêm khoản định kỳ. Vui lòng thử lại.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("edits a template, leaving the expenses already recorded from it untouched", async () => {
    setStoredBudget({ ...getStoredBudget(), expenses: [RENT_PAID, OLDER] })
    const result = await renderBudget()

    const ok = run(() => result.current.updateRecurring(RENT, { name: "Tiền phòng", amount: 3_200_000, tag: TAG_RENT }))

    expect(ok).toBe(true)
    const stored = getStoredBudget()
    expect(stored.recurring).toEqual([{ id: 1, name: "Tiền phòng", amount: 3_200_000, tag: TAG_RENT }, INTERNET])
    // Bỏ trống ô hạn là bỏ hạn.
    expect(stored.recurring[0]).not.toHaveProperty("dueDay")
    expect(stored.expenses).toEqual([RENT_PAID, OLDER])
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật khoản định kỳ")
  })

  it("refuses to edit or delete a template that changed or was deleted elsewhere", async () => {
    const result = await renderBudget()
    const edit = { name: "Tiền nhà", amount: 3_200_000, tag: TAG_RENT }
    act(() => setStoredBudget({ ...getStoredBudget(), recurring: [{ ...RENT, amount: 3_500_000 }, INTERNET] }))

    expect(run(() => result.current.updateRecurring(RENT, edit))).toBe(false)
    expect(run(() => result.current.removeRecurring(RENT))).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Khoản định kỳ này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    expect(getStoredBudget().recurring).toEqual([{ ...RENT, amount: 3_500_000 }, INTERNET])

    act(() => setStoredBudget({ ...getStoredBudget(), recurring: [INTERNET] }))
    expect(run(() => result.current.updateRecurring(RENT, edit))).toBe(false)
    expect(run(() => result.current.removeRecurring(RENT))).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy khoản định kỳ này nữa.")
    expect(getStoredBudget().recurring).toEqual([INTERNET])
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("deletes a template and unlinks its recorded expenses, keeping them, in one write", async () => {
    const internetPaid: Expense = { id: 3, dayKey: "2026-09-06", amount: 250_000, tag: null, recurringId: 2 }
    setStoredBudget({ ...getStoredBudget(), expenses: [internetPaid, RENT_PAID, OLDER] })
    const result = await renderBudget()
    const spy = vi.spyOn(Storage.prototype, "setItem")

    const ok = run(() => result.current.removeRecurring(RENT))

    expect(spy).toHaveBeenCalledTimes(1)
    spy.mockRestore()
    expect(ok).toBe(true)
    const stored = getStoredBudget()
    expect(stored.recurring).toEqual([INTERNET])
    expect(stored.expenses).toEqual([
      internetPaid,
      { id: 2, dayKey: "2026-09-05", amount: 3_000_000, note: "Tiền nhà", tag: TAG_RENT },
      OLDER,
    ])
    expect(stored.expenses[1]).not.toHaveProperty("recurringId")
    expect(toast.success).toHaveBeenCalledWith("Đã xoá khoản định kỳ")
  })

  it("does not count the deleted template's expenses for a new template that reuses its id", async () => {
    const internetPaid: Expense = { id: 3, dayKey: "2026-09-06", amount: 250_000, tag: null, recurringId: 2 }
    setStoredBudget({ ...getStoredBudget(), expenses: [internetPaid, OLDER] })
    const result = await renderBudget()

    run(() => result.current.removeRecurring(INTERNET))
    run(() => result.current.addRecurring({ name: "Netflix", amount: 260_000, tag: null }))

    // nextId = id lớn nhất + 1: Netflix lấy lại id 2 của Internet.
    expect(getStoredBudget().recurring).toEqual([RENT, { id: 2, name: "Netflix", amount: 260_000, tag: null }])
    expect(getStoredBudget().expenses.some((e) => e.recurringId === 2)).toBe(false)
  })

  it("keeps the template and its expenses linked when the delete cannot be saved", async () => {
    setStoredBudget({ ...getStoredBudget(), expenses: [RENT_PAID, OLDER] })
    const result = await renderBudget()
    const spy = failNextWrite()

    const ok = run(() => result.current.removeRecurring(RENT))
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().recurring).toEqual([RENT, INTERNET])
    expect(getStoredBudget().expenses).toEqual([RENT_PAID, OLDER])
    expect(result.current.recurring).toEqual([RENT, INTERNET])
    expect(toast.error).toHaveBeenCalledWith("Không thể xoá khoản định kỳ. Vui lòng thử lại.")
  })
})

describe("useBudget — ghi khoản chi định kỳ", () => {
  const TAG_RENT = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }
  const RENT = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: TAG_RENT, dueDay: 5 }
  const OLDER: Expense = { id: 1, dayKey: "2026-09-01", amount: 30_000, tag: null }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderBudget() {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, recurring: [RENT], expenses: [OLDER] })
  })

  it("records the template as an expense on the given day, with the amount and tag given, first in the list", async () => {
    const result = await renderBudget()

    const ok = run(() =>
      result.current.recordRecurring(RENT, { dayKey: "2026-09-05", amount: 3_100_000, tag: TAG_RENT })
    )

    expect(ok).toBe(true)
    const recorded = { id: 2, dayKey: "2026-09-05", amount: 3_100_000, note: "Tiền nhà", tag: TAG_RENT, recurringId: 1 }
    expect(getStoredBudget().expenses).toEqual([recorded, OLDER])
    expect(result.current.expenses).toEqual([recorded, OLDER])
    // Ghi số đã sửa chỉ cho lần này — mẫu giữ nguyên số tiền điền sẵn.
    expect(getStoredBudget().recurring).toEqual([RENT])
    expect(toast.success).toHaveBeenCalledWith('Đã ghi "Tiền nhà"')
  })

  it("refuses to record a template twice in a month, even when another tab recorded it a moment ago", async () => {
    const result = await renderBudget()
    // Tab khác vừa ghi Tiền nhà tháng này — tab này chưa kịp đọc lại nên vẫn hiện nút "Ghi".
    const fromOtherTab = {
      id: 2,
      dayKey: "2026-09-03",
      amount: 3_000_000,
      note: "Tiền nhà",
      tag: TAG_RENT,
      recurringId: 1,
    }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...getStoredBudget(), expenses: [fromOtherTab, OLDER] })
    )

    const ok = run(() =>
      result.current.recordRecurring(RENT, { dayKey: "2026-09-05", amount: 3_000_000, tag: TAG_RENT })
    )

    expect(ok).toBe(false)
    expect(getStoredBudget().expenses).toEqual([fromOtherTab, OLDER])
    expect(toast.error).toHaveBeenCalledWith('"Tiền nhà" đã ghi tháng này.')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("records the template again in a new month", async () => {
    const august = { id: 2, dayKey: "2026-08-05", amount: 3_000_000, note: "Tiền nhà", tag: TAG_RENT, recurringId: 1 }
    setStoredBudget({ ...getStoredBudget(), expenses: [august, OLDER] })
    const result = await renderBudget()

    const ok = run(() =>
      result.current.recordRecurring(RENT, { dayKey: "2026-09-05", amount: 3_000_000, tag: TAG_RENT })
    )

    expect(ok).toBe(true)
    expect(getStoredBudget().expenses.map((e) => e.id)).toEqual([3, 2, 1])
  })

  it("refuses to record a template that changed or was deleted elsewhere", async () => {
    const result = await renderBudget()
    const input = { dayKey: "2026-09-05", amount: 3_000_000, tag: TAG_RENT }

    act(() => setStoredBudget({ ...getStoredBudget(), recurring: [{ ...RENT, name: "Tiền phòng" }] }))
    expect(run(() => result.current.recordRecurring(RENT, input))).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Khoản định kỳ này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")

    act(() => setStoredBudget({ ...getStoredBudget(), recurring: [] }))
    expect(run(() => result.current.recordRecurring(RENT, input))).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy khoản định kỳ này nữa.")

    expect(getStoredBudget().expenses).toEqual([OLDER])
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("keeps the expenses as they were when the record cannot be saved", async () => {
    const result = await renderBudget()
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    const ok = run(() =>
      result.current.recordRecurring(RENT, { dayKey: "2026-09-05", amount: 3_000_000, tag: TAG_RENT })
    )
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().expenses).toEqual([OLDER])
    expect(result.current.expenses).toEqual([OLDER])
    expect(toast.error).toHaveBeenCalledWith("Không thể ghi khoản chi. Vui lòng thử lại.")
    expect(toast.success).not.toHaveBeenCalled()
  })
})
