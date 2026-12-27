import { describe, it, expect } from "vitest"

import { appendSnapshot } from "@/lib/net-worth/net-worth-history-calculations"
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
