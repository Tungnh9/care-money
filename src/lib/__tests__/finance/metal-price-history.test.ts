import { describe, it, expect } from "vitest"

import { withPriceOnDay } from "@/lib/finance/metal-price-history"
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
