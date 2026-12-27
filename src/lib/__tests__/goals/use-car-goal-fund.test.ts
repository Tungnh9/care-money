import { describe, it, expect, beforeEach, vi } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"
import { toast } from "sonner"

import { getCarGoalFundName, setCarGoalFundName } from "@/lib/goals/car-goal-storage"
import { useCarGoalFund } from "@/lib/goals/use-car-goal-fund"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("useCarGoalFund", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
  })

  it("hydrates the saved fund name after mount", async () => {
    window.localStorage.setItem("car-goal-fund-name", "Quỹ mua xe")

    const { result } = renderHook(() => useCarGoalFund())

    await waitFor(() => expect(result.current.fundName).toBe("Quỹ mua xe"))
  })

  it("selecting a fund updates state and persists it", async () => {
    const { result } = renderHook(() => useCarGoalFund())
    await waitFor(() => expect(result.current.fundName).toBeNull())

    act(() => {
      result.current.selectFund("Quỹ mua xe")
    })

    expect(result.current.fundName).toBe("Quỹ mua xe")
    expect(getCarGoalFundName()).toBe("Quỹ mua xe")
  })

  it("selecting null clears the persisted fund", async () => {
    const { result } = renderHook(() => useCarGoalFund())
    act(() => {
      result.current.selectFund("Quỹ mua xe")
    })

    act(() => {
      result.current.selectFund(null)
    })

    expect(result.current.fundName).toBeNull()
    expect(getCarGoalFundName()).toBeNull()
  })

  it("shows an error toast and keeps the current fund when the choice cannot be saved", async () => {
    window.localStorage.setItem("car-goal-fund-name", "Quỹ cũ")
    const { result } = renderHook(() => useCarGoalFund())
    await waitFor(() => expect(result.current.fundName).toBe("Quỹ cũ"))
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError")
    })

    act(() => {
      result.current.selectFund("Quỹ mua xe")
    })
    spy.mockRestore()

    expect(result.current.fundName).toBe("Quỹ cũ")
    expect(getCarGoalFundName()).toBe("Quỹ cũ")
    expect(toast.error).toHaveBeenCalledWith("Không thể lưu quỹ đã chọn. Vui lòng thử lại.")
  })

  it("follows a link changed elsewhere in this tab, e.g. a fund rename on the Tài chính page", async () => {
    const { result } = renderHook(() => useCarGoalFund())
    await waitFor(() => expect(result.current.fundName).toBeNull())

    act(() => {
      setCarGoalFundName("Quỹ mua xe")
    })

    expect(result.current.fundName).toBe("Quỹ mua xe")
  })

  it("follows a link another tab removed", async () => {
    window.localStorage.setItem("car-goal-fund-name", "Quỹ cũ")
    const { result } = renderHook(() => useCarGoalFund())
    await waitFor(() => expect(result.current.fundName).toBe("Quỹ cũ"))

    act(() => {
      window.localStorage.removeItem("car-goal-fund-name")
      window.dispatchEvent(new StorageEvent("storage", { key: "car-goal-fund-name" }))
    })

    expect(result.current.fundName).toBeNull()
  })
})
