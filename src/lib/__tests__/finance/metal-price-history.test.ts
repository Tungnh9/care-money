import { describe, it, expect } from "vitest"

import { metalPriceChartSeries, withPriceOnDay } from "@/lib/finance/metal-price-history"
import type { MetalStore } from "@/lib/finance/types"

const STORE: MetalStore = {
  id: "s1",
  name: "SJC",
  price: "940.000",
  history: [
    { day: "2026-09-01", price: 930_000 },
    { day: "2026-09-20", price: 940_000 },
  ],
}

describe("withPriceOnDay", () => {
  it("sets the price and adds the day's point, as a number, after the earlier days", () => {
    expect(withPriceOnDay(STORE, "950.000", "2026-09-25")).toEqual({
      ...STORE,
      price: "950.000",
      history: [
        { day: "2026-09-01", price: 930_000 },
        { day: "2026-09-20", price: 940_000 },
        { day: "2026-09-25", price: 950_000 },
      ],
    })
  })

  it("starts the history of a store that has none with the day's point", () => {
    expect(withPriceOnDay({ id: "s1", name: "SJC", price: "" }, "9", "2026-09-25")).toEqual({
      id: "s1",
      name: "SJC",
      price: "9",
      history: [{ day: "2026-09-25", price: 9 }],
    })
  })

  it("overwrites the day's point on every keystroke, keeping a single point for that day", () => {
    let store = STORE
    for (const typed of ["9", "95", "955", "955.0", "955.00", "955.000"])
      store = withPriceOnDay(store, typed, "2026-09-20")

    expect(store.history).toEqual([
      { day: "2026-09-01", price: 930_000 },
      { day: "2026-09-20", price: 955_000 },
    ])
  })

  it("puts a day between two recorded days in its place", () => {
    expect(withPriceOnDay(STORE, "935.000", "2026-09-10").history).toEqual([
      { day: "2026-09-01", price: 930_000 },
      { day: "2026-09-10", price: 935_000 },
      { day: "2026-09-20", price: 940_000 },
    ])
  })

  it("removes only the day's point when the box is cleared, or holds no price", () => {
    for (const typed of ["", "0", "000", "abc"]) {
      expect(withPriceOnDay(STORE, typed, "2026-09-20")).toEqual({
        ...STORE,
        price: typed,
        history: [{ day: "2026-09-01", price: 930_000 }],
      })
    }
  })

  it("keeps no history key once the last point is removed", () => {
    const store = withPriceOnDay(
      { id: "s1", name: "SJC", price: "9", history: [{ day: "2026-09-25", price: 9 }] },
      "",
      "2026-09-25"
    )

    expect(store).toStrictEqual({ id: "s1", name: "SJC", price: "" })
  })

  it("does not record a price too long to be a number", () => {
    expect(withPriceOnDay(STORE, "9".repeat(400), "2026-09-25").history).toEqual(STORE.history)
  })

  it("leaves the store it was given untouched", () => {
    const before = structuredClone(STORE)
    withPriceOnDay(STORE, "950.000", "2026-09-20")

    expect(STORE).toEqual(before)
  })
})

describe("metalPriceChartSeries", () => {
  const TODAY = "2026-09-25"

  it("draws each store's recorded days, adding today's current price when today has no point yet", () => {
    expect(metalPriceChartSeries([STORE], null, TODAY)).toEqual([
      {
        id: "s1",
        name: "SJC",
        slot: 0,
        points: [
          { day: "2026-09-01", price: 930_000 },
          { day: "2026-09-20", price: 940_000 },
          { day: TODAY, price: 940_000 },
        ],
      },
    ])
  })

  it("shows a store with no history yet — as right after the upgrade — as a single point: today's current price", () => {
    const stores: MetalStore[] = [{ id: "s1", name: "SJC", price: "950.000" }]

    expect(metalPriceChartSeries(stores, 3, TODAY)).toEqual([
      { id: "s1", name: "SJC", slot: 0, points: [{ day: TODAY, price: 950_000 }] },
    ])
    // Chỉ để vẽ: cửa hàng không bị sửa.
    expect(stores).toStrictEqual([{ id: "s1", name: "SJC", price: "950.000" }])
  })

  it("keeps the point typed today as it is", () => {
    const store: MetalStore = { ...STORE, price: "945.000", history: [{ day: TODAY, price: 945_000 }] }

    expect(metalPriceChartSeries([store], null, TODAY)[0].points).toEqual([{ day: TODAY, price: 945_000 }])
  })

  it("adds no point for today while a store has no price, and draws no line for a store with neither", () => {
    const stores: MetalStore[] = [
      { ...STORE, price: "" },
      { id: "s2", name: "PNJ", price: "0" },
      { id: "s3", name: "DOJI", price: "" },
    ]

    expect(metalPriceChartSeries(stores, null, TODAY)).toEqual([
      { id: "s1", name: "SJC", slot: 0, points: STORE.history },
    ])
  })

  it("keeps the days of the last months up to today, the first day of the range included; null keeps every day", () => {
    const store: MetalStore = {
      id: "s1",
      name: "SJC",
      price: "",
      history: [
        { day: "2025-09-24", price: 800_000 },
        { day: "2025-09-25", price: 810_000 },
        { day: "2026-06-24", price: 900_000 },
        { day: "2026-06-25", price: 910_000 },
        { day: "2026-09-25", price: 950_000 },
      ],
    }
    const days = (months: number | null) => metalPriceChartSeries([store], months, TODAY)[0].points.map((p) => p.day)

    expect(days(3)).toEqual(["2026-06-25", "2026-09-25"])
    expect(days(12)).toEqual(["2025-09-25", "2026-06-24", "2026-06-25", "2026-09-25"])
    expect(days(null)).toEqual(["2025-09-24", "2025-09-25", "2026-06-24", "2026-06-25", "2026-09-25"])
  })

  it("draws no line for a store whose days all fall before the range", () => {
    const store: MetalStore = { id: "s1", name: "SJC", price: "", history: [{ day: "2026-01-10", price: 900_000 }] }

    expect(metalPriceChartSeries([store], 3, TODAY)).toEqual([])
    expect(metalPriceChartSeries([store], null, TODAY)).toHaveLength(1)
  })

  it("leaves out days after today, which only come from a backup made on a device whose clock ran fast", () => {
    const store: MetalStore = {
      ...STORE,
      history: [...(STORE.history ?? []), { day: "2026-09-30", price: 990_000 }],
    }

    expect(metalPriceChartSeries([store], null, TODAY)[0].points.at(-1)).toEqual({ day: TODAY, price: 940_000 })
  })

  it("keeps each store's place in the store list, so a store keeps its colour when another one has no line", () => {
    const stores: MetalStore[] = [
      { id: "s1", name: "SJC", price: "" },
      { id: "s2", name: "PNJ", price: "800.000" },
      { id: "s3", name: "DOJI", price: "820.000" },
    ]

    expect(metalPriceChartSeries(stores, null, TODAY).map((series) => [series.name, series.slot])).toEqual([
      ["PNJ", 1],
      ["DOJI", 2],
    ])
  })
})
