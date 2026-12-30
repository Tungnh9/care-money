import { describe, it, expect, beforeEach, vi } from "vitest"

import { onDataChanged } from "@/lib/data-change-bus"
import { findCarGoalFund, getCarGoalFundId, setCarGoalFundId } from "@/lib/goals/car-goal-storage"

describe("car-goal-storage", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("returns null when nothing has been saved yet", () => {
    expect(getCarGoalFundId()).toBeNull()
  })

  it("roundtrips a saved fund name", () => {
    setCarGoalFundId("Quỹ mua xe")
    expect(getCarGoalFundId()).toBe("Quỹ mua xe")
  })

  it("clears the saved fund name when set to null", () => {
    setCarGoalFundId("Quỹ mua xe")
    setCarGoalFundId(null)
    expect(getCarGoalFundId()).toBeNull()
  })

  it("returns null instead of throwing when localStorage read fails", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => {
      throw new Error("blocked")
    })

    expect(getCarGoalFundId()).toBeNull()

    spy.mockRestore()
  })
  it("notifies data-change listeners on every save, like the other storages", () => {
    const listener = vi.fn()
    const unsubscribe = onDataChanged(listener)

    setCarGoalFundId("Quỹ mua xe")
    setCarGoalFundId(null)

    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
  })
})

describe("findCarGoalFund", () => {
  const SAVINGS = [
    { id: "f1", name: "Quỹ mua xe" },
    { id: "legacy:Quỹ cũ", name: "Quỹ cũ đã đổi tên" },
  ]

  it("finds the linked fund by its id", () => {
    expect(findCarGoalFund(SAVINGS, "f1")?.name).toBe("Quỹ mua xe")
  })

  it("still finds a fund from a link saved by name before funds had ids, even after the fund was renamed", () => {
    expect(findCarGoalFund(SAVINGS, "Quỹ cũ")?.name).toBe("Quỹ cũ đã đổi tên")
  })

  it("finds nothing for no link, a deleted fund, or an old name link that a newer fund happens to share", () => {
    expect(findCarGoalFund(SAVINGS, null)).toBeUndefined()
    expect(findCarGoalFund(SAVINGS, "f9")).toBeUndefined()
    // "Quỹ mua xe" ở đây là tên của 1 quỹ cũ đã xoá; quỹ "Quỹ mua xe" hiện có được tạo sau (id ngẫu nhiên).
    expect(findCarGoalFund(SAVINGS, "Quỹ mua xe")).toBeUndefined()
  })
})
