import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"

import {
  DEFAULT_FINANCE_STATE,
  FINANCE_STORAGE_KEY,
  getStoredFinance,
  setStoredFinance,
  applySavingsFundDelta,
  applyCardBalanceDelta,
} from "@/lib/finance/finance-storage"
import type {
  CreditCard,
  FundMove,
  MetalGift,
  MetalSale,
  SavingsFund,
  SilverPurchase,
  SilverStore,
} from "@/lib/finance/types"

describe("getStoredFinance", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("falls back to an empty array when a field holding a list is not an array at all", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_FINANCE_STATE, savings: "not an array" })
    )

    expect(getStoredFinance().savings).toEqual([])
  })

  it("keeps every field of a savings fund and a credit card through a stored round trip", () => {
    // Đọc trả về bản đã qua schema (field lạ bị bỏ) — field nào thiếu khỏi schema sẽ âm thầm rụng ở lần
    // ghi kế tiếp. Required<...>: thêm 1 field vào kiểu thì fixture này buộc phải đổi theo.
    const fund: Required<SavingsFund> = {
      id: "legacy:Quỹ khẩn cấp",
      name: "Quỹ khẩn cấp",
      amount: 5_000_000,
      target: 20_000_000,
      note: "Giữ đủ 6 tháng chi tiêu",
      deadline: "2027-06",
    }
    const card: Required<CreditCard> = {
      id: "legacy:Thẻ Visa",
      name: "Thẻ Visa",
      balance: 2_000_000,
      min: 200_000,
      limit: 15_000_000,
      due: "15",
      color: "#FF8A3D",
    }
    const state = { ...DEFAULT_FINANCE_STATE, savings: [fund], cards: [card] }

    setStoredFinance(state)

    expect(getStoredFinance()).toEqual(state)
  })

  it("drops only the malformed element of a list field, keeping its valid siblings", () => {
    const validCard = {
      id: "legacy:Thẻ tốt",
      name: "Thẻ tốt",
      balance: 1_000_000,
      min: 100_000,
      limit: 10_000_000,
      due: "15",
    }
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_FINANCE_STATE, cards: [{ name: "Thẻ lỗi" }, validCard] })
    )

    expect(getStoredFinance().cards).toEqual([validCard])
  })

  it("keeps every other gold purchase when one was saved with a non-finite weight (stored as null)", () => {
    const good = { id: 1, date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" }
    const broken = { id: 2, date: "12/08/2026", phan: Infinity, buy: 910_000, store: "SJC" }
    // JSON.stringify ghi Infinity thành null — đúng thứ localStorage giữ lại sau khi gõ "1e400".
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        gold: [good, broken],
        goldStores: [{ id: "legacy:SJC", name: "SJC", price: "" }],
      })
    )

    expect(getStoredFinance().gold).toEqual([good])
  })

  it("keeps a valid field untouched even when a sibling field is malformed", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        savings: [{ id: "legacy:Quỹ hợp lệ", name: "Quỹ hợp lệ", amount: 1_000_000, target: 2_000_000 }],
        gold: "corrupted",
      })
    )

    const state = getStoredFinance()
    expect(state.savings).toEqual([
      { id: "legacy:Quỹ hợp lệ", name: "Quỹ hợp lệ", amount: 1_000_000, target: 2_000_000 },
    ])
    expect(state.gold).toEqual([])
  })

  it("falls back to defaults when localStorage has corrupted JSON", () => {
    window.localStorage.setItem(FINANCE_STORAGE_KEY, "{not valid json")

    expect(getStoredFinance()).toEqual(DEFAULT_FINANCE_STATE)
  })

  it("migrates a legacy single goldPrice + storeless purchases into one default store", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        savings: [],
        cards: [],
        gold: [
          { id: 1, date: "10/08/2026", phan: 20, buy: 900_000 },
          { id: 2, date: "12/08/2026", phan: 5, buy: 910_000 },
        ],
        goldPrice: "935.000",
        invests: [],
      })
    )

    const state = getStoredFinance()

    expect(state.goldStores).toEqual([{ id: "legacy:Chưa gắn cửa hàng", name: "Chưa gắn cửa hàng", price: "935.000" }])
    expect(state.gold).toEqual([
      { id: 1, date: "10/08/2026", phan: 20, buy: 900_000, store: "Chưa gắn cửa hàng" },
      { id: 2, date: "12/08/2026", phan: 5, buy: 910_000, store: "Chưa gắn cửa hàng" },
    ])
  })

  it("leaves already-new-shape data untouched (does not re-migrate)", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        savings: [],
        cards: [],
        gold: [{ id: 1, date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" }],
        goldStores: [{ id: "legacy:SJC", name: "SJC", price: "935.000" }],
        invests: [],
      })
    )

    const state = getStoredFinance()

    expect(state.goldStores).toEqual([{ id: "legacy:SJC", name: "SJC", price: "935.000" }])
    expect(state.gold).toEqual([{ id: 1, date: "10/08/2026", phan: 20, buy: 900_000, store: "SJC" }])
  })

  it("stays empty (no synthetic store) when there is no legacy gold data at all", () => {
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ savings: [], cards: [], invests: [] }))

    const state = getStoredFinance()

    expect(state.goldStores).toEqual([])
    expect(state.gold).toEqual([])
  })

  it("preserves the legacy price into a default store even when the purchase list itself is corrupted", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ savings: [], cards: [], gold: "corrupted", goldPrice: "935.000", invests: [] })
    )

    const state = getStoredFinance()

    expect(state.goldStores).toEqual([{ id: "legacy:Chưa gắn cửa hàng", name: "Chưa gắn cửa hàng", price: "935.000" }])
    expect(state.gold).toEqual([])
  })
})

describe("applySavingsFundDelta", () => {
  beforeEach(() => {
    window.localStorage.clear()
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 100_000, target: 500_000 }],
    })
  })

  it("deposits and returns the correct before/after balance", () => {
    const result = applySavingsFundDelta("legacy:Quỹ A", "deposit", 50_000)

    expect(result).toEqual({ ok: true, before: 100_000, after: 150_000 })
    expect(getStoredFinance().savings[0].amount).toBe(150_000)
  })

  it("withdraws and decreases the balance", () => {
    const result = applySavingsFundDelta("legacy:Quỹ A", "withdraw", 40_000)

    expect(result).toEqual({ ok: true, before: 100_000, after: 60_000 })
    expect(getStoredFinance().savings[0].amount).toBe(60_000)
  })

  it("allows a withdraw exactly equal to the balance, zeroing the fund", () => {
    const result = applySavingsFundDelta("legacy:Quỹ A", "withdraw", 100_000)

    expect(result).toEqual({ ok: true, before: 100_000, after: 0 })
  })

  it("rejects a withdraw greater than the balance and leaves storage untouched", () => {
    const result = applySavingsFundDelta("legacy:Quỹ A", "withdraw", 200_000)

    expect(result).toEqual({ ok: false, reason: "insufficient-balance" })
    expect(getStoredFinance().savings[0].amount).toBe(100_000)
  })

  it("finds the fund by its id, whatever its name is now", () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [
        { id: "f1", name: "Quỹ mới", amount: 1_000, target: 0 },
        { id: "f2", name: "Quỹ A", amount: 5_000, target: 0 },
      ],
    })

    expect(applySavingsFundDelta("f1", "deposit", 500)).toEqual({ ok: true, before: 1_000, after: 1_500 })
    expect(getStoredFinance().savings.map((f) => f.amount)).toEqual([1_500, 5_000])
    expect(applySavingsFundDelta("Quỹ A", "deposit", 500)).toEqual({ ok: false, reason: "fund-not-found" })
  })

  it("rejects an unknown fund id and leaves storage untouched", () => {
    const result = applySavingsFundDelta("Quỹ không tồn tại", "deposit", 10_000)

    expect(result).toEqual({ ok: false, reason: "fund-not-found" })
    expect(getStoredFinance().savings).toHaveLength(1)
  })

  it("always reads the current stored value, not a stale one", () => {
    // Mô phỏng 1 tab khác đã ghi đè quỹ trước khi lệnh này chạy.
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 9_000, target: 500_000 }],
    })

    const result = applySavingsFundDelta("legacy:Quỹ A", "deposit", 1_000)

    expect(result).toEqual({ ok: true, before: 9_000, after: 10_000 })
  })

  it("refuses an amount that is not a positive number and leaves storage untouched", () => {
    const before = window.localStorage.getItem(FINANCE_STORAGE_KEY)

    for (const amount of [NaN, Infinity, 0, -5_000]) {
      expect(applySavingsFundDelta("legacy:Quỹ A", "deposit", amount)).toEqual({ ok: false, reason: "invalid-amount" })
      expect(applySavingsFundDelta("legacy:Quỹ A", "withdraw", amount)).toEqual({ ok: false, reason: "invalid-amount" })
    }

    expect(window.localStorage.getItem(FINANCE_STORAGE_KEY)).toBe(before)
    expect(getStoredFinance().savings[0].amount).toBe(100_000)
  })
})

describe("applySavingsFundDelta — dòng lịch sử quỹ", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-31T03:00:00.000Z"))
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "f1", name: "Quỹ A", amount: 100_000, target: 500_000 }],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("records a manual deposit or withdrawal in the same single write as the balance", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem")

    expect(applySavingsFundDelta("f1", "deposit", 50_000, { note: "  Thưởng Tết " })).toEqual({
      ok: true,
      before: 100_000,
      after: 150_000,
    })
    expect(applySavingsFundDelta("f1", "withdraw", 30_000, {})).toEqual({ ok: true, before: 150_000, after: 120_000 })

    expect(setItem).toHaveBeenCalledTimes(2)
    setItem.mockRestore()
    const { savings, fundMoves } = getStoredFinance()
    expect(savings[0].amount).toBe(120_000)
    expect(fundMoves).toEqual([
      {
        id: expect.any(String),
        fundId: "f1",
        at: "2026-12-31T03:00:00.000Z",
        kind: "deposit",
        amount: 50_000,
        note: "Thưởng Tết",
      },
      { id: expect.any(String), fundId: "f1", at: "2026-12-31T03:00:00.000Z", kind: "withdraw", amount: -30_000 },
    ])
    expect(fundMoves[0].id).not.toBe(fundMoves[1].id)
  })

  it("records nothing for a month settlement, which keeps its own record in budget-data", () => {
    applySavingsFundDelta("f1", "deposit", 50_000)

    expect(getStoredFinance().fundMoves).toEqual([])
  })

  it("records nothing when the change is refused", () => {
    applySavingsFundDelta("f1", "withdraw", 500_000, { note: "x" })
    applySavingsFundDelta("khác", "deposit", 1, { note: "x" })
    applySavingsFundDelta("f1", "deposit", 0, { note: "x" })

    expect(getStoredFinance().fundMoves).toEqual([])
    expect(getStoredFinance().savings[0].amount).toBe(100_000)
  })

  it("writes neither the balance nor the move when storage is full", () => {
    const before = window.localStorage.getItem(FINANCE_STORAGE_KEY)
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError")
    })

    expect(() => applySavingsFundDelta("f1", "deposit", 50_000, {})).toThrow()

    setItem.mockRestore()
    expect(window.localStorage.getItem(FINANCE_STORAGE_KEY)).toBe(before)
  })
})

describe("applyCardBalanceDelta", () => {
  const visa = { id: "legacy:Visa", name: "Visa", balance: 1_000_000, min: 100_000, limit: 10_000_000, due: "15" }
  const master = { id: "legacy:Master", name: "Master", balance: 300_000, min: 50_000, limit: 5_000_000, due: "20" }

  beforeEach(() => {
    window.localStorage.clear()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [visa, master] })
  })

  it("raises the debt and returns before/after", () => {
    const result = applyCardBalanceDelta("legacy:Visa", 500_000)

    expect(result).toEqual({ ok: true, before: 1_000_000, after: 1_500_000 })
    expect(getStoredFinance().cards[0].balance).toBe(1_500_000)
  })

  it("lowers the debt down to exactly zero", () => {
    const result = applyCardBalanceDelta("legacy:Visa", -1_000_000)

    expect(result).toEqual({ ok: true, before: 1_000_000, after: 0 })
    expect(getStoredFinance().cards[0].balance).toBe(0)
  })

  it("refuses to push the debt below zero and leaves storage untouched", () => {
    const result = applyCardBalanceDelta("legacy:Visa", -1_000_001)

    expect(result).toEqual({ ok: false, reason: "insufficient-debt", balance: 1_000_000 })
    expect(getStoredFinance().cards[0].balance).toBe(1_000_000)
  })

  it("refuses an unknown card and leaves storage untouched", () => {
    const result = applyCardBalanceDelta("Không có", 10_000)

    expect(result).toEqual({ ok: false, reason: "card-not-found" })
    expect(getStoredFinance().cards).toEqual([visa, master])
  })

  it("always reads the current stored value, not a stale one", () => {
    // Mô phỏng 1 tab khác đã ghi đè dư nợ trước khi lệnh này chạy.
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [{ ...visa, balance: 9_000 }] })

    const result = applyCardBalanceDelta("legacy:Visa", 1_000)

    expect(result).toEqual({ ok: true, before: 9_000, after: 10_000 })
  })

  it("finds the card by its id, whatever it is called now", () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [{ ...visa, name: "Visa Gold" }, master] })

    expect(applyCardBalanceDelta("legacy:Visa", 1_000)).toEqual({ ok: true, before: 1_000_000, after: 1_001_000 })
    expect(applyCardBalanceDelta("Visa Gold", 1_000)).toEqual({ ok: false, reason: "card-not-found" })
  })

  it("touches only the named card", () => {
    applyCardBalanceDelta("legacy:Visa", 1_000)

    expect(getStoredFinance().cards).toEqual([{ ...visa, balance: 1_001_000 }, master])
  })

  it("refuses a delta that is not a finite number and leaves storage untouched", () => {
    // NaN ghi vào JSON thành null — lần đọc sau creditCardSchema bỏ luôn cả thẻ.
    for (const delta of [NaN, Infinity, -Infinity]) {
      expect(applyCardBalanceDelta("legacy:Visa", delta)).toEqual({ ok: false, reason: "invalid-delta" })
    }

    expect(getStoredFinance().cards).toEqual([visa, master])
  })

  it("lets a debt increase through on a card whose imported balance is already negative", () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [{ ...visa, balance: -500_000 }, master] })

    expect(applyCardBalanceDelta("legacy:Visa", 300_000)).toEqual({ ok: true, before: -500_000, after: -200_000 })
    expect(getStoredFinance().cards[0].balance).toBe(-200_000)
  })

  it("still refuses to lower a debt that is already negative", () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [{ ...visa, balance: -500_000 }, master] })

    expect(applyCardBalanceDelta("legacy:Visa", -1)).toEqual({
      ok: false,
      reason: "insufficient-debt",
      balance: -500_000,
    })
    expect(getStoredFinance().cards[0].balance).toBe(-500_000)
  })
})

describe("parseFinanceState — tên quỹ/thẻ trùng đã lưu", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("renames later savings funds and cards that share a name so each one can be edited on its own", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        savings: [
          { name: "Quỹ A", amount: 100, target: 1_000 },
          { name: "Quỹ A", amount: 5_000, target: 9_000 },
          { name: "Quỹ A (2)", amount: 7, target: 8 },
        ],
        cards: [
          { name: "Visa", balance: 1, min: 1, limit: 10, due: "5" },
          { name: "Visa", balance: 2, min: 2, limit: 20, due: "6" },
        ],
      })
    )

    const state = getStoredFinance()

    // Mục đầu giữ tên (là mục FundPicker/mục tiêu xe/tất toán vốn đang chọn); "Quỹ A (2)" đã có sẵn
    // nên bản trùng thứ 2 nhận "Quỹ A (3)". Không số dư nào bị mất.
    expect(state.savings.map((f) => [f.name, f.amount])).toEqual([
      ["Quỹ A", 100],
      ["Quỹ A (3)", 5_000],
      ["Quỹ A (2)", 7],
    ])
    // id dựng từ tên SAU khi khử trùng: 3 quỹ cũ cùng tên vẫn có 3 id khác nhau.
    expect(state.savings.map((f) => f.id)).toEqual(["legacy:Quỹ A", "legacy:Quỹ A (3)", "legacy:Quỹ A (2)"])
    expect(state.cards.map((c) => [c.name, c.balance])).toEqual([
      ["Visa", 1],
      ["Visa (2)", 2],
    ])
    expect(state.cards.map((c) => c.id)).toEqual(["legacy:Visa", "legacy:Visa (2)"])
  })

  it("deposits a settlement into one fund only, even when the stored data had two funds with that name", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        savings: [
          { name: "Quỹ A", amount: 100, target: 1_000 },
          { name: "Quỹ A", amount: 5_000, target: 9_000 },
        ],
      })
    )

    const result = applySavingsFundDelta("legacy:Quỹ A", "deposit", 10)

    expect(result).toEqual({ ok: true, before: 100, after: 110 })
    expect(getStoredFinance().savings.map((f) => [f.name, f.amount])).toEqual([
      ["Quỹ A", 110],
      ["Quỹ A (2)", 5_000],
    ])
  })
})

describe("getStoredFinance — tích lũy bạc", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("keeps every field of a silver purchase and a silver store through a stored round trip", () => {
    const purchase: Required<SilverPurchase> = { id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "Phú Quý" }
    const store: Required<SilverStore> = {
      id: "legacy:Phú Quý",
      name: "Phú Quý",
      price: "2.000.000",
      history: [{ day: "2026-08-10", price: 2_000_000 }],
    }
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, silver: [purchase], silverStores: [store] })

    expect(getStoredFinance().silver).toEqual([purchase])
    expect(getStoredFinance().silverStores).toEqual([store])
  })

  it("drops only the malformed silver purchase, keeping its valid siblings", () => {
    const valid = { id: 2, date: "11/08/2026", luong: 5, buy: 1_900_000, store: "Phú Quý" }
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_FINANCE_STATE, silver: [{ id: 1, date: "10/08/2026", luong: null }, valid] })
    )

    expect(getStoredFinance().silver).toEqual([valid])
  })

  it("reads no silver from data saved before silver existed, leaving gold as it was", () => {
    const gold = [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }]
    const goldStores = [{ id: "legacy:SJC", name: "SJC", price: "950.000" }]
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ savings: [], cards: [], gold, goldStores, invests: [] })
    )

    const stored = getStoredFinance()
    expect(stored.silver).toEqual([])
    expect(stored.silverStores).toEqual([])
    expect(stored.gold).toEqual(gold)
    expect(stored.goldStores).toEqual(goldStores)
  })

  it("leaves silver alone while migrating legacy gold data", () => {
    const silver = [{ id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "Phú Quý" }]
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        goldPrice: "950.000",
        gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000 }],
        silver,
        silverStores: [{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }],
      })
    )

    const stored = getStoredFinance()
    expect(stored.goldStores).toEqual([{ id: "legacy:Chưa gắn cửa hàng", name: "Chưa gắn cửa hàng", price: "950.000" }])
    expect(stored.silver).toEqual(silver)
    expect(stored.silverStores).toEqual([{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }])
  })
})

describe("getStoredFinance — lần tặng vàng/bạc", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("keeps every field of a gold and a silver gift through a stored round trip", () => {
    const goldGift: Required<MetalGift> = {
      id: 1,
      purchaseId: 3,
      date: "12/10/2026",
      qty: 1,
      store: "SJC",
      buy: 900_000,
      note: "tặng mẹ",
    }
    const silverGift: Required<MetalGift> = {
      id: 1,
      purchaseId: 1,
      date: "13/10/2026",
      qty: 2,
      store: "Phú Quý",
      buy: 1_800_000,
      note: "tặng bạn",
    }
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldGifts: [goldGift], silverGifts: [silverGift] })

    expect(getStoredFinance().goldGifts).toEqual([goldGift])
    expect(getStoredFinance().silverGifts).toEqual([silverGift])
  })

  it("drops only the malformed gift, keeping its valid siblings", () => {
    const valid = { id: 2, purchaseId: 1, date: "12/10/2026", qty: 1, store: "SJC", buy: 900_000 }
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        goldGifts: [{ id: 1, purchaseId: 1, date: "11/10/2026", qty: null, store: "SJC", buy: 900_000 }, valid],
      })
    )

    expect(getStoredFinance().goldGifts).toEqual([valid])
  })

  it("reads no gifts from data saved before gifts existed", () => {
    const gold = [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }]
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ savings: [], cards: [], gold, goldStores: [], silver: [], silverStores: [], invests: [] })
    )

    const stored = getStoredFinance()
    expect(stored.goldGifts).toEqual([])
    expect(stored.silverGifts).toEqual([])
    expect(stored.gold).toEqual(gold)
  })
})

describe("getStoredFinance — lần bán vàng/bạc", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  const SALE: Required<MetalSale> = {
    id: 1,
    purchaseId: 3,
    date: "15/09/2026",
    qty: 2,
    store: "SJC",
    buy: 900_000,
    received: 1_900_000,
    fundId: "legacy:Quỹ A",
    fundName: "Quỹ A",
    note: "bán bớt",
  }

  it("keeps every field of a gold and a silver sale through a stored round trip", () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldSales: [SALE], silverSales: [{ ...SALE, store: "Phú Quý" }] })

    expect(getStoredFinance().goldSales).toEqual([SALE])
    expect(getStoredFinance().silverSales).toEqual([{ ...SALE, store: "Phú Quý" }])
  })

  it("drops only the malformed sale, keeping its valid siblings", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_FINANCE_STATE, goldSales: [{ ...SALE, id: 2, received: null }, SALE] })
    )

    expect(getStoredFinance().goldSales).toEqual([SALE])
  })

  it("reads no sales from data saved before sales existed", () => {
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ savings: [], gold: [], goldGifts: [] }))

    expect(getStoredFinance().goldSales).toEqual([])
    expect(getStoredFinance().silverSales).toEqual([])
  })

  it("points a sale saved before funds had ids at the fund carrying its name in the same data", () => {
    // Lần bán lưu trước khi quỹ có id: chỉ có tên quỹ (và cờ fundRemoved nếu quỹ đó đã bị xoá).
    const savedBeforeIds = (overrides: Record<string, unknown>) => ({
      id: 1,
      purchaseId: 3,
      date: "15/09/2026",
      qty: 2,
      store: "SJC",
      buy: 900_000,
      received: 1_900_000,
      fundName: "Quỹ A",
      ...overrides,
    })
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        savings: [
          { id: "f9", name: "Quỹ A", amount: 0, target: 0 },
          { name: "Quỹ B", amount: 0, target: 0 },
        ],
        goldSales: [
          savedBeforeIds({ id: 1 }),
          savedBeforeIds({ id: 2, fundName: "Quỹ B" }),
          savedBeforeIds({ id: 3, fundName: "Quỹ X" }),
          savedBeforeIds({ id: 4, fundRemoved: true }),
        ],
        silverSales: [savedBeforeIds({ fundName: "Quỹ B", fundId: 42 })],
      })
    )

    const { goldSales, silverSales } = getStoredFinance()
    expect(goldSales.map((sale) => [sale.id, sale.fundId])).toEqual([
      [1, "f9"],
      [2, "legacy:Quỹ B"],
      [3, null],
      [4, null],
    ])
    expect(goldSales[3]).not.toHaveProperty("fundRemoved")
    expect(silverSales.map((sale) => sale.fundId)).toEqual(["legacy:Quỹ B"])
  })

  it("keeps a stored fund id, even null, whatever the funds are named", () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "f1", name: "Quỹ A", amount: 0, target: 0 }],
      goldSales: [SALE, { ...SALE, id: 2, fundId: null }],
    })

    expect(getStoredFinance().goldSales.map((sale) => sale.fundId)).toEqual(["legacy:Quỹ A", null])
  })

  it("never drops a recorded sale because of a large amount received", () => {
    const big = { ...SALE, received: 1_500_000_000_000 }
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldSales: [big] })

    expect(getStoredFinance().goldSales).toEqual([big])
  })
})

describe("getStoredFinance — id của thẻ tín dụng", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("gives a card saved before ids existed the id derived from its name, and keeps a stored id as it is", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        cards: [
          { name: "Visa", balance: 1, min: 1, limit: 10, due: "5" },
          { id: "c-7a1", name: "Master", balance: 2, min: 2, limit: 20, due: "6", color: "#ff0000" },
        ],
      })
    )

    expect(getStoredFinance().cards).toEqual([
      { id: "legacy:Visa", name: "Visa", balance: 1, min: 1, limit: 10, due: "5" },
      { id: "c-7a1", name: "Master", balance: 2, min: 2, limit: 20, due: "6", color: "#ff0000" },
    ])
  })

  it("keeps a card whose stored id is malformed, giving it the id derived from its name", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        cards: [{ id: null, name: "Visa", balance: 1, min: 1, limit: 10, due: "5" }],
      })
    )

    expect(getStoredFinance().cards).toEqual([
      { id: "legacy:Visa", name: "Visa", balance: 1, min: 1, limit: 10, due: "5" },
    ])
  })
})

describe("getStoredFinance — id của cửa hàng vàng/bạc", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("gives a store saved before ids existed the id derived from its name, and keeps a stored id as it is", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        goldStores: [
          { name: "SJC", price: "935.000" },
          { id: "s-7a1", name: "PNJ", price: "" },
        ],
        silverStores: [
          { name: "Phú Quý", price: "2.000.000" },
          { id: 5, name: "Ancarat", price: "2.050.000" },
        ],
      })
    )

    const state = getStoredFinance()

    expect(state.goldStores).toEqual([
      { id: "legacy:SJC", name: "SJC", price: "935.000" },
      { id: "s-7a1", name: "PNJ", price: "" },
    ])
    // id hỏng: giữ cửa hàng, dựng id từ tên như cửa hàng chưa có id.
    expect(state.silverStores).toEqual([
      { id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" },
      { id: "legacy:Ancarat", name: "Ancarat", price: "2.050.000" },
    ])
  })

  it("renames a later store sharing a name within the same metal, leaving its purchases on the first one", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        gold: [{ id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" }],
        goldStores: [
          { name: "SJC", price: "935.000" },
          { name: "SJC", price: "940.000" },
        ],
        silverStores: [{ name: "SJC", price: "2.000.000" }],
      })
    )

    const state = getStoredFinance()

    // Lần mua vẫn trỏ cửa hàng theo tên — thuộc cửa hàng đầu, đúng cửa hàng mà find() vốn chọn.
    expect(state.goldStores).toEqual([
      { id: "legacy:SJC", name: "SJC", price: "935.000" },
      { id: "legacy:SJC (2)", name: "SJC (2)", price: "940.000" },
    ])
    expect(state.gold.map((p) => p.store)).toEqual(["SJC"])
    // Vàng và bạc là 2 danh sách riêng: cửa hàng bạc trùng tên cửa hàng vàng không bị đổi tên.
    expect(state.silverStores).toEqual([{ id: "legacy:SJC", name: "SJC", price: "2.000.000" }])
  })
})

describe("getStoredFinance — giá theo ngày của cửa hàng vàng/bạc", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  function storeWithHistory(history: unknown) {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_FINANCE_STATE, goldStores: [{ id: "s1", name: "SJC", price: "950.000", history }] })
    )
    return getStoredFinance().goldStores
  }

  it("reads a store saved before price history existed as it was, with no history", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        goldStores: [{ id: "s1", name: "SJC", price: "950.000" }],
        silverStores: [{ name: "Phú Quý", price: "2.000.000" }],
      })
    )

    const state = getStoredFinance()

    expect(state.goldStores).toStrictEqual([{ id: "s1", name: "SJC", price: "950.000" }])
    expect(state.silverStores).toStrictEqual([{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }])
  })

  it("keeps a gold and a silver store's price history, in day order", () => {
    const silverHistory = [{ day: "2026-09-20", price: 2_000_000 }]
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        goldStores: [
          {
            id: "s1",
            name: "SJC",
            price: "950.000",
            history: [
              { day: "2026-09-21", price: 950_000 },
              { day: "2026-09-02", price: 930_000 },
            ],
          },
        ],
        silverStores: [{ id: "b1", name: "Phú Quý", price: "2.000.000", history: silverHistory }],
      })
    )

    const state = getStoredFinance()

    expect(state.goldStores[0].history).toEqual([
      { day: "2026-09-02", price: 930_000 },
      { day: "2026-09-21", price: 950_000 },
    ])
    expect(state.silverStores[0].history).toEqual(silverHistory)
  })

  it("drops only a broken price point, keeping the store and its other points", () => {
    const stores = storeWithHistory([
      { day: "2026-09-01", price: 930_000 },
      { day: "2026-13-01", price: 930_000 },
      { day: "2026-02-30", price: 930_000 },
      { day: "1/9/2026", price: 930_000 },
      { day: "2026-09-03", price: "940000" },
      { day: "2026-09-04", price: 0 },
      { day: "2026-09-05", price: -1 },
      { day: "2026-09-06" },
      { price: 940_000 },
      null,
      "2026-09-07",
      { day: "2026-09-08", price: 945_500 },
    ])

    expect(stores).toEqual([
      {
        id: "s1",
        name: "SJC",
        price: "950.000",
        history: [
          { day: "2026-09-01", price: 930_000 },
          { day: "2026-09-08", price: 945_500 },
        ],
      },
    ])
  })

  it("keeps the store but no history when its history is not a list, or has no valid point", () => {
    expect(storeWithHistory("2026-09-01:930000")).toStrictEqual([{ id: "s1", name: "SJC", price: "950.000" }])
    expect(storeWithHistory(null)).toStrictEqual([{ id: "s1", name: "SJC", price: "950.000" }])
    expect(storeWithHistory([])).toStrictEqual([{ id: "s1", name: "SJC", price: "950.000" }])
    expect(storeWithHistory([{ day: "2026-09-01", price: "930000" }])).toStrictEqual([
      { id: "s1", name: "SJC", price: "950.000" },
    ])
  })

  it("keeps one point per day — the later one — when a hand-edited file repeats a day", () => {
    const stores = storeWithHistory([
      { day: "2026-09-01", price: 930_000 },
      { day: "2026-09-02", price: 940_000 },
      { day: "2026-09-01", price: 935_000 },
    ])

    expect(stores[0].history).toEqual([
      { day: "2026-09-01", price: 935_000 },
      { day: "2026-09-02", price: 940_000 },
    ])
  })
})

describe("getStoredFinance — id của quỹ tiết kiệm", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("gives a fund saved before ids existed the id derived from its name, and keeps a stored id as it is", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        savings: [
          { name: "Quỹ A", amount: 100, target: 1_000 },
          { id: "8f0c2a", name: "Quỹ B", amount: 200, target: 2_000 },
        ],
      })
    )

    expect(getStoredFinance().savings).toEqual([
      { id: "legacy:Quỹ A", name: "Quỹ A", amount: 100, target: 1_000 },
      { id: "8f0c2a", name: "Quỹ B", amount: 200, target: 2_000 },
    ])
  })

  it("reads the same id on every read until the fund is saved, so other keys can point at it meanwhile", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_FINANCE_STATE, savings: [{ name: "Quỹ A", amount: 100, target: 1_000 }] })
    )

    expect(getStoredFinance().savings[0].id).toBe(getStoredFinance().savings[0].id)
  })

  it("keeps a fund whose stored id is malformed, giving it the id derived from its name", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_FINANCE_STATE, savings: [{ id: 42, name: "Quỹ A", amount: 100, target: 1_000 }] })
    )

    expect(getStoredFinance().savings).toEqual([{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 100, target: 1_000 }])
  })
})

describe("getStoredFinance — lịch sử quỹ và hạn mục tiêu", () => {
  const MOVE: Required<FundMove> = {
    id: "m1",
    fundId: "f1",
    at: "2026-12-31T03:00:00.000Z",
    kind: "deposit",
    amount: 50_000,
    note: "Thưởng Tết",
  }

  beforeEach(() => {
    window.localStorage.clear()
  })

  it("keeps every field of a fund move through a stored round trip", () => {
    const edit: FundMove = { id: "m2", fundId: "f1", at: "2027-01-01T00:00:00.000Z", kind: "edit", amount: -20_000 }
    const state = { ...DEFAULT_FINANCE_STATE, fundMoves: [MOVE, edit] }

    setStoredFinance(state)

    expect(getStoredFinance()).toEqual(state)
  })

  it("reads no moves and no deadline from data saved before fund history existed", () => {
    const fund = { name: "Quỹ A", amount: 100, target: 1_000 }
    const before: Record<string, unknown> = { ...DEFAULT_FINANCE_STATE, savings: [fund] }
    delete before.fundMoves
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify(before))

    const state = getStoredFinance()

    expect(state.fundMoves).toEqual([])
    expect(state.savings).toEqual([{ ...fund, id: "legacy:Quỹ A" }])
  })

  it("drops only the malformed move, keeping its valid siblings", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        fundMoves: [
          { ...MOVE, id: "hỏng-1", kind: "gift" },
          { ...MOVE, id: "hỏng-2", amount: "50000" },
          { ...MOVE, id: "hỏng-3", at: "hôm qua" },
          { ...MOVE, id: "hỏng-4", fundId: null },
          null,
          MOVE,
        ],
      })
    )

    expect(getStoredFinance().fundMoves).toEqual([MOVE])
  })

  it("keeps a move whose note is broken, dropping only the note", () => {
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_FINANCE_STATE, fundMoves: [{ ...MOVE, note: 42 }] })
    )

    const withoutNote: FundMove = { ...MOVE }
    delete withoutNote.note
    expect(getStoredFinance().fundMoves).toEqual([withoutNote])
  })

  it("keeps a fund whose deadline is malformed, dropping only the deadline", () => {
    const fund = { id: "f1", name: "Quỹ A", amount: 100, target: 1_000 }
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_FINANCE_STATE,
        savings: [
          { ...fund, deadline: "2027-13" },
          { ...fund, id: "f2", name: "Quỹ B", deadline: "6/2027" },
          { ...fund, id: "f3", name: "Quỹ C", deadline: 202706 },
        ],
      })
    )

    expect(getStoredFinance().savings).toEqual([
      fund,
      { ...fund, id: "f2", name: "Quỹ B" },
      { ...fund, id: "f3", name: "Quỹ C" },
    ])
  })
})
