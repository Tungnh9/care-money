import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { act, renderHook } from "@testing-library/react"

import { useRecordTodayNetWorth } from "../../hooks/use-record-today-net-worth"
import { notifyDataChanged } from "@/lib/data-change-bus"
import { FINANCE_STORAGE_KEY } from "@/lib/finance/finance-storage"
import {
  NET_WORTH_HISTORY_KEY,
  getStoredNetWorthHistory,
  setStoredNetWorthHistory,
} from "@/lib/net-worth/net-worth-history-storage"
import { useNetWorthHistory } from "@/lib/net-worth/use-net-worth-history"

// finance-data viết tay đúng dạng bản sao lưu cũ (mọi bản app sau này vẫn phải đọc được): 1 quỹ tiết kiệm, có thể kèm
// 1 thẻ đang nợ — tài sản ròng = savings − debt.
function storeFinance(savings: number, debt = 0, target = 100_000_000) {
  window.localStorage.setItem(
    FINANCE_STORAGE_KEY,
    JSON.stringify({
      savings: [{ name: "Quỹ khẩn cấp", amount: savings, target }],
      cards: debt ? [{ name: "Visa", balance: debt, min: 0, limit: 50_000_000, due: "15" }] : [],
    })
  )
}

// Đúng thứ tự thẻ "Tài sản ròng theo thời gian" gọi: useNetWorthHistory trước, hook ghi sau.
function renderRecorder() {
  return renderHook(() => {
    const api = useNetWorthHistory()
    useRecordTodayNetWorth(api.recordSnapshot)
    return api
  })
}

describe("useRecordTodayNetWorth", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 8, 25, 9, 0))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("records today's net worth from the stored figures as soon as it mounts, after the days already kept", () => {
    storeFinance(5_000_000, 1_000_000)
    setStoredNetWorthHistory([{ date: "2026-09-20", net: 3_000_000, savingsTotal: 3_000_000 }])

    const { result } = renderRecorder()

    const expected = [
      { date: "2026-09-20", net: 3_000_000, savingsTotal: 3_000_000 },
      { date: "2026-09-25", net: 4_000_000, savingsTotal: 5_000_000 },
    ]
    expect(getStoredNetWorthHistory()).toEqual(expected)
    expect(result.current.history).toEqual(expected)
  })

  it("updates today's point when the figures change on this page", () => {
    storeFinance(5_000_000)
    renderRecorder()

    // Như persist của useFinance: ghi finance-data rồi báo cho cả app.
    act(() => {
      storeFinance(7_000_000, 500_000)
      notifyDataChanged()
    })

    expect(getStoredNetWorthHistory()).toEqual([{ date: "2026-09-25", net: 6_500_000, savingsTotal: 7_000_000 }])
  })

  it("updates today's point when another tab changes the figures", () => {
    storeFinance(5_000_000)
    renderRecorder()

    act(() => {
      storeFinance(8_000_000)
      window.dispatchEvent(new StorageEvent("storage", { key: FINANCE_STORAGE_KEY }))
    })

    expect(getStoredNetWorthHistory()).toEqual([{ date: "2026-09-25", net: 8_000_000, savingsTotal: 8_000_000 }])
  })

  it("writes nothing while today's point already holds the stored figures", () => {
    storeFinance(5_000_000)
    setStoredNetWorthHistory([{ date: "2026-09-25", net: 5_000_000, savingsTotal: 5_000_000 }])
    const setItem = vi.spyOn(Storage.prototype, "setItem")

    renderRecorder()
    // Đổi mục tiêu của quỹ: finance-data đổi nhưng tài sản ròng thì không.
    act(() => {
      storeFinance(5_000_000, 0, 200_000_000)
      notifyDataChanged()
    })

    expect(setItem.mock.calls.filter(([key]) => key === NET_WORTH_HISTORY_KEY)).toEqual([])
  })

  it("does not throw and keeps the history as stored when today's point cannot be saved", () => {
    storeFinance(5_000_000)
    setStoredNetWorthHistory([{ date: "2026-09-20", net: 3_000_000, savingsTotal: 3_000_000 }])
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })

    const { result } = renderRecorder()

    expect(result.current.history).toEqual([{ date: "2026-09-20", net: 3_000_000, savingsTotal: 3_000_000 }])
    expect(getStoredNetWorthHistory()).toEqual([{ date: "2026-09-20", net: 3_000_000, savingsTotal: 3_000_000 }])
  })
})
