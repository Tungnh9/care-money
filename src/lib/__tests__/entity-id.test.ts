import { afterEach, describe, expect, it, vi } from "vitest"

import { legacyEntityId, newEntityId, withEntityIds } from "@/lib/entity-id"

describe("newEntityId", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("never hands out the same id twice, and never one that looks derived from a name", () => {
    const ids = Array.from({ length: 50 }, () => newEntityId())

    expect(new Set(ids).size).toBe(50)
    for (const id of ids) {
      expect(id).not.toBe("")
      expect(id.startsWith("legacy:")).toBe(false)
    }
  })

  it("still works where crypto.randomUUID is missing (app opened over plain http on the local network)", () => {
    const realCrypto = globalThis.crypto
    vi.stubGlobal("crypto", { getRandomValues: realCrypto.getRandomValues.bind(realCrypto) })

    const a = newEntityId()
    const b = newEntityId()

    expect(a).toMatch(/^[0-9a-f]{32}$/)
    expect(b).toMatch(/^[0-9a-f]{32}$/)
    expect(a).not.toBe(b)
  })
})

describe("legacyEntityId", () => {
  it("derives the same id from the same name every time", () => {
    expect(legacyEntityId("Quỹ A")).toBe("legacy:Quỹ A")
    expect(legacyEntityId("Quỹ A")).toBe(legacyEntityId("Quỹ A"))
    expect(legacyEntityId("Quỹ B")).not.toBe(legacyEntityId("Quỹ A"))
  })
})

describe("withEntityIds", () => {
  it("keeps an item's own id and gives an item saved before ids existed the id derived from its name", () => {
    const items = withEntityIds([{ id: "abc", name: "Quỹ A" }, { name: "Quỹ B" }])

    expect(items).toEqual([
      { id: "abc", name: "Quỹ A" },
      { id: "legacy:Quỹ B", name: "Quỹ B" },
    ])
  })

  it("never leaves 2 items with the same id, so editing or deleting by id only touches 1 item", () => {
    const items = withEntityIds([
      { id: "abc", name: "Quỹ A" },
      { id: "abc", name: "Quỹ B" },
      { id: "abc", name: "Quỹ C" },
      { id: "legacy:Quỹ D", name: "Quỹ X" },
      { name: "Quỹ D" },
    ])

    expect(items.map((item) => item.id)).toEqual(["abc", "abc~2", "abc~3", "legacy:Quỹ D", "legacy:Quỹ D~2"])
  })
})
