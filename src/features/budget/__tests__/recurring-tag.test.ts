import { describe, it, expect } from "vitest"

import { resolveRecurringTag } from "../recurring-tag"
import type { BudgetTag } from "@/lib/settings/settings-storage"

const TAGS: BudgetTag[] = [
  { label: "Tiền trọ", emoji: "🏡", desc: "", tint: "#E7F6EF", on: true },
  { label: "Cà phê", emoji: "☕", desc: "", tint: "#EAF1FE", on: false },
]

describe("resolveRecurringTag", () => {
  it("takes the current emoji and colour of an active tag with the same label", () => {
    const stored = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }

    expect(resolveRecurringTag(stored, TAGS)).toEqual({ label: "Tiền trọ", emoji: "🏡", tint: "#E7F6EF" })
  })

  it("keeps the template's own snapshot when the tag is turned off or gone from Settings", () => {
    const coffee = { label: "Cà phê", emoji: "🧋", tint: "#FFF0B8" }
    const gone = { label: "Đã xoá", emoji: "🗑️", tint: "#F2E9DC" }

    expect(resolveRecurringTag(coffee, TAGS)).toBe(coffee)
    expect(resolveRecurringTag(gone, TAGS)).toBe(gone)
  })

  it("keeps an untagged template untagged", () => {
    expect(resolveRecurringTag(null, TAGS)).toBeNull()
  })
})
