import { describe, it, expect, beforeEach } from "vitest"

import {
  NET_WORTH_HISTORY_KEY,
  getStoredNetWorthHistory,
  parseNetWorthHistory,
  setStoredNetWorthHistory,
} from "@/lib/net-worth/net-worth-history-storage"

describe("net-worth-history-storage", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("returns an empty array when nothing is stored", () => {
    expect(getStoredNetWorthHistory()).toEqual([])
  })

  it("round-trips a valid history through get/set", () => {
    const history = [
      { date: "2026-09-01", net: 10_000_000, savingsTotal: 5_000_000 },
      { date: "2026-09-02", net: 10_100_000, savingsTotal: 5_100_000 },
    ]
    setStoredNetWorthHistory(history)

    expect(getStoredNetWorthHistory()).toEqual(history)
  })

  it("drops only the malformed entries, keeping the valid ones", () => {
    window.localStorage.setItem(
      NET_WORTH_HISTORY_KEY,
      JSON.stringify([
        { date: "2026-09-01", net: 10_000_000, savingsTotal: 5_000_000 },
        { date: "2026-09-02" }, // thiếu field bắt buộc
      ])
    )

    const history = getStoredNetWorthHistory()

    expect(history).toHaveLength(1)
    expect(history[0].date).toBe("2026-09-01")
  })

  it("reads the history sorted by date even if it was stored out of order", () => {
    window.localStorage.setItem(
      NET_WORTH_HISTORY_KEY,
      JSON.stringify([
        { date: "2026-09-30", net: 9, savingsTotal: 9 },
        { date: "2026-09-01", net: 1, savingsTotal: 1 },
        { date: "2026-09-15", net: 5, savingsTotal: 5 },
      ])
    )

    expect(getStoredNetWorthHistory().map((entry) => entry.date)).toEqual(["2026-09-01", "2026-09-15", "2026-09-30"])
  })

  it("sorts a history coming from a backup file or the cloud the same way", () => {
    const history = parseNetWorthHistory([
      { date: "2026-09-02", net: 2, savingsTotal: 2 },
      { date: "2026-09-01", net: 1, savingsTotal: 1 },
    ])

    expect(history.map((entry) => entry.date)).toEqual(["2026-09-01", "2026-09-02"])
  })

  it("falls back to an empty array when localStorage has corrupted JSON", () => {
    window.localStorage.setItem(NET_WORTH_HISTORY_KEY, "{not valid json")

    expect(getStoredNetWorthHistory()).toEqual([])
  })
})
