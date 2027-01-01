import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"

import { useFinance } from "@/lib/finance/use-finance"
import {
  DEFAULT_FINANCE_STATE,
  FINANCE_STORAGE_KEY,
  applyCardBalanceDelta,
  applySavingsFundDelta,
  getStoredFinance,
  setStoredFinance,
  type FinanceState,
} from "@/lib/finance/finance-storage"
import { resolveFundRef } from "@/lib/finance/fund-ref"
import { dayKey } from "@/lib/date"
import type { CreditCard } from "@/lib/finance/types"
import { CAR_GOAL_FUND_KEY, findCarGoalFund, getCarGoalFundId, setCarGoalFundId } from "@/lib/goals/car-goal-storage"
import { BUDGET_STORAGE_KEY, DEFAULT_BUDGET_STATE, getStoredBudget, setStoredBudget } from "@/lib/budget/budget-storage"
import { totalExpensesForMonth } from "@/lib/budget/budget-calculations"
import type { Expense } from "@/lib/budget/types"
import { useBudget } from "@/lib/budget/use-budget"
import { toast } from "sonner"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

// Quỹ mà mục tiêu mua xe đang gắn — tìm đúng như trang Mục tiêu.
function carGoalFundName(): string | null {
  return findCarGoalFund(getStoredFinance().savings, getCarGoalFundId())?.name ?? null
}

// id của quỹ đang mang tên này trong finance-data, đọc ngay lúc gọi — hook nhận id quỹ như UI gửi.
function fundIdOf(name: string): string {
  return getStoredFinance().savings.find((f) => f.name === name)?.id ?? `không có quỹ ${name}`
}

// Id của thẻ đang lưu mang tên này — như hộp Sửa/Trả/Xoá giữ id của thẻ được bấm.
function cardIdOf(name: string): string {
  return getStoredFinance().cards.find((c) => c.name === name)?.id ?? `không có thẻ ${name}`
}

function goldStoreIdOf(name: string): string {
  return getStoredFinance().goldStores.find((s) => s.name === name)?.id ?? `không có cửa hàng vàng ${name}`
}

function silverStoreIdOf(name: string): string {
  return getStoredFinance().silverStores.find((s) => s.name === name)?.id ?? `không có cửa hàng bạc ${name}`
}

// Giá theo ngày của 1 cửa hàng vừa được gõ giá hôm nay (thêm cửa hàng có giá, hay gõ ô giá): đúng 1 điểm, ngày hôm nay
// theo giờ máy lúc chạy test.
function todayHistory(price: number) {
  return [{ day: dayKey(), price }]
}

// Hộp xác nhận xoá luôn mở trên bản khoản chi đang lưu — test lấy đúng bản đó như UI.
function openedExpense(id: number): Expense {
  const expense = getStoredBudget().expenses.find((e) => e.id === id)
  if (!expense) throw new Error(`Không có khoản chi id ${id}`)
  return expense
}

describe("useFinance", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("seeds an empty state when localStorage is empty", async () => {
    const { result } = renderHook(() => useFinance())

    await waitFor(() => expect(result.current.savings).toEqual(DEFAULT_FINANCE_STATE.savings))
    expect(result.current.cards).toEqual([])
    expect(result.current.gold).toEqual([])
    expect(result.current.goldStores).toEqual([])
    expect(result.current.invests).toEqual([])
  })

  it("reports hydrated once the real data loads", async () => {
    // Cần cho các consumer (vd. OverviewView's net-worth-snapshot effect) biết được lúc nào
    // dữ liệu tài chính đã tải xong THẬT, để không lỡ dùng giá trị mặc định (0đ) trước khi kịp
    // hydrate — đúng mẫu `hydrated` đã có ở useStudy().
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ ABC", name: "Quỹ ABC", amount: 1, target: 2 }],
    })
    const { result } = renderHook(() => useFinance())

    await waitFor(() => expect(result.current.hydrated).toBe(true))
    expect(result.current.savings).toHaveLength(1)
  })

  it("addSavingsFund appends a fund and persists it", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 })
    })

    expect(result.current.savings).toHaveLength(1)
    expect(result.current.savings[0].name).toBe("Quỹ dự phòng")
    expect(getStoredFinance().savings).toHaveLength(1)
    // Quỹ mới nhận 1 id mới (không dựng từ tên), lưu cùng quỹ.
    const { id } = result.current.savings[0]
    expect(id).toEqual(expect.any(String))
    expect(id.startsWith("legacy:")).toBe(false)
    expect(getStoredFinance().savings[0].id).toBe(id)
  })

  it("addSavingsFund never reuses the id of a fund deleted before, even under the same name", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ A", amount: 1, target: 2 })
    })
    const firstId = result.current.savings[0].id
    act(() => {
      result.current.removeSavingsFund(result.current.savings[0].id)
    })
    act(() => {
      result.current.addSavingsFund({ name: "Quỹ A", amount: 3, target: 4 })
    })

    expect(result.current.savings).toHaveLength(1)
    expect(result.current.savings[0].id).not.toBe(firstId)
  })

  it("updateSavingsFund replaces the matching fund's fields, keyed by its id", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 })
    })
    const { id } = result.current.savings[0]
    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ dự phòng"), {
        name: "Quỹ khẩn cấp",
        amount: 8_000_000,
        target: 25_000_000,
      })
    })

    // Đổi tên giữ nguyên id: lịch sử trỏ tới quỹ bằng id vẫn khớp.
    expect(result.current.savings).toHaveLength(1)
    expect(result.current.savings[0]).toEqual({
      id,
      name: "Quỹ khẩn cấp",
      amount: 8_000_000,
      target: 25_000_000,
    })
    expect(getStoredFinance().savings[0].amount).toBe(8_000_000)
  })

  it("updateSavingsFund and removeSavingsFund still find a fund renamed in another tab meanwhile", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [{ id: "f1", name: "Quỹ A", amount: 1, target: 2 }] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))
    // Tab khác vừa đổi tên quỹ: ghi thẳng, chưa bắn sự kiện — hộp "Sửa quỹ" ở tab này vẫn mở với tên cũ.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...getStoredFinance(), savings: [{ id: "f1", name: "Quỹ A2", amount: 1, target: 2 }] })
    )

    act(() => result.current.updateSavingsFund("f1", { name: "Quỹ B", amount: 1, target: 9 }))
    expect(getStoredFinance().savings).toEqual([{ id: "f1", name: "Quỹ B", amount: 1, target: 9 }])

    act(() => result.current.removeSavingsFund("f1"))
    expect(getStoredFinance().savings).toEqual([])
    expect(toast.success).toHaveBeenCalledWith('Đã xoá quỹ tiết kiệm "Quỹ B"')
  })

  it("updateSavingsFund keeps the car goal on the fund when it's renamed, without rewriting the link", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 }],
    })
    setCarGoalFundId("Quỹ dự phòng")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))

    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ dự phòng"), {
        name: "Quỹ khẩn cấp",
        amount: 8_000_000,
        target: 25_000_000,
      })
    })

    expect(carGoalFundName()).toBe("Quỹ khẩn cấp")
    expect(getCarGoalFundId()).toBe("Quỹ dự phòng")
  })

  it("updateSavingsFund does not touch the car-goal link when renaming an unrelated fund", async () => {
    setCarGoalFundId("Quỹ mua xe")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 })
    })
    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ dự phòng"), {
        name: "Quỹ khẩn cấp",
        amount: 8_000_000,
        target: 25_000_000,
      })
    })

    expect(getCarGoalFundId()).toBe("Quỹ mua xe")
  })

  it("updateSavingsFund renames in one write: its settlements follow the fund by id, untouched", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      settlements: [
        {
          id: 1,
          month: "2026-09",
          at: "2026-09-30T00:00:00.000Z",
          direction: "deposit",
          amount: 50_000,
          fundId: "legacy:Quỹ dự phòng",
          fundName: "Quỹ dự phòng",
          fundAmountBefore: 0,
          fundAmountAfter: 50_000,
        },
      ],
    })
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))
    const spy = vi.spyOn(Storage.prototype, "setItem")
    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ dự phòng"), {
        name: "Quỹ khẩn cấp",
        amount: 8_000_000,
        target: 25_000_000,
      })
    })
    const budgetWrites = spy.mock.calls.filter(([key]) => key === BUDGET_STORAGE_KEY)
    spy.mockRestore()

    expect(budgetWrites).toHaveLength(0)
    expect(resolveFundRef(getStoredBudget().settlements[0], getStoredFinance().savings)).toEqual({
      fundName: "Quỹ khẩn cấp",
      fundDeleted: false,
    })
  })

  it("removeSavingsFund deletes only the matching fund", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ A", amount: 1, target: 2 })
    })
    act(() => {
      result.current.addSavingsFund({ name: "Quỹ B", amount: 3, target: 4 })
    })
    act(() => {
      result.current.removeSavingsFund(fundIdOf("Quỹ A"))
    })

    expect(result.current.savings).toHaveLength(1)
    expect(result.current.savings[0].name).toBe("Quỹ B")
  })

  it("addCard appends a card", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" })
    })

    expect(result.current.cards).toHaveLength(1)
    expect(result.current.cards[0].balance).toBe(2_000_000)
    expect(result.current.cards[0].id).toEqual(expect.any(String))
    expect(getStoredFinance().cards[0].id).toBe(result.current.cards[0].id)
  })

  it("addCard never reuses the id of a card deleted before, even under the same name", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 1, min: 1, limit: 1, due: "1" })
    })
    const firstId = result.current.cards[0].id
    act(() => {
      result.current.removeCard(cardIdOf("Thẻ A"))
    })
    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2, min: 2, limit: 2, due: "2" })
    })

    expect(result.current.cards).toHaveLength(1)
    expect(result.current.cards[0].id).not.toBe(firstId)
  })

  it("payCard lowers the debt and refuses a payment larger than the debt instead of dropping the rest", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" })
    })
    let paid: boolean | undefined
    act(() => {
      paid = result.current.payCard(cardIdOf("Thẻ A"), 500_000)
    })
    expect(paid).toBe(true)
    expect(result.current.cards[0].balance).toBe(1_500_000)

    act(() => {
      paid = result.current.payCard(cardIdOf("Thẻ A"), 10_000_000)
    })
    expect(paid).toBe(false)
    expect(result.current.cards[0].balance).toBe(1_500_000)
    expect(toast.error).toHaveBeenCalledWith('Thẻ "Thẻ A" chỉ còn nợ 1.500.000 ₫.')
  })

  it("updateCard, removeCard and payCard still find a card renamed in another tab meanwhile", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      cards: [{ id: "c1", name: "Visa", balance: 1_000, min: 0, limit: 10_000, due: "5" }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toHaveLength(1))
    // Tab khác vừa đổi tên thẻ: ghi thẳng, chưa bắn sự kiện — các hộp ở tab này vẫn mở với tên cũ.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...getStoredFinance(),
        cards: [{ id: "c1", name: "Visa 2", balance: 1_000, min: 0, limit: 10_000, due: "5" }],
      })
    )

    let paid = false
    act(() => {
      paid = result.current.payCard("c1", 400)
    })
    expect(paid).toBe(true)
    expect(toast.success).toHaveBeenCalledWith('Đã ghi nhận thanh toán cho thẻ "Visa 2"')

    act(() =>
      result.current.updateCard("c1", { name: "Visa Gold", balance: 0, min: 0, limit: 20_000, due: "6" }, false)
    )
    expect(getStoredFinance().cards).toEqual([
      { id: "c1", name: "Visa Gold", balance: 600, min: 0, limit: 20_000, due: "6" },
    ])

    act(() => result.current.removeCard("c1"))
    expect(getStoredFinance().cards).toEqual([])
    expect(toast.success).toHaveBeenCalledWith('Đã xoá thẻ tín dụng "Visa Gold"')
  })

  it("updateCard replaces the matching card's fields, keyed by its id", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" })
    })
    const { id } = result.current.cards[0]
    act(() => {
      result.current.updateCard(cardIdOf("Thẻ A"), {
        name: "Thẻ A Visa",
        balance: 1_000_000,
        min: 100_000,
        limit: 15_000_000,
        due: "20",
      })
    })

    expect(result.current.cards).toHaveLength(1)
    expect(result.current.cards[0]).toEqual({
      id,
      name: "Thẻ A Visa",
      balance: 1_000_000,
      min: 100_000,
      limit: 15_000_000,
      due: "20",
    })
    expect(getStoredFinance().cards[0].limit).toBe(15_000_000)
  })

  it("removeCard deletes only the matching card", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 1, min: 1, limit: 1, due: "1" })
    })
    act(() => {
      result.current.addCard({ name: "Thẻ B", balance: 2, min: 2, limit: 2, due: "2" })
    })
    act(() => {
      result.current.removeCard(cardIdOf("Thẻ A"))
    })

    expect(result.current.cards).toHaveLength(1)
    expect(result.current.cards[0].name).toBe("Thẻ B")
  })

  it("addGoldStore appends a store and persists it", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })

    const added = { id: expect.any(String), name: "SJC", price: "935.000", history: todayHistory(935_000) }
    expect(result.current.goldStores).toEqual([added])
    expect(getStoredFinance().goldStores).toEqual([added])
  })

  it("addGoldStore refuses to add a store whose name already exists", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "800.000" })
    })

    expect(result.current.goldStores).toEqual([
      { id: expect.any(String), name: "SJC", price: "935.000", history: todayHistory(935_000) },
    ])
  })

  it("addGoldStore and addSilverStore never reuse the id of a store deleted before, even under the same name", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
      result.current.addSilverStore({ name: "SJC", price: "2.000.000" })
    })
    const firstGoldId = result.current.goldStores[0].id
    const firstSilverId = result.current.silverStores[0].id
    expect(firstGoldId).not.toBe(firstSilverId)
    act(() => {
      result.current.removeGoldStore(firstGoldId)
      result.current.removeSilverStore(firstSilverId)
    })
    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "940.000" })
      result.current.addSilverStore({ name: "SJC", price: "2.100.000" })
    })

    expect(result.current.goldStores).toHaveLength(1)
    expect(result.current.goldStores[0].id).not.toBe(firstGoldId)
    expect(result.current.silverStores).toHaveLength(1)
    expect(result.current.silverStores[0].id).not.toBe(firstSilverId)
  })

  it("setGoldStorePrice updates and persists just that store's price", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.setGoldStorePrice(goldStoreIdOf("SJC"), "950.000")
    })

    // Cùng ngày với lúc thêm: điểm hôm nay bị ghi đè bằng giá vừa gõ, không thêm điểm.
    const priced = { id: expect.any(String), name: "SJC", price: "950.000", history: todayHistory(950_000) }
    expect(result.current.goldStores).toEqual([priced])
    expect(getStoredFinance().goldStores).toEqual([priced])
  })

  it("updateGoldStore renames a store, keyed by its id, keeping its id and its stored price", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    const id = result.current.goldStores[0].id
    act(() => {
      result.current.updateGoldStore(id, { name: "SJC 9999", price: "940.000" })
    })

    expect(result.current.goldStores).toEqual([
      { id, name: "SJC 9999", price: "935.000", history: todayHistory(935_000) },
    ])
  })

  it("setGoldStorePrice, updateGoldStore and removeGoldStore still find a store renamed in another tab meanwhile", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }],
      goldStores: [
        { id: "s1", name: "SJC", price: "935.000" },
        { id: "s2", name: "PNJ", price: "800.000" },
      ],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(2))
    // Tab khác vừa đổi tên cả 2 cửa hàng (đổi luôn `store` của lần mua): ghi thẳng, chưa bắn sự kiện.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...getStoredFinance(),
        gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC HN" }],
        goldStores: [
          { id: "s1", name: "SJC HN", price: "935.000" },
          { id: "s2", name: "PNJ Q1", price: "800.000" },
        ],
      })
    )

    act(() => {
      result.current.setGoldStorePrice("s1", "950.000")
    })
    const history = todayHistory(950_000)
    expect(getStoredFinance().goldStores[0]).toEqual({ id: "s1", name: "SJC HN", price: "950.000", history })

    act(() => {
      result.current.updateGoldStore("s1", { name: "SJC 9999", price: "950.000" })
    })
    expect(getStoredFinance().goldStores[0]).toEqual({ id: "s1", name: "SJC 9999", price: "950.000", history })
    // Lần mua đi theo tên đang lưu của cửa hàng, không theo tên cũ lúc mở hộp.
    expect(getStoredFinance().gold[0].store).toBe("SJC 9999")
    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật cửa hàng "SJC 9999"')

    act(() => {
      result.current.removeGoldStore("s1")
    })
    expect(toast.error).toHaveBeenCalledWith(
      'Không thể xoá "SJC 9999" vì vẫn còn giao dịch mua vàng gắn với cửa hàng này.'
    )
    act(() => {
      result.current.removeGoldStore("s2")
    })
    expect(getStoredFinance().goldStores.map((s) => s.id)).toEqual(["s1"])
    expect(toast.success).toHaveBeenCalledWith('Đã xoá cửa hàng "PNJ Q1"')
  })

  it("updateGoldStore cascades the new name to every purchase referencing the old store", async () => {
    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    act(() => {
      result.current.updateGoldStore(goldStoreIdOf("SJC"), { name: "SJC 9999", price: "940.000" })
    })

    expect(result.current.gold[0].store).toBe("SJC 9999")
  })

  it("updateGoldStore leaves purchases from unrelated stores untouched", async () => {
    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.addGoldStore({ name: "PNJ", price: "800.000" })
    })
    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "PNJ" })
    })
    act(() => {
      result.current.updateGoldStore(goldStoreIdOf("SJC"), { name: "SJC 9999", price: "940.000" })
    })

    expect(result.current.gold[0].store).toBe("PNJ")
  })

  it("removeGoldStore deletes a store that has no purchases attached", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.removeGoldStore(goldStoreIdOf("SJC"))
    })

    expect(result.current.goldStores).toEqual([])
  })

  it("removeGoldStore refuses to delete a store that still has purchases attached", async () => {
    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    act(() => {
      result.current.removeGoldStore(goldStoreIdOf("SJC"))
    })

    expect(result.current.goldStores).toEqual([
      { id: expect.any(String), name: "SJC", price: "935.000", history: [{ day: "2026-08-10", price: 935_000 }] },
    ])
  })

  it("addGold prepends a purchase with a generated id", async () => {
    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })

    expect(result.current.gold).toHaveLength(1)
    expect(result.current.gold[0]).toMatchObject({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    expect(typeof result.current.gold[0].id).toBe("number")
  })

  it("removeGold deletes only the matching purchase", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    vi.setSystemTime(new Date(2026, 7, 10, 9, 5))
    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 10, buy: 910_000, store: "SJC" })
    })
    expect(result.current.gold).toHaveLength(2)

    const idToRemove = result.current.gold[1].id
    act(() => {
      result.current.removeGold(idToRemove)
    })

    expect(result.current.gold).toHaveLength(1)
    expect(result.current.gold[0].phan).toBe(10)
  })

  it("updateGold replaces the matching purchase's fields, keyed by its id", async () => {
    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    const id = result.current.gold[0].id

    act(() => {
      result.current.updateGold(id, { date: "12/08/2026", phan: 25, buy: 950_000, store: "SJC" })
    })

    expect(result.current.gold).toHaveLength(1)
    expect(result.current.gold[0]).toEqual({
      id,
      date: "12/08/2026",
      phan: 25,
      buy: 950_000,
      store: "SJC",
    })
    expect(getStoredFinance().gold[0].buy).toBe(950_000)
  })

  it("addGold assigns distinct ids to two purchases added at the exact same instant", async () => {
    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 10, buy: 910_000, store: "SJC" })
    })

    expect(result.current.gold).toHaveLength(2)
    expect(result.current.gold[0].id).not.toBe(result.current.gold[1].id)
  })

  it("addInvest appends an investment with a generated id", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })

    expect(result.current.invests).toHaveLength(1)
    expect(result.current.invests[0]).toMatchObject({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    expect(typeof result.current.invests[0].id).toBe("number")
  })

  it("addInvest assigns distinct ids to two investments added at the exact same instant", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })
    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    act(() => {
      result.current.addInvest({ name: "Quỹ trái phiếu", cost: 5_000_000, value: 5_200_000 })
    })

    expect(result.current.invests).toHaveLength(2)
    expect(result.current.invests[0].id).not.toBe(result.current.invests[1].id)
  })

  it("updateInvest replaces the matching investment's fields, keyed by its id", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })
    const id = result.current.invests[0].id

    act(() => {
      result.current.updateInvest(id, { name: "Quỹ cổ phiếu FPT", cost: 11_000_000, value: 13_500_000 })
    })

    expect(result.current.invests).toHaveLength(1)
    expect(result.current.invests[0]).toEqual({
      id,
      name: "Quỹ cổ phiếu FPT",
      cost: 11_000_000,
      value: 13_500_000,
    })
    expect(getStoredFinance().invests[0].value).toBe(13_500_000)
  })

  it("removeInvest deletes only the matching investment", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })
    act(() => {
      result.current.addInvest({ name: "Quỹ trái phiếu", cost: 5_000_000, value: 5_200_000 })
    })
    expect(result.current.invests).toHaveLength(2)

    const idToRemove = result.current.invests[0].id
    act(() => {
      result.current.removeInvest(idToRemove)
    })

    expect(result.current.invests).toHaveLength(1)
    expect(result.current.invests[0].name).toBe("Quỹ trái phiếu")
  })

  it("replaceFinance overwrites the whole state and persists it, e.g. after restoring a backup", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    const restored = {
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ mới", name: "Quỹ mới", amount: 1, target: 2 }],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "935.000" }],
    }
    act(() => {
      result.current.replaceFinance(restored)
    })

    expect(result.current.savings).toEqual(restored.savings)
    expect(getStoredFinance().goldStores).toEqual([{ id: "legacy:SJC", name: "SJC", price: "935.000" }])
  })

  it("getStoredFinance falls back to defaults when localStorage has corrupted JSON", () => {
    window.localStorage.setItem(FINANCE_STORAGE_KEY, "{not valid json")

    expect(getStoredFinance()).toEqual(DEFAULT_FINANCE_STATE)
  })
})

describe("useFinance toast notifications", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("addSavingsFund shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 })
    })

    expect(toast.success).toHaveBeenCalledWith('Đã thêm quỹ tiết kiệm "Quỹ dự phòng"')
  })

  it("addSavingsFund shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith('Không thể thêm quỹ tiết kiệm "Quỹ dự phòng". Vui lòng thử lại.')
    expect(result.current.savings).toEqual([])
  })

  it("updateSavingsFund shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 })
    })
    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ dự phòng"), {
        name: "Quỹ khẩn cấp",
        amount: 8_000_000,
        target: 25_000_000,
      })
    })

    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật quỹ tiết kiệm "Quỹ khẩn cấp"')
  })

  it("updateSavingsFund shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 })
    })

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ dự phòng"), {
        name: "Quỹ khẩn cấp",
        amount: 8_000_000,
        target: 25_000_000,
      })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith('Không thể cập nhật quỹ tiết kiệm "Quỹ khẩn cấp". Vui lòng thử lại.')
    expect(result.current.savings[0].name).toBe("Quỹ dự phòng")
  })

  it("removeSavingsFund shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ A", amount: 1, target: 2 })
    })
    act(() => {
      result.current.removeSavingsFund(fundIdOf("Quỹ A"))
    })

    expect(toast.success).toHaveBeenCalledWith('Đã xoá quỹ tiết kiệm "Quỹ A"')
  })

  it("removeSavingsFund shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ A", amount: 1, target: 2 })
    })

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.removeSavingsFund(fundIdOf("Quỹ A"))
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith('Không thể xoá quỹ tiết kiệm "Quỹ A". Vui lòng thử lại.')
    expect(result.current.savings).toHaveLength(1)
  })

  it("addCard shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 1, min: 1, limit: 1, due: "1" })
    })

    expect(toast.success).toHaveBeenCalledWith('Đã thêm thẻ tín dụng "Thẻ A"')
  })

  it("addCard shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 1, min: 1, limit: 1, due: "1" })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith('Không thể thêm thẻ tín dụng "Thẻ A". Vui lòng thử lại.')
    expect(result.current.cards).toEqual([])
  })

  it("updateCard shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" })
    })
    act(() => {
      result.current.updateCard(cardIdOf("Thẻ A"), {
        name: "Thẻ A Visa",
        balance: 1_000_000,
        min: 100_000,
        limit: 15_000_000,
        due: "20",
      })
    })

    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật thẻ tín dụng "Thẻ A Visa"')
  })

  it("updateCard shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" })
    })

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.updateCard(cardIdOf("Thẻ A"), {
        name: "Thẻ A Visa",
        balance: 1_000_000,
        min: 100_000,
        limit: 15_000_000,
        due: "20",
      })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith('Không thể cập nhật thẻ tín dụng "Thẻ A Visa". Vui lòng thử lại.')
    expect(result.current.cards[0].name).toBe("Thẻ A")
  })

  it("payCard shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" })
    })
    act(() => {
      result.current.payCard(cardIdOf("Thẻ A"), 500_000)
    })

    expect(toast.success).toHaveBeenCalledWith('Đã ghi nhận thanh toán cho thẻ "Thẻ A"')
  })

  it("payCard shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" })
    })

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.payCard(cardIdOf("Thẻ A"), 500_000)
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith("Không thể ghi nhận thanh toán. Vui lòng thử lại.")
    expect(result.current.cards[0].balance).toBe(2_000_000)
  })

  it("removeCard shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 1, min: 1, limit: 1, due: "1" })
    })
    act(() => {
      result.current.removeCard(cardIdOf("Thẻ A"))
    })

    expect(toast.success).toHaveBeenCalledWith('Đã xoá thẻ tín dụng "Thẻ A"')
  })

  it("removeCard shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 1, min: 1, limit: 1, due: "1" })
    })

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.removeCard(cardIdOf("Thẻ A"))
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith('Không thể xoá thẻ tín dụng "Thẻ A". Vui lòng thử lại.')
    expect(result.current.cards).toHaveLength(1)
  })

  it("addGold shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })

    expect(toast.success).toHaveBeenCalledWith("Đã thêm lần mua vàng ngày 10/08/2026")
  })

  it("addGold shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith("Không thể thêm lần mua vàng. Vui lòng thử lại.")
    expect(result.current.gold).toEqual([])
  })

  it("updateGold shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    const id = result.current.gold[0].id

    act(() => {
      result.current.updateGold(id, { date: "12/08/2026", phan: 25, buy: 950_000, store: "SJC" })
    })

    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật giao dịch vàng ngày 12/08/2026")
  })

  it("updateGold shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    const id = result.current.gold[0].id

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.updateGold(id, { date: "12/08/2026", phan: 25, buy: 950_000, store: "SJC" })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith("Không thể cập nhật giao dịch vàng. Vui lòng thử lại.")
    expect(result.current.gold[0].date).toBe("10/08/2026")
  })

  it("removeGold shows a success toast with the purchase's date when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    const id = result.current.gold[0].id

    act(() => {
      result.current.removeGold(id)
    })

    expect(toast.success).toHaveBeenCalledWith("Đã xoá giao dịch vàng ngày 10/08/2026")
  })

  it("removeGold shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.gold).toEqual([]))

    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    const id = result.current.gold[0].id

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.removeGold(id)
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith("Không thể xoá giao dịch vàng. Vui lòng thử lại.")
    expect(result.current.gold).toHaveLength(1)
  })

  it("addInvest shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })

    expect(toast.success).toHaveBeenCalledWith('Đã thêm khoản đầu tư "Quỹ cổ phiếu"')
  })

  it("addInvest shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith("Không thể thêm khoản đầu tư. Vui lòng thử lại.")
    expect(result.current.invests).toEqual([])
  })

  it("updateInvest shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })
    const id = result.current.invests[0].id

    act(() => {
      result.current.updateInvest(id, { name: "Quỹ cổ phiếu FPT", cost: 11_000_000, value: 13_500_000 })
    })

    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật khoản đầu tư "Quỹ cổ phiếu FPT"')
  })

  it("updateInvest shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })
    const id = result.current.invests[0].id

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.updateInvest(id, { name: "Quỹ cổ phiếu FPT", cost: 11_000_000, value: 13_500_000 })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith("Không thể cập nhật khoản đầu tư. Vui lòng thử lại.")
    expect(result.current.invests[0].name).toBe("Quỹ cổ phiếu")
  })

  it("removeInvest shows a success toast with the investment's name when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })
    const id = result.current.invests[0].id

    act(() => {
      result.current.removeInvest(id)
    })

    expect(toast.success).toHaveBeenCalledWith('Đã xoá khoản đầu tư "Quỹ cổ phiếu"')
  })

  it("removeInvest shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.invests).toEqual([]))

    act(() => {
      result.current.addInvest({ name: "Quỹ cổ phiếu", cost: 10_000_000, value: 12_000_000 })
    })
    const id = result.current.invests[0].id

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.removeInvest(id)
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith("Không thể xoá khoản đầu tư. Vui lòng thử lại.")
    expect(result.current.invests).toHaveLength(1)
  })

  it("setGoldStorePrice does not throw and leaves the price unchanged when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "900.000" })
    })

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    expect(() => {
      act(() => {
        result.current.setGoldStorePrice(goldStoreIdOf("SJC"), "935.000")
      })
    }).not.toThrow()
    spy.mockRestore()

    expect(result.current.goldStores).toEqual([
      { id: expect.any(String), name: "SJC", price: "900.000", history: todayHistory(900_000) },
    ])
  })

  it("addGoldStore shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })

    expect(toast.success).toHaveBeenCalledWith('Đã thêm cửa hàng "SJC"')
  })

  it("addGoldStore shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith('Không thể thêm cửa hàng "SJC". Vui lòng thử lại.')
    expect(result.current.goldStores).toEqual([])
  })

  it("addGoldStore shows an error toast when the name is already taken", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "800.000" })
    })

    expect(toast.error).toHaveBeenCalledWith('Đã có cửa hàng tên "SJC". Vui lòng chọn tên khác.')
  })

  it("updateGoldStore refuses to rename a store to a name another store already has", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.addGoldStore({ name: "PNJ", price: "800.000" })
    })
    act(() => {
      result.current.updateGoldStore(goldStoreIdOf("PNJ"), { name: "SJC", price: "900.000" })
    })

    expect(toast.error).toHaveBeenCalledWith('Đã có cửa hàng tên "SJC". Vui lòng chọn tên khác.')
    expect(result.current.goldStores).toEqual([
      { id: expect.any(String), name: "SJC", price: "935.000", history: todayHistory(935_000) },
      { id: expect.any(String), name: "PNJ", price: "800.000", history: todayHistory(800_000) },
    ])
  })

  it("updateGoldStore leaves the price to setGoldStorePrice, even when the name stays the same", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.updateGoldStore(goldStoreIdOf("SJC"), { name: "SJC", price: "950.000" })
    })

    // Giá theo ngày cũng không đổi: hộp "Sửa" không phải lần gõ giá.
    expect(result.current.goldStores).toEqual([
      { id: expect.any(String), name: "SJC", price: "935.000", history: todayHistory(935_000) },
    ])
  })

  it("updateGoldStore keeps a price typed in another tab while the rename box was open", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [{ id: "legacy:SJC", name: "SJC", price: "935.000" }] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))
    // Tab khác vừa gõ giá mới: ghi thẳng, chưa bắn sự kiện.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...getStoredFinance(), goldStores: [{ id: "legacy:SJC", name: "SJC", price: "960.000" }] })
    )

    act(() => {
      result.current.updateGoldStore(goldStoreIdOf("SJC"), { name: "SJC 9999", price: "935.000" })
    })

    expect(getStoredFinance().goldStores).toEqual([{ id: "legacy:SJC", name: "SJC 9999", price: "960.000" }])
  })

  it("updateGoldStore and removeGoldStore say the store is gone when another tab deleted it; a price typed then is dropped", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [{ id: "legacy:SJC", name: "SJC", price: "935.000" }] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ ...getStoredFinance(), goldStores: [] }))

    act(() => {
      result.current.updateGoldStore("legacy:SJC", { name: "SJC 9999", price: "935.000" })
    })
    act(() => {
      result.current.removeGoldStore("legacy:SJC")
    })
    act(() => {
      result.current.setGoldStorePrice("legacy:SJC", "950.000")
    })

    expect(getStoredFinance().goldStores).toEqual([])
    expect(toast.error).toHaveBeenCalledTimes(2)
    expect(toast.error).toHaveBeenNthCalledWith(
      1,
      "Không tìm thấy cửa hàng này nữa — có thể cửa hàng vừa bị xoá ở nơi khác."
    )
    expect(toast.error).toHaveBeenNthCalledWith(
      2,
      "Không tìm thấy cửa hàng này nữa — có thể cửa hàng vừa bị xoá ở nơi khác."
    )
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("updateGoldStore shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.updateGoldStore(goldStoreIdOf("SJC"), { name: "SJC 9999", price: "940.000" })
    })

    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật cửa hàng "SJC 9999"')
  })

  it("updateGoldStore shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.updateGoldStore(goldStoreIdOf("SJC"), { name: "SJC 9999", price: "940.000" })
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith('Không thể cập nhật cửa hàng "SJC 9999". Vui lòng thử lại.')
    expect(result.current.goldStores).toEqual([
      { id: expect.any(String), name: "SJC", price: "935.000", history: todayHistory(935_000) },
    ])
  })

  it("removeGoldStore shows a success toast when the write succeeds", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.removeGoldStore(goldStoreIdOf("SJC"))
    })

    expect(toast.success).toHaveBeenCalledWith('Đã xoá cửa hàng "SJC"')
  })

  it("removeGoldStore shows an error toast and does not update state when storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => {
      result.current.removeGoldStore(goldStoreIdOf("SJC"))
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith('Không thể xoá cửa hàng "SJC". Vui lòng thử lại.')
    expect(result.current.goldStores).toEqual([
      { id: expect.any(String), name: "SJC", price: "935.000", history: todayHistory(935_000) },
    ])
  })

  it("removeGoldStore shows an error toast when the store still has purchases attached", async () => {
    vi.setSystemTime(new Date(2026, 7, 10, 9, 0))
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.addGold({ date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" })
    })
    act(() => {
      result.current.removeGoldStore(goldStoreIdOf("SJC"))
    })

    expect(toast.error).toHaveBeenCalledWith('Không thể xoá "SJC" vì vẫn còn giao dịch mua vàng gắn với cửa hàng này.')
  })
})

describe("useFinance — dữ liệu do nơi khác ghi", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("shows a purchase another tab added and keeps it when this tab edits a store price", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    // Tab khác ghi thẳng vào localStorage, trình duyệt bắn sự kiện "storage" sang tab này.
    act(() => {
      window.localStorage.setItem(
        FINANCE_STORAGE_KEY,
        JSON.stringify({
          ...DEFAULT_FINANCE_STATE,
          gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 9_000_000, store: "SJC" }],
          goldStores: [{ id: "legacy:SJC", name: "SJC", price: "" }],
        })
      )
      window.dispatchEvent(new StorageEvent("storage", { key: FINANCE_STORAGE_KEY }))
    })
    expect(result.current.gold).toHaveLength(1)

    act(() => {
      result.current.setGoldStorePrice(goldStoreIdOf("SJC"), "9.100.000")
    })

    expect(getStoredFinance().gold).toHaveLength(1)
    expect(getStoredFinance().goldStores).toEqual([
      { id: "legacy:SJC", name: "SJC", price: "9.100.000", history: todayHistory(9_100_000) },
    ])
  })

  it("shows a fund deposit made by a budget settlement and keeps it when a card is paid afterwards", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 10_000_000, target: 50_000_000 }],
      cards: [{ id: "legacy:Thẻ A", name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))

    // Trang Chi tiêu tất toán tháng: applySavingsFundDelta ghi thẳng finance-data.
    act(() => {
      applySavingsFundDelta("legacy:Quỹ A", "deposit", 2_000_000)
    })
    expect(result.current.savings[0].amount).toBe(12_000_000)

    act(() => {
      result.current.payCard(cardIdOf("Thẻ A"), 500_000)
    })

    expect(getStoredFinance().savings[0].amount).toBe(12_000_000)
    expect(getStoredFinance().cards[0].balance).toBe(1_500_000)
  })

  it("builds each write from the latest stored data, even before it has re-read", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    // Ghi thẳng, KHÔNG bắn sự kiện — mô phỏng khoảng hở trước khi hook kịp đọc lại.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        savings: [{ id: "legacy:Quỹ tab khác", name: "Quỹ tab khác", amount: 1, target: 2 }],
      })
    )
    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 1, min: 1, limit: 1, due: "1" })
    })

    expect(getStoredFinance().savings).toEqual([
      { id: "legacy:Quỹ tab khác", name: "Quỹ tab khác", amount: 1, target: 2 },
    ])
    expect(getStoredFinance().cards).toHaveLength(1)
  })
})

describe("useFinance — tên quỹ và thẻ không được trùng", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("addSavingsFund refuses a name another fund already has", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    act(() => result.current.addSavingsFund({ name: "Quỹ A", amount: 100, target: 1_000 }))
    act(() => result.current.addSavingsFund({ name: "Quỹ A", amount: 999, target: 9_999 }))

    expect(result.current.savings).toEqual([{ id: expect.any(String), name: "Quỹ A", amount: 100, target: 1_000 }])
    expect(getStoredFinance().savings).toHaveLength(1)
    expect(toast.error).toHaveBeenCalledWith('Đã có quỹ tiết kiệm tên "Quỹ A". Vui lòng chọn tên khác.')
  })

  it("updateSavingsFund refuses to rename onto another fund and touches neither the car goal nor settlements", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [
        { id: "legacy:Quỹ A", name: "Quỹ A", amount: 100, target: 1_000 },
        { id: "legacy:Quỹ B", name: "Quỹ B", amount: 200, target: 2_000 },
      ],
    })
    setCarGoalFundId("Quỹ B")
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      settlements: [
        {
          id: 1,
          month: "2026-09",
          at: "2026-09-30T00:00:00.000Z",
          direction: "deposit",
          amount: 50_000,
          fundId: "legacy:Quỹ B",
          fundName: "Quỹ B",
          fundAmountBefore: 0,
          fundAmountAfter: 50_000,
        },
      ],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(2))

    act(() => result.current.updateSavingsFund(fundIdOf("Quỹ B"), { name: "Quỹ A", amount: 200, target: 2_000 }))

    expect(result.current.savings.map((f) => f.name)).toEqual(["Quỹ A", "Quỹ B"])
    expect(getStoredFinance().savings.map((f) => f.amount)).toEqual([100, 200])
    expect(getCarGoalFundId()).toBe("Quỹ B")
    expect(getStoredBudget().settlements[0].fundName).toBe("Quỹ B")
    expect(toast.error).toHaveBeenCalledWith('Đã có quỹ tiết kiệm tên "Quỹ A". Vui lòng chọn tên khác.')
  })

  it("updateSavingsFund still saves when the name is kept (e.g. the balance-adjust modal)", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    act(() => result.current.addSavingsFund({ name: "Quỹ A", amount: 100, target: 1_000 }))
    act(() => result.current.updateSavingsFund(fundIdOf("Quỹ A"), { name: "Quỹ A", amount: 150, target: 1_000 }))

    expect(result.current.savings).toEqual([{ id: expect.any(String), name: "Quỹ A", amount: 150, target: 1_000 }])
  })

  it("addCard and updateCard refuse a name another card already has", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    act(() => result.current.addCard({ name: "Visa", balance: 1, min: 1, limit: 10, due: "5" }))
    act(() => result.current.addCard({ name: "Visa", balance: 2, min: 2, limit: 20, due: "6" }))
    act(() => result.current.addCard({ name: "Master", balance: 3, min: 3, limit: 30, due: "7" }))
    act(() => result.current.updateCard(cardIdOf("Master"), { name: "Visa", balance: 3, min: 3, limit: 30, due: "7" }))

    expect(result.current.cards.map((c) => [c.name, c.balance])).toEqual([
      ["Visa", 1],
      ["Master", 3],
    ])
    expect(toast.error).toHaveBeenCalledWith('Đã có thẻ tín dụng tên "Visa". Vui lòng chọn tên khác.')
  })
})

describe("useFinance — liên kết mục tiêu mua xe khi xoá/tạo quỹ", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("removeSavingsFund unlinks the car goal from the deleted fund", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 1, target: 2 }],
    })
    setCarGoalFundId("Quỹ mua xe")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))

    act(() => result.current.removeSavingsFund(fundIdOf("Quỹ mua xe")))

    expect(carGoalFundName()).toBeNull()
  })

  it("never writes the car-goal link: a renamed fund stays linked, a new fund under the same name does not", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [{ id: "f1", name: "Quỹ mua xe", amount: 1, target: 2 }] })
    setCarGoalFundId("f1")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))
    const spy = vi.spyOn(Storage.prototype, "setItem")

    act(() => result.current.updateSavingsFund(fundIdOf("Quỹ mua xe"), { name: "Quỹ xe mới", amount: 1, target: 2 }))
    expect(carGoalFundName()).toBe("Quỹ xe mới")

    act(() => result.current.removeSavingsFund(fundIdOf("Quỹ xe mới")))
    act(() => result.current.addSavingsFund({ name: "Quỹ xe mới", amount: 5, target: 9 }))
    expect(carGoalFundName()).toBeNull()

    const carGoalWrites = spy.mock.calls.filter(([key]) => key === CAR_GOAL_FUND_KEY)
    spy.mockRestore()
    expect(carGoalWrites).toHaveLength(0)
  })

  it("removeSavingsFund leaves the car-goal link alone when deleting another fund", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [
        { id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 1, target: 2 },
        { id: "legacy:Quỹ khác", name: "Quỹ khác", amount: 1, target: 2 },
      ],
    })
    setCarGoalFundId("Quỹ mua xe")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(2))

    act(() => result.current.removeSavingsFund(fundIdOf("Quỹ khác")))

    expect(getCarGoalFundId()).toBe("Quỹ mua xe")
  })

  it("addSavingsFund does not let a new fund inherit a car-goal link left over from a deleted fund", async () => {
    // Liên kết mồ côi: quỹ "Quỹ mua xe" đã bị xoá từ trước bản sửa này (hay đến từ 1 file sao lưu cũ).
    setCarGoalFundId("Quỹ mua xe")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    act(() => result.current.addSavingsFund({ name: "Quỹ mua xe", amount: 1, target: 2 }))

    expect(carGoalFundName()).toBeNull()
  })

  it("addSavingsFund refuses a name the linked fund already has and leaves the car-goal link alone", async () => {
    // Bị chặn vì trùng tên quỹ ĐANG tồn tại — khác liên kết mồ côi ở trên: việc gỡ liên kết chỉ được
    // chạy sau khi qua chốt chặn trùng tên, không thì 1 lần thêm bị từ chối vẫn làm mất liên kết thật.
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 1, target: 2 }],
    })
    setCarGoalFundId("Quỹ mua xe")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))

    act(() => result.current.addSavingsFund({ name: "Quỹ mua xe", amount: 9, target: 9 }))

    expect(result.current.savings).toEqual([{ id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 1, target: 2 }])
    expect(getStoredFinance().savings).toEqual([{ id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 1, target: 2 }])
    expect(getCarGoalFundId()).toBe("Quỹ mua xe")
  })

  it("updateSavingsFund does not let a renamed fund inherit a car-goal link left over from a deleted fund", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ khác", name: "Quỹ khác", amount: 1, target: 2 }],
    })
    setCarGoalFundId("Quỹ mua xe")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))

    act(() => result.current.updateSavingsFund(fundIdOf("Quỹ khác"), { name: "Quỹ mua xe", amount: 1, target: 2 }))

    expect(carGoalFundName()).toBeNull()
  })

  it("updateSavingsFund refuses to rename onto the linked fund's name and leaves the car-goal link alone", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [
        { id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 1, target: 2 },
        { id: "legacy:Quỹ khác", name: "Quỹ khác", amount: 3, target: 4 },
      ],
    })
    setCarGoalFundId("Quỹ mua xe")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(2))

    act(() => result.current.updateSavingsFund(fundIdOf("Quỹ khác"), { name: "Quỹ mua xe", amount: 3, target: 4 }))

    expect(result.current.savings.map((f) => f.name)).toEqual(["Quỹ mua xe", "Quỹ khác"])
    expect(getStoredFinance().savings.map((f) => f.name)).toEqual(["Quỹ mua xe", "Quỹ khác"])
    expect(getCarGoalFundId()).toBe("Quỹ mua xe")
  })

  it("addSavingsFund keeps a car-goal link that points at an existing fund", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 1, target: 2 }],
    })
    setCarGoalFundId("Quỹ mua xe")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))

    act(() => result.current.addSavingsFund({ name: "Quỹ khác", amount: 1, target: 2 }))

    expect(getCarGoalFundId()).toBe("Quỹ mua xe")
  })

  it("updateSavingsFund keeps the car-goal link when the linked fund is updated without being renamed", async () => {
    // Điều chỉnh số dư (modal giữ nguyên tên) là lần cập nhật quỹ thường gặp nhất — không được gỡ liên kết.
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 1, target: 2 }],
    })
    setCarGoalFundId("Quỹ mua xe")
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))

    act(() => result.current.updateSavingsFund(fundIdOf("Quỹ mua xe"), { name: "Quỹ mua xe", amount: 5, target: 2 }))

    expect(result.current.savings[0].amount).toBe(5)
    expect(getCarGoalFundId()).toBe("Quỹ mua xe")
  })
})

describe("useFinance — tích lũy bạc", () => {
  const PHU_QUY_INPUT = { name: "Phú Quý", price: "2.000.000" }
  const PHU_QUY = { id: "legacy:Phú Quý", ...PHU_QUY_INPUT }
  const PURCHASE = { date: "10/08/2026", luong: 2, buy: 1_800_000, store: "Phú Quý" }

  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("adds a silver store to the silver list only, and sets its price", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silverStores).toEqual([]))

    act(() => {
      result.current.addSilverStore(PHU_QUY_INPUT)
    })
    act(() => {
      result.current.setSilverStorePrice(silverStoreIdOf("Phú Quý"), "2.100.000")
    })

    const priced = { id: expect.any(String), name: "Phú Quý", price: "2.100.000", history: todayHistory(2_100_000) }
    expect(result.current.silverStores).toEqual([priced])
    expect(getStoredFinance().silverStores).toEqual([priced])
    expect(getStoredFinance().goldStores).toEqual([])
    expect(toast.success).toHaveBeenCalledWith('Đã thêm cửa hàng "Phú Quý"')
  })

  it("adds, edits and removes a silver purchase with silver wording in each toast", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silver).toEqual([]))

    act(() => {
      result.current.addSilverStore(PHU_QUY_INPUT)
    })
    act(() => {
      result.current.addSilver(PURCHASE)
    })
    expect(result.current.silver).toEqual([{ ...PURCHASE, id: 1 }])
    expect(getStoredFinance().gold).toEqual([])
    expect(toast.success).toHaveBeenCalledWith("Đã thêm lần mua bạc ngày 10/08/2026")

    act(() => {
      result.current.updateSilver(1, { ...PURCHASE, luong: 5 })
    })
    expect(result.current.silver).toEqual([{ ...PURCHASE, luong: 5, id: 1 }])
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật giao dịch bạc ngày 10/08/2026")

    act(() => {
      result.current.removeSilver(1)
    })
    expect(result.current.silver).toEqual([])
    expect(getStoredFinance().silver).toEqual([])
    expect(toast.success).toHaveBeenCalledWith("Đã xoá giao dịch bạc ngày 10/08/2026")
  })

  it("puts the newest silver purchase first", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silver).toEqual([]))

    act(() => {
      result.current.addSilver(PURCHASE)
    })
    act(() => {
      result.current.addSilver({ ...PURCHASE, date: "11/08/2026" })
    })

    expect(result.current.silver.map((p) => p.id)).toEqual([2, 1])
  })

  it("says the silver purchase was not saved when the storage write fails", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silver).toEqual([]))

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })
    act(() => {
      result.current.addSilver(PURCHASE)
    })
    spy.mockRestore()

    expect(toast.error).toHaveBeenCalledWith("Không thể thêm lần mua bạc. Vui lòng thử lại.")
    expect(result.current.silver).toEqual([])
  })

  it("allows a silver store with the same name as a gold store", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silverStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "DOJI", price: "950.000" })
    })
    act(() => {
      result.current.addSilverStore({ name: "DOJI", price: "2.000.000" })
    })

    expect(result.current.goldStores).toEqual([
      { id: expect.any(String), name: "DOJI", price: "950.000", history: todayHistory(950_000) },
    ])
    expect(result.current.silverStores).toEqual([
      { id: expect.any(String), name: "DOJI", price: "2.000.000", history: todayHistory(2_000_000) },
    ])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("refuses a second silver store with a name the silver list already has", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silverStores).toEqual([]))

    act(() => {
      result.current.addSilverStore(PHU_QUY_INPUT)
    })
    act(() => {
      result.current.addSilverStore({ name: "Phú Quý", price: "1.000.000" })
    })

    expect(result.current.silverStores).toEqual([
      { ...PHU_QUY_INPUT, id: expect.any(String), history: todayHistory(2_000_000) },
    ])
    expect(toast.error).toHaveBeenCalledWith('Đã có cửa hàng tên "Phú Quý". Vui lòng chọn tên khác.')
  })

  it("renames a silver store into its silver purchases only, never into gold purchases at a same-named store", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "DOJI" }],
      goldStores: [{ id: "legacy:DOJI", name: "DOJI", price: "950.000" }],
      silver: [{ id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "DOJI" }],
      silverStores: [{ id: "legacy:DOJI", name: "DOJI", price: "2.000.000" }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silver).toHaveLength(1))

    act(() => {
      result.current.updateSilverStore(silverStoreIdOf("DOJI"), { name: "DOJI Bạc", price: "2.000.000" })
    })

    expect(result.current.silverStores).toEqual([{ id: "legacy:DOJI", name: "DOJI Bạc", price: "2.000.000" }])
    expect(result.current.silver[0].store).toBe("DOJI Bạc")
    expect(result.current.goldStores).toEqual([{ id: "legacy:DOJI", name: "DOJI", price: "950.000" }])
    expect(result.current.gold[0].store).toBe("DOJI")
  })

  it("blocks deleting a silver store only while silver purchases use it, not gold ones", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "DOJI" }],
      goldStores: [{ id: "legacy:DOJI", name: "DOJI", price: "950.000" }],
      silver: [{ id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "Phú Quý" }],
      silverStores: [PHU_QUY, { id: "legacy:DOJI", name: "DOJI", price: "2.000.000" }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silverStores).toHaveLength(2))

    act(() => {
      result.current.removeSilverStore(silverStoreIdOf("Phú Quý"))
    })
    expect(toast.error).toHaveBeenCalledWith(
      'Không thể xoá "Phú Quý" vì vẫn còn giao dịch mua bạc gắn với cửa hàng này.'
    )
    expect(result.current.silverStores).toHaveLength(2)

    act(() => {
      result.current.removeSilverStore(silverStoreIdOf("DOJI"))
    })
    expect(result.current.silverStores).toEqual([PHU_QUY])
    expect(result.current.goldStores).toEqual([{ id: "legacy:DOJI", name: "DOJI", price: "950.000" }])
  })
  it("refuses to rename a silver store to a name another silver store already has", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      silverStores: [PHU_QUY, { id: "legacy:Ancarat", name: "Ancarat", price: "2.050.000" }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silverStores).toHaveLength(2))

    act(() => {
      result.current.updateSilverStore(silverStoreIdOf("Ancarat"), { name: "Phú Quý", price: "2.050.000" })
    })

    expect(result.current.silverStores.map((s) => s.name)).toEqual(["Phú Quý", "Ancarat"])
    expect(toast.error).toHaveBeenCalledWith('Đã có cửa hàng tên "Phú Quý". Vui lòng chọn tên khác.')
  })

  it("keeps silver untouched when a gold store is renamed or removed, even with a same-named silver store", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      goldStores: [
        { id: "legacy:DOJI", name: "DOJI", price: "950.000" },
        { id: "legacy:PNJ", name: "PNJ", price: "940.000" },
      ],
      silver: [
        { id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "DOJI" },
        { id: 2, date: "11/08/2026", luong: 1, buy: 1_900_000, store: "PNJ" },
      ],
      silverStores: [
        { id: "legacy:DOJI", name: "DOJI", price: "2.000.000" },
        { id: "legacy:PNJ", name: "PNJ", price: "2.000.000" },
      ],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silver).toHaveLength(2))

    act(() => {
      result.current.updateGoldStore(goldStoreIdOf("DOJI"), { name: "DOJI Vàng", price: "950.000" })
    })
    // Không lần mua vàng nào ở PNJ — lần mua bạc ở PNJ không được chặn việc xoá cửa hàng vàng PNJ.
    act(() => {
      result.current.removeGoldStore(goldStoreIdOf("PNJ"))
    })

    expect(result.current.goldStores).toEqual([{ id: "legacy:DOJI", name: "DOJI Vàng", price: "950.000" }])
    expect(result.current.silver.map((p) => p.store)).toEqual(["DOJI", "PNJ"])
    expect(result.current.silverStores.map((s) => s.name)).toEqual(["DOJI", "PNJ"])
  })
})

describe("useFinance — giá theo ngày của cửa hàng vàng/bạc", () => {
  const SJC = { id: "s1", name: "SJC", price: "940.000", history: [{ day: "2026-09-24", price: 940_000 }] }

  // Số lần ghi finance-data kể từ lúc gọi — gõ giá phải ghi đúng 1 lần như trước khi có lịch sử.
  function financeWrites(spy: { mock: { calls: unknown[][] } }): number {
    return spy.mock.calls.filter(([key]) => key === FINANCE_STORAGE_KEY).length
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 8, 25, 9, 0))
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("records the typed price as today's point, as a number, in the single write that saves the price", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [SJC] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))
    const spy = vi.spyOn(Storage.prototype, "setItem")

    act(() => {
      result.current.setGoldStorePrice("s1", "950.000")
    })

    expect(financeWrites(spy)).toBe(1)
    const saved = {
      ...SJC,
      price: "950.000",
      history: [
        { day: "2026-09-24", price: 940_000 },
        { day: "2026-09-25", price: 950_000 },
      ],
    }
    expect(getStoredFinance().goldStores).toEqual([saved])
    expect(result.current.goldStores).toEqual([saved])
  })

  it("keeps one point a day — the last price typed that day — and adds a new point the next day", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [SJC] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))

    for (const typed of ["9", "95", "955", "955.0", "955.00", "955.000"]) {
      act(() => {
        result.current.setGoldStorePrice("s1", typed)
      })
    }
    act(() => {
      result.current.setGoldStorePrice("s1", "952.000")
    })
    expect(getStoredFinance().goldStores[0].history).toEqual([
      { day: "2026-09-24", price: 940_000 },
      { day: "2026-09-25", price: 952_000 },
    ])

    vi.setSystemTime(new Date(2026, 8, 26, 8, 0))
    act(() => {
      result.current.setGoldStorePrice("s1", "960.000")
    })

    expect(getStoredFinance().goldStores[0].history).toEqual([
      { day: "2026-09-24", price: 940_000 },
      { day: "2026-09-25", price: 952_000 },
      { day: "2026-09-26", price: 960_000 },
    ])
  })

  it("removes only today's point when the price box is cleared or holds no price, leaving earlier days", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [SJC] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))

    act(() => {
      result.current.setGoldStorePrice("s1", "950.000")
    })
    act(() => {
      result.current.setGoldStorePrice("s1", "")
    })
    expect(getStoredFinance().goldStores).toEqual([
      { ...SJC, price: "", history: [{ day: "2026-09-24", price: 940_000 }] },
    ])

    act(() => {
      result.current.setGoldStorePrice("s1", "0")
    })
    expect(getStoredFinance().goldStores[0].history).toEqual([{ day: "2026-09-24", price: 940_000 }])

    // Gõ lại thì hôm nay lại có điểm.
    act(() => {
      result.current.setGoldStorePrice("s1", "945.000")
    })
    expect(getStoredFinance().goldStores[0].history).toEqual([
      { day: "2026-09-24", price: 940_000 },
      { day: "2026-09-25", price: 945_000 },
    ])
  })

  it("starts a new store's history with the price typed in the add form; a store added without a price has none", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.addGoldStore({ name: "PNJ", price: "" })
    })

    expect(getStoredFinance().goldStores).toStrictEqual([
      { id: expect.any(String), name: "SJC", price: "935.000", history: [{ day: "2026-09-25", price: 935_000 }] },
      { id: expect.any(String), name: "PNJ", price: "" },
    ])
  })

  it("keeps the history through a rename, and drops it with the store when the store is deleted", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [SJC] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))

    act(() => {
      result.current.updateGoldStore("s1", { name: "SJC 9999", price: "940.000" })
    })
    expect(getStoredFinance().goldStores).toEqual([{ ...SJC, name: "SJC 9999" }])

    act(() => {
      result.current.removeGoldStore("s1")
    })
    expect(getStoredFinance().goldStores).toEqual([])
    // Cửa hàng mới trùng tên có id mới — không nhận lịch sử của cửa hàng đã xoá.
    act(() => {
      result.current.addGoldStore({ name: "SJC 9999", price: "" })
    })
    expect(getStoredFinance().goldStores[0]).not.toHaveProperty("history")
  })

  it("records a silver price in the silver store only", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      goldStores: [{ id: "s1", name: "SJC", price: "940.000" }],
      silverStores: [{ id: "s1", name: "SJC", price: "2.000.000" }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silverStores).toHaveLength(1))

    act(() => {
      result.current.setSilverStorePrice("s1", "2.100.000")
    })

    expect(getStoredFinance().silverStores).toEqual([
      { id: "s1", name: "SJC", price: "2.100.000", history: [{ day: "2026-09-25", price: 2_100_000 }] },
    ])
    expect(getStoredFinance().goldStores).toStrictEqual([{ id: "s1", name: "SJC", price: "940.000" }])
  })

  it("throws nothing and keeps the price and its history as they were when the write fails", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [SJC] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    expect(() => {
      act(() => {
        result.current.setGoldStorePrice("s1", "950.000")
      })
    }).not.toThrow()

    expect(getStoredFinance().goldStores).toEqual([SJC])
    expect(result.current.goldStores).toEqual([SJC])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("writes nothing when the page opens — a store with a price but no history stays as it was", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [{ id: "s1", name: "SJC", price: "940.000" }] })
    const spy = vi.spyOn(Storage.prototype, "setItem")

    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))

    expect(financeWrites(spy)).toBe(0)
    expect(getStoredFinance().goldStores).toStrictEqual([{ id: "s1", name: "SJC", price: "940.000" }])
  })
})

describe("useFinance — thẻ gắn với khoản chi", () => {
  const TAG_SWIPE = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }
  const TAG_PAYMENT = { label: "Trả nợ thẻ", emoji: "🏦", tint: "#FFE0C7" }
  const TAG_FOOD = { label: "Ăn uống", emoji: "🍜", tint: "#FFF4D6" }
  const VISA: CreditCard = { id: "legacy:Visa", name: "Visa", balance: 1_000_000, min: 0, limit: 50_000_000, due: "15" }
  const MASTER: CreditCard = {
    id: "legacy:Master",
    name: "Master",
    balance: 300_000,
    min: 0,
    limit: 10_000_000,
    due: "5",
  }
  const AMEX: CreditCard = { id: "legacy:Amex", name: "Amex", balance: 0, min: 0, limit: 20_000_000, due: "25" }
  const EXPENSES: Expense[] = [
    { id: 4, dayKey: "2026-11-04", amount: 500_000, tag: TAG_SWIPE, card: { kind: "swipe", cardId: "legacy:Visa" } },
    {
      id: 3,
      dayKey: "2026-11-03",
      amount: 200_000,
      tag: TAG_PAYMENT,
      card: { kind: "payment", cardId: "legacy:Visa" },
    },
    { id: 2, dayKey: "2026-11-02", amount: 300_000, tag: TAG_SWIPE, card: { kind: "swipe", cardId: "legacy:Master" } },
    { id: 1, dayKey: "2026-11-01", amount: 100_000, tag: TAG_FOOD },
  ]

  const debt = (name: string) => getStoredFinance().cards.find((c) => c.name === name)?.balance
  const storedLinks = () => getStoredBudget().expenses.map((e) => e.card)
  const visaSwipe = (amount: number) => ({
    dayKey: "2026-11-05",
    amount,
    tag: TAG_SWIPE,
    card: { kind: "swipe" as const, cardId: "legacy:Visa" },
  })

  let spy: { mockRestore: () => void } | undefined

  // Ghi budget-data luôn lỗi; ghi finance-data chỉ qua được `financeWrites` lần đầu (Infinity = luôn qua).
  function breakBudgetWrites(financeWrites = Infinity) {
    spy?.mockRestore()
    let financeWritesLeft = financeWrites
    const realSetItem = Storage.prototype.setItem
    spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      if (key === BUDGET_STORAGE_KEY) throw new Error("QuotaExceededError")
      if (key === FINANCE_STORAGE_KEY && financeWritesLeft-- <= 0) throw new Error("QuotaExceededError")
      realSetItem.call(window.localStorage, key, value)
    })
  }

  // act() không trả giá trị của callback — lấy giá trị trả về của addExpense/removeExpense.
  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  async function renderBudget() {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [VISA, MASTER, AMEX] })
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, expenses: EXPENSES })
  })

  afterEach(() => {
    spy?.mockRestore()
    spy = undefined
    vi.useRealTimers()
  })

  // Khoản chi gắn thẻ trỏ id thẻ: đổi tên / xoá thẻ chỉ ghi finance-data, budget-data giữ nguyên từng byte.
  it("renaming a card writes only finance-data; its expenses keep pointing at it by id", async () => {
    const finance = await renderFinance()
    const budgetBefore = window.localStorage.getItem(BUDGET_STORAGE_KEY)

    act(() => finance.current.updateCard(cardIdOf("Visa"), { ...VISA, name: "Visa Gold" }))

    expect(getStoredFinance().cards).toEqual([{ ...VISA, name: "Visa Gold" }, MASTER, AMEX])
    expect(window.localStorage.getItem(BUDGET_STORAGE_KEY)).toBe(budgetBefore)
    expect(storedLinks()).toEqual(EXPENSES.map((e) => e.card))
    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật thẻ tín dụng "Visa Gold"')
  })

  it("deleting a card leaves its expenses pointing at a card that is gone, still counted as before", async () => {
    const finance = await renderFinance()
    const budgetBefore = window.localStorage.getItem(BUDGET_STORAGE_KEY)

    act(() => finance.current.removeCard(cardIdOf("Visa")))

    expect(getStoredFinance().cards).toEqual([MASTER, AMEX])
    expect(window.localStorage.getItem(BUDGET_STORAGE_KEY)).toBe(budgetBefore)
    // Khoản quẹt vẫn đứng ngoài chi tiêu tháng; khoản trả nợ thẻ và khoản thường vẫn tính đủ.
    expect(totalExpensesForMonth(getStoredBudget().expenses, "2026-11")).toBe(300_000)
    expect(toast.success).toHaveBeenCalledWith('Đã xoá thẻ tín dụng "Visa"')
  })

  it("renames and deletes a card even while budget-data cannot be written", async () => {
    const finance = await renderFinance()

    breakBudgetWrites()
    act(() => finance.current.updateCard(cardIdOf("Visa"), { ...VISA, name: "Visa Gold", due: "20" }))
    act(() => finance.current.removeCard(cardIdOf("Master")))

    expect(getStoredFinance().cards).toEqual([{ ...VISA, name: "Visa Gold", due: "20" }, AMEX])
    expect(finance.current.cards).toEqual(getStoredFinance().cards)
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("reports a card that cannot be saved, without throwing, and keeps the screen on what is stored", async () => {
    const finance = await renderFinance()

    breakBudgetWrites(0)
    act(() => finance.current.updateCard(cardIdOf("Visa"), { ...VISA, name: "Visa Gold" }))
    act(() => finance.current.removeCard(cardIdOf("Master")))

    expect(getStoredFinance().cards).toEqual([VISA, MASTER, AMEX])
    expect(finance.current.cards).toEqual([VISA, MASTER, AMEX])
    expect(toast.error).toHaveBeenCalledWith('Không thể cập nhật thẻ tín dụng "Visa Gold". Vui lòng thử lại.')
    expect(toast.error).toHaveBeenCalledWith('Không thể xoá thẻ tín dụng "Master". Vui lòng thử lại.')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("leaves expenses alone when the card being edited no longer exists", async () => {
    const finance = await renderFinance()

    // Thẻ Visa biến mất khỏi finance-data (vd. nhập file) trong lúc hộp "Sửa thẻ" / xác nhận xoá đang mở.
    const visaId = cardIdOf("Visa")
    act(() => setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [MASTER, AMEX] }))
    act(() => finance.current.updateCard(visaId, { ...VISA, name: "Visa Gold" }))
    act(() => finance.current.removeCard(visaId))

    expect(getStoredFinance().cards).toEqual([MASTER, AMEX])
    expect(storedLinks()).toEqual(EXPENSES.map((e) => e.card))
    expect(toast.error).toHaveBeenCalledTimes(2)
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy thẻ này nữa — có thể thẻ vừa bị xoá ở nơi khác.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("saving Sửa thẻ without touching the debt keeps a swipe recorded meanwhile", async () => {
    const finance = await renderFinance()

    // Tab khác ghi 1 khoản quẹt trong lúc hộp "Sửa thẻ" đang mở với dư nợ 1.000.000.
    act(() => {
      applyCardBalanceDelta("legacy:Visa", 500_000)
    })
    act(() =>
      finance.current.updateCard(
        cardIdOf("Visa"),
        { name: "Visa", balance: 1_000_000, min: 0, limit: 50_000_000, due: "20" },
        false
      )
    )

    expect(debt("Visa")).toBe(1_500_000)
    expect(getStoredFinance().cards[0].due).toBe("20")
    expect(finance.current.cards[0]).toEqual({ ...VISA, balance: 1_500_000, due: "20" })
  })

  it("saving Sửa thẻ with an edited debt takes the new figure", async () => {
    const finance = await renderFinance()

    act(() => {
      applyCardBalanceDelta("legacy:Visa", 500_000)
    })
    act(() =>
      finance.current.updateCard(
        cardIdOf("Visa"),
        { name: "Visa", balance: 900_000, min: 0, limit: 50_000_000, due: "20" },
        true
      )
    )

    expect(debt("Visa")).toBe(900_000)
    expect(getStoredFinance().cards[0].due).toBe("20")
  })

  it("a swipe made before a card rename comes off the renamed card when deleted", async () => {
    const finance = await renderFinance()
    const budget = await renderBudget()

    expect(run(() => budget.current.addExpense(visaSwipe(500_000)))).toBe(true)
    expect(debt("Visa")).toBe(1_500_000)
    const swipeId = getStoredBudget().expenses[0].id

    act(() => finance.current.updateCard(cardIdOf("Visa"), { ...VISA, name: "Visa Gold", balance: 1_500_000 }, false))
    expect(run(() => budget.current.removeExpense(openedExpense(swipeId)))).toBe(true)

    expect(debt("Visa Gold")).toBe(1_000_000)
  })

  it("deleting an old swipe never touches a new card with the deleted card's name", async () => {
    const finance = await renderFinance()
    const budget = await renderBudget()

    expect(run(() => budget.current.addExpense(visaSwipe(500_000)))).toBe(true)
    const swipeId = getStoredBudget().expenses[0].id

    act(() => finance.current.removeCard(cardIdOf("Visa")))
    act(() => finance.current.addCard({ name: "Visa", balance: 0, min: 0, limit: 50_000_000, due: "15" }))

    expect(run(() => budget.current.removeExpense(openedExpense(swipeId)))).toBe(true)
    expect(debt("Visa")).toBe(0)
  })
})

describe("useFinance — tặng vàng/bạc", () => {
  const PURCHASE = { id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }
  const SJC = { id: "legacy:SJC", name: "SJC", price: "1.000.000" }
  const GIFT = { id: 1, purchaseId: 1, date: "12/10/2026", qty: 1, store: "SJC", buy: 900_000 }

  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function renderWithGold(goldGifts: (typeof GIFT & { note?: string })[] = []) {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, gold: [PURCHASE], goldStores: [SJC], goldGifts })
    const hook = renderHook(() => useFinance())
    await waitFor(() => expect(hook.result.current.gold).toHaveLength(1))
    return hook
  }

  it("records a gift from a purchase with a snapshot of its store and buy price", async () => {
    const { result } = await renderWithGold()

    let saved = false
    act(() => {
      saved = result.current.addGoldGift(1, { date: "12/10/2026", qty: 1, note: "tặng mẹ" })
    })

    expect(saved).toBe(true)
    expect(result.current.goldGifts).toEqual([{ ...GIFT, note: "tặng mẹ" }])
    expect(getStoredFinance().goldGifts).toEqual([{ ...GIFT, note: "tặng mẹ" }])
    expect(getStoredFinance().gold).toEqual([PURCHASE])
    expect(toast.success).toHaveBeenCalledWith("Đã ghi lần tặng 1 phân vàng ngày 12/10/2026")
  })

  it("puts the newest gift first with the next id", async () => {
    const { result } = await renderWithGold([GIFT])

    act(() => {
      result.current.addGoldGift(1, { date: "13/10/2026", qty: 2 })
    })

    expect(result.current.goldGifts.map((gift) => gift.id)).toEqual([2, 1])
  })

  it("refuses a gift bigger than what is left of the purchase", async () => {
    const { result } = await renderWithGold()

    let saved = true
    act(() => {
      saved = result.current.addGoldGift(1, { date: "12/10/2026", qty: 11 })
    })

    expect(saved).toBe(false)
    expect(result.current.goldGifts).toEqual([])
    expect(toast.error).toHaveBeenCalledWith("Lần mua này chỉ còn 1 chỉ — không đủ để tặng 1 chỉ 1 phân.")
  })

  it("refuses a gift that is not a whole number above zero", async () => {
    const { result } = await renderWithGold()

    for (const qty of [0, -1, 1.5]) {
      act(() => {
        expect(result.current.addGoldGift(1, { date: "12/10/2026", qty })).toBe(false)
      })
    }

    expect(result.current.goldGifts).toEqual([])
    expect(toast.error).toHaveBeenCalledWith("Số lượng tặng phải là số nguyên lớn hơn 0.")
  })

  it("checks what is left against the latest stored gifts, even ones another tab just wrote", async () => {
    const { result } = await renderWithGold()
    // Tab khác vừa tặng 9 phân từ cùng lần mua, ghi thẳng vào storage.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...getStoredFinance(), goldGifts: [{ ...GIFT, qty: 9 }] })
    )

    let saved = true
    act(() => {
      saved = result.current.addGoldGift(1, { date: "12/10/2026", qty: 2 })
    })

    expect(saved).toBe(false)
    expect(getStoredFinance().goldGifts).toEqual([{ ...GIFT, qty: 9 }])
    expect(toast.error).toHaveBeenCalledWith("Lần mua này chỉ còn 1 phân — không đủ để tặng 2 phân.")
  })

  it("refuses a gift from a purchase that no longer exists", async () => {
    const { result } = await renderWithGold()

    let saved = true
    act(() => {
      saved = result.current.addGoldGift(99, { date: "12/10/2026", qty: 1 })
    })

    expect(saved).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy lần mua này nữa.")
  })

  it("says the gift was not saved when the storage write fails", async () => {
    const { result } = await renderWithGold()

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })
    let saved = true
    act(() => {
      saved = result.current.addGoldGift(1, { date: "12/10/2026", qty: 1 })
    })
    spy.mockRestore()

    expect(saved).toBe(false)
    expect(result.current.goldGifts).toEqual([])
    expect(toast.error).toHaveBeenCalledWith("Không thể ghi lần tặng vàng. Vui lòng thử lại.")
  })

  it("edits a gift up to what is left plus its own quantity, keeping its snapshot and purchase", async () => {
    // Bản chụp khác lần mua hiện tại (lần mua đã được sửa giá sau khi tặng) — sửa lần tặng không chụp lại.
    const { result } = await renderWithGold([{ ...GIFT, qty: 3, store: "SJC cũ", buy: 850_000, note: "tặng mẹ" }])

    let saved = true
    act(() => {
      saved = result.current.updateGoldGift(1, { date: "13/10/2026", qty: 11 })
    })
    expect(saved).toBe(false)

    act(() => {
      saved = result.current.updateGoldGift(1, { date: "13/10/2026", qty: 10 })
    })

    expect(saved).toBe(true)
    expect(result.current.goldGifts).toEqual([
      { id: 1, purchaseId: 1, date: "13/10/2026", qty: 10, store: "SJC cũ", buy: 850_000 },
    ])
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật lần tặng vàng ngày 13/10/2026")
  })

  it("undoes a gift so its quantity goes back to the purchase", async () => {
    const { result } = await renderWithGold([GIFT])

    act(() => {
      result.current.removeGoldGift(1)
    })

    expect(result.current.goldGifts).toEqual([])
    expect(getStoredFinance().goldGifts).toEqual([])
    expect(toast.success).toHaveBeenCalledWith("Đã huỷ lần tặng vàng ngày 12/10/2026")
  })

  it("blocks deleting a purchase that still has gifts taken out of it", async () => {
    const { result } = await renderWithGold([GIFT])

    act(() => {
      result.current.removeGold(1)
    })

    expect(result.current.gold).toEqual([PURCHASE])
    expect(toast.error).toHaveBeenCalledWith(
      "Không thể xoá lần mua này vì đã có lần tặng lấy từ đây. Huỷ các lần tặng trước."
    )
  })

  it("blocks editing a purchase's quantity below what was already given away", async () => {
    const { result } = await renderWithGold([GIFT])
    const fields = { date: PURCHASE.date, phan: PURCHASE.phan, buy: PURCHASE.buy, store: PURCHASE.store }

    act(() => {
      result.current.updateGold(1, { ...fields, phan: 0 })
    })
    expect(result.current.gold).toEqual([PURCHASE])
    expect(toast.error).toHaveBeenCalledWith("Lần mua này đã tặng 1 phân — không sửa số lượng xuống thấp hơn.")

    act(() => {
      result.current.updateGold(1, { ...fields, phan: 5 })
    })
    expect(result.current.gold).toEqual([{ ...PURCHASE, phan: 5 }])
  })

  it("records a silver gift in the silver list only, with silver wording", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      silver: [{ id: 1, date: "10/08/2026", luong: 3, buy: 1_800_000, store: "Phú Quý" }],
      silverStores: [{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silver).toHaveLength(1))

    act(() => {
      result.current.addSilverGift(1, { date: "12/10/2026", qty: 1 })
    })

    expect(result.current.silverGifts).toEqual([
      { id: 1, purchaseId: 1, date: "12/10/2026", qty: 1, store: "Phú Quý", buy: 1_800_000 },
    ])
    expect(result.current.goldGifts).toEqual([])
    expect(toast.success).toHaveBeenCalledWith("Đã ghi lần tặng 1 lượng bạc ngày 12/10/2026")
  })
  it("never reuses for a new purchase an id that a gift still points at", async () => {
    // Lần tặng (từ file sửa tay) trỏ tới lần mua 5 không còn: lần mua mới không được lấy id 5.
    const { result } = await renderWithGold([{ ...GIFT, purchaseId: 5 }])

    act(() => {
      result.current.addGold({ date: "11/08/2026", phan: 3, buy: 900_000, store: "SJC" })
    })

    expect(result.current.gold[0].id).toBe(6)
  })

  it("lets a gift whose purchase is gone be kept or lowered, never raised", async () => {
    const { result } = await renderWithGold([{ ...GIFT, purchaseId: 99, qty: 2 }])

    let saved = true
    act(() => {
      saved = result.current.updateGoldGift(1, { date: "12/10/2026", qty: 3 })
    })
    expect(saved).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Lần mua này chỉ còn 2 phân — không đủ để tặng 3 phân.")

    act(() => {
      saved = result.current.updateGoldGift(1, { date: "12/10/2026", qty: 1 })
    })
    expect(saved).toBe(true)
    expect(result.current.goldGifts[0].qty).toBe(1)
  })

  it("blocks moving a purchase's date past the earliest gift taken out of it", async () => {
    const { result } = await renderWithGold([GIFT, { ...GIFT, id: 2, date: "01/10/2026" }])
    const fields = { date: PURCHASE.date, phan: PURCHASE.phan, buy: PURCHASE.buy, store: PURCHASE.store }

    act(() => {
      result.current.updateGold(1, { ...fields, date: "05/10/2026" })
    })
    expect(result.current.gold).toEqual([PURCHASE])
    expect(toast.error).toHaveBeenCalledWith("Ngày mua không được sau lần tặng hoặc bán sớm nhất (01/10/2026).")

    act(() => {
      result.current.updateGold(1, { ...fields, date: "01/10/2026" })
    })
    expect(result.current.gold[0].date).toBe("01/10/2026")
  })
})

describe("useFinance — bán vàng/bạc", () => {
  const PURCHASE = { id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }
  const SJC = { id: "legacy:SJC", name: "SJC", price: "1.000.000" }
  const FUND = { id: "legacy:Quỹ A", name: "Quỹ A", amount: 5_000_000, target: 20_000_000 }
  const GIFT = { id: 1, purchaseId: 1, date: "12/10/2026", qty: 1, store: "SJC", buy: 900_000 }
  const SALE = {
    id: 1,
    purchaseId: 1,
    date: "15/10/2026",
    qty: 2,
    store: "SJC",
    buy: 900_000,
    received: 1_900_000,
    fundId: "legacy:Quỹ A",
    fundName: "Quỹ A",
  }
  const SILVER_PURCHASE = { id: 1, date: "10/08/2026", luong: 3, buy: 1_800_000, store: "Phú Quý" }
  const SILVER_SALE = { ...SALE, qty: 1, store: "Phú Quý", buy: 1_800_000, received: 2_000_000 }
  const SELL_TWO = { date: "15/10/2026", qty: 2, received: 1_900_000, fundId: "legacy:Quỹ A" }

  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.mocked(toast.success).mockClear()
    vi.mocked(toast.error).mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function renderWithGold(extra: Partial<FinanceState> = {}) {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [FUND], gold: [PURCHASE], goldStores: [SJC], ...extra })
    const hook = renderHook(() => useFinance())
    await waitFor(() => expect(hook.result.current.gold).toHaveLength(1))
    return hook
  }

  function financeWrites(spy: { mock: { calls: unknown[][] } }) {
    return spy.mock.calls.filter(([key]) => key === FINANCE_STORAGE_KEY).length
  }

  it("records a sale with a snapshot of the purchase and puts the money into the fund in one write", async () => {
    const { result } = await renderWithGold()

    const spy = vi.spyOn(Storage.prototype, "setItem")
    let saved = false
    act(() => {
      saved = result.current.addGoldSale(1, { ...SELL_TWO, note: "bán bớt" })
    })
    const writes = financeWrites(spy)
    spy.mockRestore()

    expect(saved).toBe(true)
    expect(writes).toBe(1)
    expect(result.current.goldSales).toEqual([{ ...SALE, note: "bán bớt" }])
    expect(getStoredFinance().goldSales).toEqual([{ ...SALE, note: "bán bớt" }])
    expect(result.current.savings).toEqual([{ ...FUND, amount: 6_900_000 }])
    expect(getStoredFinance().savings).toEqual([{ ...FUND, amount: 6_900_000 }])
    expect(getStoredFinance().gold).toEqual([PURCHASE])
    expect(getStoredFinance().goldGifts).toEqual([])
    expect(toast.success).toHaveBeenCalledWith('Đã ghi lần bán 2 phân vàng ngày 15/10/2026 vào sổ "Quỹ A"')
  })

  it("puts the newest sale first with the next id and leaves out an empty note", async () => {
    const { result } = await renderWithGold({ goldSales: [SALE] })

    act(() => {
      result.current.addGoldSale(1, { ...SELL_TWO, date: "16/10/2026", note: "" })
    })

    expect(result.current.goldSales.map((sale) => sale.id)).toEqual([2, 1])
    expect(result.current.goldSales[0]).not.toHaveProperty("note")
  })

  it("refuses a sale bigger than what is left after gifts and earlier sales", async () => {
    const { result } = await renderWithGold({ goldGifts: [GIFT], goldSales: [SALE] })

    let saved = true
    act(() => {
      saved = result.current.addGoldSale(1, { ...SELL_TWO, qty: 8 })
    })

    expect(saved).toBe(false)
    expect(getStoredFinance().goldSales).toEqual([SALE])
    expect(getStoredFinance().savings).toEqual([FUND])
    expect(toast.error).toHaveBeenCalledWith("Lần mua này chỉ còn 7 phân — không đủ để bán 8 phân.")
  })

  it("refuses a sale quantity that is not a whole number above zero", async () => {
    const { result } = await renderWithGold()

    for (const qty of [0, -1, 1.5]) {
      act(() => {
        expect(result.current.addGoldSale(1, { ...SELL_TWO, qty })).toBe(false)
      })
    }

    expect(getStoredFinance().goldSales).toEqual([])
    expect(getStoredFinance().savings).toEqual([FUND])
    expect(toast.error).toHaveBeenCalledWith("Số lượng bán phải là số nguyên lớn hơn 0.")
  })

  it("refuses an amount received that is not a whole number from 1 đ up to the cap", async () => {
    const { result } = await renderWithGold()

    for (const received of [0, -5, 1.5, 1_000_000_000_000]) {
      act(() => {
        expect(result.current.addGoldSale(1, { ...SELL_TWO, received })).toBe(false)
      })
    }
    act(() => {
      expect(result.current.addGoldSale(1, { ...SELL_TWO, qty: 1, received: 999_999_999_999 })).toBe(true)
    })

    expect(toast.error).toHaveBeenCalledTimes(4)
    expect(toast.error).toHaveBeenCalledWith("Số tiền nhận phải là số nguyên từ 1 đến 999.999.999.999 đ.")
    expect(getStoredFinance().goldSales).toHaveLength(1)
  })

  it("refuses a sale into a fund that does not exist", async () => {
    const { result } = await renderWithGold()

    let saved = true
    act(() => {
      saved = result.current.addGoldSale(1, { ...SELL_TWO, fundId: "legacy:Quỹ X" })
    })

    expect(saved).toBe(false)
    expect(getStoredFinance().goldSales).toEqual([])
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy sổ đã chọn — có thể sổ vừa bị xoá. Vui lòng chọn lại.")
  })

  it("records the fund's current name with the sale when selling into a renamed fund", async () => {
    const { result } = await renderWithGold({ savings: [{ ...FUND, name: "Quỹ A mới" }] })

    act(() => {
      result.current.addGoldSale(1, SELL_TWO)
    })

    expect(getStoredFinance().goldSales[0]).toMatchObject({ fundId: "legacy:Quỹ A", fundName: "Quỹ A mới" })
    expect(getStoredFinance().savings[0].amount).toBe(6_900_000)
  })

  it("refuses a sale from a purchase that no longer exists", async () => {
    const { result } = await renderWithGold()

    let saved = true
    act(() => {
      saved = result.current.addGoldSale(99, SELL_TWO)
    })

    expect(saved).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy lần mua này nữa.")
  })

  it("checks what is left against the latest stored sales, even ones another tab just wrote", async () => {
    const { result } = await renderWithGold()
    // Tab khác vừa bán 9 phân từ cùng lần mua, ghi thẳng vào storage.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...getStoredFinance(), goldSales: [{ ...SALE, qty: 9 }] })
    )

    let saved = true
    act(() => {
      saved = result.current.addGoldSale(1, SELL_TWO)
    })

    expect(saved).toBe(false)
    expect(getStoredFinance().goldSales).toEqual([{ ...SALE, qty: 9 }])
    expect(toast.error).toHaveBeenCalledWith("Lần mua này chỉ còn 1 phân — không đủ để bán 2 phân.")
  })

  it("says the sale was not saved and leaves the fund untouched when the storage write fails", async () => {
    const { result } = await renderWithGold()

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })
    let saved = true
    act(() => {
      saved = result.current.addGoldSale(1, SELL_TWO)
    })
    spy.mockRestore()

    expect(saved).toBe(false)
    expect(result.current.goldSales).toEqual([])
    expect(result.current.savings).toEqual([FUND])
    expect(getStoredFinance().savings).toEqual([FUND])
    expect(toast.error).toHaveBeenCalledWith("Không thể ghi lần bán vàng. Vui lòng thử lại.")
  })

  it("undoes a sale: the quantity goes back and the money comes out of the fund in one write", async () => {
    const { result } = await renderWithGold({ goldSales: [SALE], savings: [{ ...FUND, amount: 6_900_000 }] })

    const spy = vi.spyOn(Storage.prototype, "setItem")
    act(() => {
      result.current.removeGoldSale(1)
    })
    const writes = financeWrites(spy)
    spy.mockRestore()

    expect(writes).toBe(1)
    expect(result.current.goldSales).toEqual([])
    expect(getStoredFinance().goldSales).toEqual([])
    expect(getStoredFinance().savings).toEqual([FUND])
    expect(toast.success).toHaveBeenCalledWith("Đã huỷ lần bán vàng ngày 15/10/2026")
  })

  it("refuses to undo a sale when the fund no longer holds what was received", async () => {
    const { result } = await renderWithGold({ goldSales: [SALE], savings: [{ ...FUND, amount: 1_000_000 }] })

    act(() => {
      result.current.removeGoldSale(1)
    })

    expect(getStoredFinance().goldSales).toEqual([SALE])
    expect(getStoredFinance().savings).toEqual([{ ...FUND, amount: 1_000_000 }])
    expect(toast.error).toHaveBeenCalledWith(
      'Sổ "Quỹ A" không còn đủ tiền để rút lại số đã nhận — không huỷ được lần bán này.'
    )
  })

  it("refuses to undo a sale whose fund is gone", async () => {
    const gone = { ...SALE, fundId: "legacy:Quỹ Z", fundName: "Quỹ Z" }
    const { result } = await renderWithGold({ goldSales: [gone] })

    act(() => {
      result.current.removeGoldSale(1)
    })

    expect(getStoredFinance().goldSales).toEqual([gone])
    expect(toast.error).toHaveBeenCalledWith('Sổ "Quỹ Z" đã bị xoá — không huỷ được lần bán này.')
  })

  it("keeps sales on their fund through a rename without rewriting them, so undoing takes the money from the renamed fund", async () => {
    const removedSale = { ...SALE, id: 2, fundId: null }
    const otherSale = { ...SALE, id: 3, fundId: "legacy:Quỹ C", fundName: "Quỹ C" }
    const { result } = await renderWithGold({
      savings: [{ ...FUND, amount: 6_900_000 }],
      goldSales: [SALE, removedSale, otherSale],
      silver: [SILVER_PURCHASE],
      silverSales: [SILVER_SALE],
    })

    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ A"), { ...FUND, name: "Quỹ B", amount: 6_900_000 })
    })

    expect(getStoredFinance().goldSales).toEqual([SALE, removedSale, otherSale])
    expect(getStoredFinance().silverSales).toEqual([SILVER_SALE])

    act(() => {
      result.current.removeGoldSale(1)
    })

    expect(getStoredFinance().savings).toEqual([{ ...FUND, name: "Quỹ B", amount: 5_000_000 }])
    expect(getStoredFinance().goldSales).toEqual([removedSale, otherSale])
  })

  it("never charges a fund re-created under a deleted fund's name for the old fund's sales", async () => {
    const { result } = await renderWithGold({
      savings: [{ ...FUND, amount: 6_900_000 }],
      goldSales: [SALE],
      silver: [SILVER_PURCHASE],
      silverSales: [SILVER_SALE],
    })

    act(() => {
      result.current.removeSavingsFund(fundIdOf("Quỹ A"))
    })
    act(() => {
      result.current.addSavingsFund({ name: "Quỹ A", amount: 3_000_000, target: 0 })
    })
    act(() => {
      result.current.removeGoldSale(1)
    })

    expect(getStoredFinance().goldSales).toEqual([SALE])
    expect(getStoredFinance().silverSales).toEqual([SILVER_SALE])
    expect(getStoredFinance().savings.map((f) => f.amount)).toEqual([3_000_000])
    expect(toast.error).toHaveBeenCalledWith('Sổ "Quỹ A" đã bị xoá — không huỷ được lần bán này.')
  })

  it("never lets a new or renamed fund pick up a sale whose fund was deleted before", async () => {
    const orphanX = { ...SALE, fundId: "legacy:Quỹ X", fundName: "Quỹ X" }
    const orphanY = { ...SALE, id: 2, fundId: null, fundName: "Quỹ Y" }
    const { result } = await renderWithGold({ goldSales: [orphanX, orphanY, { ...SALE, id: 3 }] })

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ X", amount: 5_000_000, target: 0 })
    })
    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ A"), { ...FUND, name: "Quỹ Y" })
    })
    act(() => {
      result.current.removeGoldSale(1)
    })
    act(() => {
      result.current.removeGoldSale(2)
    })

    expect(getStoredFinance().goldSales).toEqual([orphanX, orphanY, { ...SALE, id: 3 }])
    expect(getStoredFinance().savings.map((fund) => fund.amount)).toEqual([5_000_000, 5_000_000])
    expect(toast.error).toHaveBeenCalledWith('Sổ "Quỹ X" đã bị xoá — không huỷ được lần bán này.')
    expect(toast.error).toHaveBeenCalledWith('Sổ "Quỹ Y" đã bị xoá — không huỷ được lần bán này.')
  })

  it("blocks deleting a purchase that has sales taken out of it", async () => {
    const { result } = await renderWithGold({ goldSales: [SALE] })

    act(() => {
      result.current.removeGold(1)
    })

    expect(result.current.gold).toEqual([PURCHASE])
    expect(toast.error).toHaveBeenCalledWith(
      "Không thể xoá lần mua này vì đã có lần bán lấy từ đây. Huỷ các lần bán trước."
    )
  })

  it("blocks editing a purchase's quantity below what was given away and sold", async () => {
    const { result } = await renderWithGold({ goldGifts: [GIFT], goldSales: [SALE] })
    const fields = { date: PURCHASE.date, phan: PURCHASE.phan, buy: PURCHASE.buy, store: PURCHASE.store }

    act(() => {
      result.current.updateGold(1, { ...fields, phan: 2 })
    })
    expect(result.current.gold).toEqual([PURCHASE])
    expect(toast.error).toHaveBeenCalledWith(
      "Lần mua này đã tặng 1 phân · đã bán 2 phân — không sửa số lượng xuống thấp hơn."
    )

    act(() => {
      result.current.updateGold(1, { ...fields, phan: 3 })
    })
    expect(result.current.gold).toEqual([{ ...PURCHASE, phan: 3 }])
  })

  it("blocks moving a purchase's date past the earliest sale taken out of it", async () => {
    const { result } = await renderWithGold({ goldGifts: [GIFT], goldSales: [{ ...SALE, date: "01/10/2026" }] })
    const fields = { date: PURCHASE.date, phan: PURCHASE.phan, buy: PURCHASE.buy, store: PURCHASE.store }

    act(() => {
      result.current.updateGold(1, { ...fields, date: "05/10/2026" })
    })

    expect(result.current.gold).toEqual([PURCHASE])
    expect(toast.error).toHaveBeenCalledWith("Ngày mua không được sau lần tặng hoặc bán sớm nhất (01/10/2026).")
  })

  it("never reuses for a new purchase an id that a sale still points at", async () => {
    const { result } = await renderWithGold({ goldSales: [{ ...SALE, purchaseId: 5 }] })

    act(() => {
      result.current.addGold({ date: "11/08/2026", phan: 3, buy: 900_000, store: "SJC" })
    })

    expect(result.current.gold[0].id).toBe(6)
  })

  it("refuses a gift bigger than what is left after sales", async () => {
    const { result } = await renderWithGold({ goldSales: [{ ...SALE, qty: 9 }] })

    let saved = true
    act(() => {
      saved = result.current.addGoldGift(1, { date: "16/10/2026", qty: 2 })
    })

    expect(saved).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Lần mua này chỉ còn 1 phân — không đủ để tặng 2 phân.")
  })

  it("limits a gift edit to what is left after sales", async () => {
    const { result } = await renderWithGold({ goldGifts: [{ ...GIFT, qty: 3 }], goldSales: [SALE] })

    let saved = true
    act(() => {
      saved = result.current.updateGoldGift(1, { date: "12/10/2026", qty: 9 })
    })
    expect(saved).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Lần mua này chỉ còn 8 phân — không đủ để tặng 9 phân.")

    act(() => {
      saved = result.current.updateGoldGift(1, { date: "12/10/2026", qty: 8 })
    })
    expect(saved).toBe(true)
  })

  it("records a silver sale in the silver list only, with silver wording", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [FUND],
      silver: [SILVER_PURCHASE],
      silverStores: [{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.silver).toHaveLength(1))

    act(() => {
      result.current.addSilverSale(1, { ...SELL_TWO, qty: 1, received: 2_000_000 })
    })

    expect(result.current.silverSales).toEqual([SILVER_SALE])
    expect(result.current.goldSales).toEqual([])
    expect(getStoredFinance().savings).toEqual([{ ...FUND, amount: 7_000_000 }])
    expect(toast.success).toHaveBeenCalledWith('Đã ghi lần bán 1 lượng bạc ngày 15/10/2026 vào sổ "Quỹ A"')

    act(() => {
      result.current.removeSilverSale(1)
    })

    expect(result.current.silverSales).toEqual([])
    expect(getStoredFinance().savings).toEqual([FUND])
    expect(toast.success).toHaveBeenCalledWith("Đã huỷ lần bán bạc ngày 15/10/2026")
  })
})

describe("useFinance — Sửa quỹ giữ số dư vừa đổi ở nơi khác", () => {
  const FUND = { id: "legacy:Quỹ A", name: "Quỹ A", amount: 1_000_000, target: 5_000_000 }

  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  async function renderWithFund() {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [FUND] })
    const hook = renderHook(() => useFinance())
    await waitFor(() => expect(hook.result.current.savings).toHaveLength(1))
    return hook
  }

  it("keeps money that came in meanwhile when the amount field was left alone", async () => {
    const { result } = await renderWithFund()
    // Tab khác vừa tất toán (hay bán vàng) 1.900.000 vào quỹ trong lúc hộp "Sửa quỹ" đang mở với số dư cũ.
    act(() => {
      applySavingsFundDelta("legacy:Quỹ A", "deposit", 1_900_000)
    })

    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ A"), { ...FUND, name: "Quỹ A mới", target: 8_000_000 }, false)
    })

    expect(getStoredFinance().savings).toEqual([
      { id: "legacy:Quỹ A", name: "Quỹ A mới", amount: 2_900_000, target: 8_000_000 },
    ])
    expect(result.current.savings[0].amount).toBe(2_900_000)
  })

  it("takes the typed amount when the amount field was edited", async () => {
    const { result } = await renderWithFund()
    act(() => {
      applySavingsFundDelta("legacy:Quỹ A", "deposit", 1_900_000)
    })

    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ A"), { ...FUND, amount: 4_000_000 }, true)
    })

    expect(getStoredFinance().savings[0].amount).toBe(4_000_000)
  })
})

describe("useFinance — trả nợ thẻ", () => {
  const VISA = { id: "legacy:Visa", name: "Visa", balance: 2_000_000, min: 0, limit: 50_000_000, due: "15" }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [VISA] })
  })

  it("refuses to pay a card deleted in another tab instead of reporting success", async () => {
    const result = await renderFinance()
    const visaId = cardIdOf("Visa")
    // Tab khác vừa xoá thẻ: ghi thẳng, chưa bắn sự kiện — hộp "Ghi một lần trả" ở tab này vẫn mở.
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ ...getStoredFinance(), cards: [] }))

    expect(run(() => result.current.payCard(visaId, 500_000))).toBe(false)

    expect(getStoredFinance().cards).toEqual([])
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy thẻ này nữa — có thể thẻ vừa bị xoá ở nơi khác.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("keeps a negative imported debt instead of raising it to 0", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [{ ...VISA, balance: -300_000 }] })
    const result = await renderFinance()

    expect(run(() => result.current.payCard(cardIdOf("Visa"), 100_000))).toBe(false)

    expect(getStoredFinance().cards[0].balance).toBe(-300_000)
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Thẻ "Visa" chỉ còn nợ'))
  })

  it("refuses a payment that is not a positive number", async () => {
    const result = await renderFinance()

    expect(run(() => result.current.payCard(cardIdOf("Visa"), 0))).toBe(false)
    expect(run(() => result.current.payCard(cardIdOf("Visa"), NaN))).toBe(false)

    expect(getStoredFinance().cards[0].balance).toBe(2_000_000)
    expect(toast.error).toHaveBeenCalledWith("Số tiền trả phải lớn hơn 0.")
    expect(toast.success).not.toHaveBeenCalled()
  })
})

describe("useFinance — điều chỉnh số dư quỹ", () => {
  const FUND = { id: "legacy:Quỹ A", name: "Quỹ A", amount: 1_000_000, target: 5_000_000, note: "Cũ" }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [FUND] })
  })

  it("adds to the balance it reads now, keeping a deposit and a note saved elsewhere meanwhile", async () => {
    const result = await renderFinance()
    // Tab khác vừa bán vàng vào quỹ và sửa ghi chú: ghi thẳng, chưa bắn sự kiện — hộp "Điều chỉnh" ở tab này đã mở.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...getStoredFinance(), savings: [{ ...FUND, amount: 1_300_000, note: "Mới" }] })
    )

    expect(run(() => result.current.adjustSavingsFund(fundIdOf("Quỹ A"), "deposit", 200_000))).toBe(true)

    expect(getStoredFinance().savings).toEqual([{ ...FUND, amount: 1_500_000, note: "Mới" }])
    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật quỹ tiết kiệm "Quỹ A"')
  })

  it("refuses to take out more than the fund holds instead of emptying it", async () => {
    const result = await renderFinance()

    expect(run(() => result.current.adjustSavingsFund(fundIdOf("Quỹ A"), "withdraw", 1_500_000))).toBe(false)

    expect(getStoredFinance().savings).toEqual([FUND])
    expect(toast.error).toHaveBeenCalledWith('Quỹ "Quỹ A" không đủ số dư để rút 1.500.000 ₫.')
  })

  it("refuses a fund deleted in another tab", async () => {
    const result = await renderFinance()
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ ...getStoredFinance(), savings: [] }))

    expect(run(() => result.current.adjustSavingsFund(fundIdOf("Quỹ A"), "deposit", 200_000))).toBe(false)

    expect(getStoredFinance().savings).toEqual([])
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy quỹ này nữa — có thể quỹ vừa bị xoá ở nơi khác.")
  })
})

describe("useFinance — sửa quỹ đã đổi ở nơi khác", () => {
  const FUND = { id: "legacy:Quỹ A", name: "Quỹ A", amount: 1_000_000, target: 5_000_000 }
  const SETTLED = {
    id: 1,
    month: "2026-09",
    at: "2026-09-30T14:00:00.000Z",
    direction: "deposit" as const,
    amount: 200_000,
    fundId: "legacy:Quỹ A",
    fundName: "Quỹ A",
    fundAmountBefore: 800_000,
    fundAmountAfter: 1_000_000,
  }
  const SALE = {
    id: 1,
    purchaseId: 1,
    date: "10/09/2026",
    qty: 1,
    store: "SJC",
    buy: 900_000,
    received: 950_000,
    fundId: "legacy:Quỹ A",
    fundName: "Quỹ A",
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  function breakWritesOf(key: string) {
    const realSetItem = Storage.prototype.setItem
    return vi.spyOn(Storage.prototype, "setItem").mockImplementation((k: string, value: string) => {
      if (k === key) throw new Error("QuotaExceededError")
      realSetItem.call(window.localStorage, k, value)
    })
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [FUND], goldSales: [SALE] })
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, settlements: [SETTLED] })
  })

  it("refuses to edit a fund deleted in another tab and leaves its settlement history alone", async () => {
    const result = await renderFinance()
    // Tab khác vừa xoá quỹ: ghi thẳng, chưa bắn sự kiện — hộp "Sửa quỹ" ở tab này vẫn mở.
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ ...getStoredFinance(), savings: [] }))

    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ A"), { ...FUND, name: "Quỹ B" })
    })

    expect(getStoredFinance().savings).toEqual([])
    expect(getStoredBudget().settlements[0].fundName).toBe("Quỹ A")
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy quỹ này nữa — có thể quỹ vừa bị xoá ở nơi khác.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("renames even while budget-data cannot be written: the settlement history is not rewritten", async () => {
    const result = await renderFinance()

    const spy = breakWritesOf(BUDGET_STORAGE_KEY)
    act(() => {
      result.current.updateSavingsFund(fundIdOf("Quỹ A"), { ...FUND, name: "Quỹ B" })
    })
    spy.mockRestore()

    expect(getStoredFinance().savings.map((f) => f.name)).toEqual(["Quỹ B"])
    expect(getStoredBudget().settlements[0]).toMatchObject({ fundId: "legacy:Quỹ A", fundName: "Quỹ A" })
    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật quỹ tiết kiệm "Quỹ B"')
  })
})

describe("useFinance — lịch sử tất toán của quỹ đã xoá", () => {
  const SETTLED = {
    id: 1,
    month: "2026-09",
    at: "2026-09-30T14:00:00.000Z",
    direction: "deposit" as const,
    amount: 200_000,
    fundId: "legacy:Quỹ A",
    fundName: "Quỹ A",
    fundAmountBefore: 800_000,
    fundAmountAfter: 1_000_000,
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [
        { id: "legacy:Quỹ A", name: "Quỹ A", amount: 1_000_000, target: 0 },
        { id: "legacy:Quỹ B", name: "Quỹ B", amount: 0, target: 0 },
      ],
    })
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, settlements: [SETTLED] })
  })

  function settlementFund() {
    return resolveFundRef(getStoredBudget().settlements[0], getStoredFinance().savings)
  }

  it("never lets a new fund under a deleted fund's name pick up its settlements, writing nothing to budget-data", async () => {
    const result = await renderFinance()
    const spy = vi.spyOn(Storage.prototype, "setItem")

    act(() => result.current.removeSavingsFund(fundIdOf("Quỹ A")))
    act(() => result.current.addSavingsFund({ name: "Quỹ A", amount: 0, target: 1_000_000 }))
    const budgetWrites = spy.mock.calls.filter(([key]) => key === BUDGET_STORAGE_KEY)
    spy.mockRestore()

    expect(budgetWrites).toHaveLength(0)
    expect(settlementFund()).toEqual({ fundName: "Quỹ A", fundDeleted: true })
  })

  it("does not move them to another fund renamed to that name either", async () => {
    const result = await renderFinance()

    act(() => result.current.removeSavingsFund(fundIdOf("Quỹ A")))
    act(() => result.current.updateSavingsFund(fundIdOf("Quỹ B"), { name: "Quỹ A", amount: 0, target: 0 }))

    expect(settlementFund()).toEqual({ fundName: "Quỹ A", fundDeleted: true })
  })

  it("keeps them on their fund, under its new name, when the fund is renamed", async () => {
    const result = await renderFinance()

    act(() => result.current.updateSavingsFund(fundIdOf("Quỹ A"), { name: "Quỹ C", amount: 1_000_000, target: 0 }))

    expect(settlementFund()).toEqual({ fundName: "Quỹ C", fundDeleted: false })
  })
})

describe("useFinance — lịch sử quỹ", () => {
  const NOW = "2026-12-31T03:00:00.000Z"
  const FUND = { id: "f1", name: "Quỹ A", amount: 1_000_000, target: 5_000_000 }
  const OTHER = { id: "f2", name: "Quỹ B", amount: 300_000, target: 1_000_000 }
  const OTHER_MOVE = {
    id: "m0",
    fundId: "f2",
    at: "2026-12-01T03:00:00.000Z",
    kind: "deposit" as const,
    amount: 300_000,
  }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  function financeWrites(spy: { mock: { calls: unknown[][] } }) {
    return spy.mock.calls.filter(([key]) => key === FINANCE_STORAGE_KEY)
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(NOW))
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [FUND, OTHER], fundMoves: [OTHER_MOVE] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("records the opening amount of a new fund in the same write as the fund", async () => {
    const result = await renderFinance()
    const spy = vi.spyOn(Storage.prototype, "setItem")

    act(() => result.current.addSavingsFund({ name: "Quỹ C", amount: 2_000_000, target: 10_000_000 }))

    expect(financeWrites(spy)).toHaveLength(1)
    spy.mockRestore()
    const added = getStoredFinance().savings.find((f) => f.name === "Quỹ C")
    expect(getStoredFinance().fundMoves).toEqual([
      OTHER_MOVE,
      { id: expect.any(String), fundId: added?.id, at: NOW, kind: "open", amount: 2_000_000 },
    ])
    expect(result.current.fundMoves).toEqual(getStoredFinance().fundMoves)
  })

  it("records nothing for a new fund opened at 0", async () => {
    const result = await renderFinance()

    act(() => result.current.addSavingsFund({ name: "Quỹ C", amount: 0, target: 10_000_000 }))

    expect(getStoredFinance().fundMoves).toEqual([OTHER_MOVE])
  })

  it("records an amount edited in Sửa quỹ as the change from the balance stored now", async () => {
    const result = await renderFinance()
    // Tab khác vừa bán vàng 500.000 vào quỹ trong lúc hộp "Sửa quỹ" mở: phần chênh tính trên số dư đang lưu, để
    // lịch sử vẫn cộng lại đúng số dư mới.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...getStoredFinance(), savings: [{ ...FUND, amount: 1_500_000 }, OTHER] })
    )
    const spy = vi.spyOn(Storage.prototype, "setItem")

    act(() => result.current.updateSavingsFund("f1", { ...FUND, amount: 1_200_000 }, true))

    expect(financeWrites(spy)).toHaveLength(1)
    spy.mockRestore()
    expect(getStoredFinance().savings[0].amount).toBe(1_200_000)
    expect(getStoredFinance().fundMoves).toEqual([
      OTHER_MOVE,
      { id: expect.any(String), fundId: "f1", at: NOW, kind: "edit", amount: -300_000 },
    ])
  })

  it("records nothing from Sửa quỹ when the amount was left alone or typed back unchanged", async () => {
    const result = await renderFinance()

    act(() => result.current.updateSavingsFund("f1", { ...FUND, name: "Quỹ A mới", amount: 0 }, false))
    act(() => result.current.updateSavingsFund("f1", { ...FUND, name: "Quỹ A mới" }, true))

    expect(getStoredFinance().savings[0]).toEqual({ ...FUND, name: "Quỹ A mới" })
    expect(getStoredFinance().fundMoves).toEqual([OTHER_MOVE])
  })

  it("records a balance adjustment with its note, signed by direction", async () => {
    const result = await renderFinance()

    expect(run(() => result.current.adjustSavingsFund("f1", "deposit", 200_000, "Thưởng Tết"))).toBe(true)
    expect(run(() => result.current.adjustSavingsFund("f1", "withdraw", 50_000))).toBe(true)

    expect(getStoredFinance().savings[0].amount).toBe(1_150_000)
    expect(getStoredFinance().fundMoves).toEqual([
      OTHER_MOVE,
      { id: expect.any(String), fundId: "f1", at: NOW, kind: "deposit", amount: 200_000, note: "Thưởng Tết" },
      { id: expect.any(String), fundId: "f1", at: NOW, kind: "withdraw", amount: -50_000 },
    ])
    await waitFor(() => expect(result.current.fundMoves).toHaveLength(3))
  })

  it("records nothing for a refused adjustment", async () => {
    const result = await renderFinance()

    expect(run(() => result.current.adjustSavingsFund("f1", "withdraw", 2_000_000, "Mua xe"))).toBe(false)

    expect(getStoredFinance().fundMoves).toEqual([OTHER_MOVE])
  })

  it("adds no move for a month settlement: the settlement stays its own record in budget-data", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    expect(run(() => result.current.confirmSettlement("2026-12", "f1", "deposit", 100_000))).toBe(true)

    expect(getStoredFinance().savings[0].amount).toBe(1_100_000)
    expect(getStoredFinance().fundMoves).toEqual([OTHER_MOVE])
    expect(getStoredBudget().settlements).toHaveLength(1)
  })

  it("deleting a fund drops its moves in the same write, keeping other funds' moves, settlements and sales", async () => {
    const sale = {
      id: 1,
      purchaseId: 1,
      date: "10/12/2026",
      qty: 1,
      store: "SJC",
      buy: 900_000,
      received: 950_000,
      fundId: "f1",
      fundName: "Quỹ A",
    }
    const settlement = {
      id: 1,
      month: "2026-11",
      at: "2026-11-30T14:00:00.000Z",
      direction: "deposit" as const,
      amount: 200_000,
      fundId: "f1",
      fundName: "Quỹ A",
      fundAmountBefore: 0,
      fundAmountAfter: 200_000,
    }
    const ownMove = { id: "m1", fundId: "f1", at: "2026-12-20T03:00:00.000Z", kind: "deposit" as const, amount: 1 }
    setStoredFinance({ ...getStoredFinance(), fundMoves: [OTHER_MOVE, ownMove], goldSales: [sale] })
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, settlements: [settlement] })
    const result = await renderFinance()
    const spy = vi.spyOn(Storage.prototype, "setItem")

    act(() => result.current.removeSavingsFund("f1"))

    expect(spy.mock.calls).toHaveLength(1)
    expect(financeWrites(spy)).toHaveLength(1)
    spy.mockRestore()
    expect(getStoredFinance().savings).toEqual([OTHER])
    expect(getStoredFinance().fundMoves).toEqual([OTHER_MOVE])
    expect(getStoredFinance().goldSales).toEqual([sale])
    expect(getStoredBudget().settlements).toEqual([settlement])
  })

  it("keeps the fund and its moves when the delete cannot be written", async () => {
    const result = await renderFinance()
    const before = getStoredFinance()
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError")
    })

    act(() => result.current.removeSavingsFund("f1"))

    spy.mockRestore()
    expect(getStoredFinance()).toEqual(before)
    expect(result.current.fundMoves).toEqual([OTHER_MOVE])
    expect(toast.error).toHaveBeenCalledWith('Không thể xoá quỹ tiết kiệm "Quỹ A". Vui lòng thử lại.')
  })
})
