import { describe, it, expect } from "vitest"

import { appendSnapshot, netWorthChange, netWorthChartPoints } from "@/lib/net-worth/net-worth-history-calculations"
import type { NetWorthSnapshot } from "@/lib/net-worth/net-worth-history-storage"

describe("appendSnapshot", () => {
  it("starts an empty history with the first snapshot", () => {
    expect(appendSnapshot([], { date: "2026-09-21", net: 1, savingsTotal: 1 })).toEqual([
      { date: "2026-09-21", net: 1, savingsTotal: 1 },
    ])
  })

  it("appends a new snapshot when today is not yet recorded", () => {
    const history: NetWorthSnapshot[] = [{ date: "2026-09-20", net: 1_000, savingsTotal: 500 }]
    const next = appendSnapshot(history, { date: "2026-09-21", net: 1_100, savingsTotal: 550 })

    expect(next).toHaveLength(2)
    expect(next[1]).toEqual({ date: "2026-09-21", net: 1_100, savingsTotal: 550 })
  })

  it("returns the same reference when today is already recorded with identical values", () => {
    const history: NetWorthSnapshot[] = [{ date: "2026-09-21", net: 1_000, savingsTotal: 500 }]
    const next = appendSnapshot(history, { date: "2026-09-21", net: 1_000, savingsTotal: 500 })

    expect(next).toBe(history)
    expect(next).toHaveLength(1)
  })

  it("replaces today's entry with newer values instead of duplicating it", () => {
    // Trường hợp thật: lần gọi đầu trong ngày chạy trước khi 1 hook khác (vd. useFinance) kịp
    // hydrate xong, ghi tạm giá trị 0/sai — lần gọi sau trong CÙNG ngày mang giá trị đúng phải
    // ghi đè, không được bị coi là "đã ghi hôm nay rồi" và bỏ qua.
    const history: NetWorthSnapshot[] = [{ date: "2026-09-21", net: 0, savingsTotal: 0 }]
    const next = appendSnapshot(history, { date: "2026-09-21", net: 9_999, savingsTotal: 9_999 })

    expect(next).toHaveLength(1)
    expect(next[0]).toEqual({ date: "2026-09-21", net: 9_999, savingsTotal: 9_999 })
    expect(next).not.toBe(history)
  })

  it("does not append a duplicate day when replacing — earlier days stay intact", () => {
    const history: NetWorthSnapshot[] = [
      { date: "2026-09-19", net: 1, savingsTotal: 1 },
      { date: "2026-09-20", net: 2, savingsTotal: 2 },
      { date: "2026-09-21", net: 0, savingsTotal: 0 },
    ]
    const next = appendSnapshot(history, { date: "2026-09-21", net: 3, savingsTotal: 3 })

    expect(next).toHaveLength(3)
    expect(next[0]).toEqual({ date: "2026-09-19", net: 1, savingsTotal: 1 })
    expect(next[1]).toEqual({ date: "2026-09-20", net: 2, savingsTotal: 2 })
    expect(next[2]).toEqual({ date: "2026-09-21", net: 3, savingsTotal: 3 })
  })

  it("puts a new day before a later-dated entry (backup from a device whose clock ran ahead), not after it", () => {
    const history: NetWorthSnapshot[] = [
      { date: "2026-09-19", net: 1, savingsTotal: 1 },
      { date: "2026-09-30", net: 9, savingsTotal: 9 },
    ]
    const next = appendSnapshot(history, { date: "2026-09-21", net: 2, savingsTotal: 2 })

    expect(next.map((entry) => entry.date)).toEqual(["2026-09-19", "2026-09-21", "2026-09-30"])
  })

  it("updates that day's entry in place even when a later-dated entry follows it", () => {
    const history: NetWorthSnapshot[] = [
      { date: "2026-09-19", net: 1, savingsTotal: 1 },
      { date: "2026-09-21", net: 2, savingsTotal: 2 },
      { date: "2026-09-30", net: 9, savingsTotal: 9 },
    ]

    expect(appendSnapshot(history, { date: "2026-09-21", net: 2, savingsTotal: 2 })).toBe(history)
    expect(appendSnapshot(history, { date: "2026-09-21", net: 3, savingsTotal: 3 })).toEqual([
      { date: "2026-09-19", net: 1, savingsTotal: 1 },
      { date: "2026-09-21", net: 3, savingsTotal: 3 },
      { date: "2026-09-30", net: 9, savingsTotal: 9 },
    ])
  })
})

describe("netWorthChartPoints", () => {
  const TODAY = "2026-09-25"

  function day(date: string, net: number, savingsTotal = net): NetWorthSnapshot {
    return { date, net, savingsTotal }
  }

  it("keeps the days of the last N months up to today, the first day of the range included", () => {
    const history = [day("2026-03-24", 1), day("2026-03-25", 2), day("2026-06-25", 3), day("2026-09-25", 4)]

    expect(netWorthChartPoints(history, 6, TODAY).map((p) => p.date)).toEqual([
      "2026-03-25",
      "2026-06-25",
      "2026-09-25",
    ])
    expect(netWorthChartPoints(history, 3, TODAY).map((p) => p.date)).toEqual(["2026-06-25", "2026-09-25"])
    expect(netWorthChartPoints(history, 12, TODAY)).toEqual(history)
  })

  it("keeps every day when no range is given", () => {
    const history = [day("2024-01-02", 1), day("2026-09-25", 2)]

    expect(netWorthChartPoints(history, null, TODAY)).toEqual(history)
  })

  it("leaves out days after today, which only a backup from a device whose clock ran ahead can hold", () => {
    const history = [day("2026-09-20", 1), day("2026-09-25", 2), day("2026-09-30", 9)]

    expect(netWorthChartPoints(history, null, TODAY).map((p) => p.date)).toEqual(["2026-09-20", "2026-09-25"])
  })

  it("leaves out the zero days at the start, recorded before any figure was entered, but keeps a later zero day", () => {
    const history = [day("2026-09-01", 0), day("2026-09-02", 0), day("2026-09-03", 5_000_000), day("2026-09-04", 0)]

    expect(netWorthChartPoints(history, null, TODAY).map((p) => p.date)).toEqual(["2026-09-03", "2026-09-04"])
  })

  it("keeps a day whose net worth is 0 because savings and debt cancel out", () => {
    const history = [day("2026-09-01", 0, 3_000_000), day("2026-09-02", 1_000_000)]

    expect(netWorthChartPoints(history, null, TODAY)).toEqual(history)
  })

  it("has nothing to draw while no day has a figure yet", () => {
    expect(netWorthChartPoints([day("2026-09-01", 0)], null, TODAY)).toEqual([])
    expect(netWorthChartPoints([], 6, TODAY)).toEqual([])
  })
})

describe("netWorthChange", () => {
  it("has nothing to compare with fewer than two days", () => {
    expect(netWorthChange([])).toBeNull()
    expect(netWorthChange([{ date: "2026-09-25", net: 5, savingsTotal: 5 }])).toBeNull()
  })

  it("compares the last day with the first", () => {
    const points: NetWorthSnapshot[] = [
      { date: "2026-06-01", net: 10_000_000, savingsTotal: 10_000_000 },
      { date: "2026-08-01", net: 15_000_000, savingsTotal: 9_000_000 },
      { date: "2026-09-25", net: 13_000_000, savingsTotal: 13_000_000 },
    ]

    expect(netWorthChange(points)).toEqual({ since: "2026-06-01", delta: 3_000_000 })
    expect(netWorthChange(points.slice(1))).toEqual({ since: "2026-08-01", delta: -2_000_000 })
  })
})
