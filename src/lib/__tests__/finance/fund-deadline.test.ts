import { describe, it, expect } from "vitest"

import { fundDeadlinePlan } from "@/lib/finance/fund-deadline"

// Giữa tháng 12/2026 theo giờ máy.
const NOW = new Date(2026, 11, 15, 9, 0)

describe("fundDeadlinePlan", () => {
  it("splits what is left over the months from this month through the deadline month, rounded up to whole đồng", () => {
    // Tháng 12/2026 → tháng 6/2027: 7 tháng tính cả 2 đầu.
    expect(fundDeadlinePlan({ amount: 2_999_999, target: 10_000_000, deadline: "2027-06" }, NOW)).toEqual({
      status: "monthly",
      perMonth: 1_000_001,
      deadline: "2027-06",
    })
    expect(fundDeadlinePlan({ amount: 3_000_000, target: 10_000_000, deadline: "2027-06" }, NOW)).toEqual({
      status: "monthly",
      perMonth: 1_000_000,
      deadline: "2027-06",
    })
  })

  it("asks for everything left this month when the deadline is this month", () => {
    expect(fundDeadlinePlan({ amount: 400_000, target: 1_000_000, deadline: "2026-12" }, NOW)).toEqual({
      status: "monthly",
      perMonth: 600_000,
      deadline: "2026-12",
    })
  })

  it("reports a deadline already past while the target is not reached", () => {
    expect(fundDeadlinePlan({ amount: 400_000, target: 1_000_000, deadline: "2026-11" }, NOW)).toEqual({
      status: "overdue",
      deadline: "2026-11",
    })
    expect(fundDeadlinePlan({ amount: 0, target: 1_000_000, deadline: "2025-12" }, NOW)).toEqual({
      status: "overdue",
      deadline: "2025-12",
    })
  })

  it("has nothing to say once the target is reached, before or after the deadline", () => {
    expect(fundDeadlinePlan({ amount: 1_000_000, target: 1_000_000, deadline: "2027-06" }, NOW)).toBeNull()
    expect(fundDeadlinePlan({ amount: 1_200_000, target: 1_000_000, deadline: "2026-01" }, NOW)).toBeNull()
    expect(fundDeadlinePlan({ amount: 0, target: 0, deadline: "2027-06" }, NOW)).toBeNull()
  })

  it("has nothing to say without a deadline", () => {
    expect(fundDeadlinePlan({ amount: 0, target: 1_000_000 }, NOW)).toBeNull()
  })

  it("counts months across years by the calendar, not by 30-day blocks", () => {
    // 31/12/2026 → tháng 1/2027: còn 2 tháng (12 và 1), dù chỉ còn vài ngày.
    expect(
      fundDeadlinePlan({ amount: 0, target: 1_000_001, deadline: "2027-01" }, new Date(2026, 11, 31, 23, 0))
    ).toEqual({ status: "monthly", perMonth: 500_001, deadline: "2027-01" })
  })
})
