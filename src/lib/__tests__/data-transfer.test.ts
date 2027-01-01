import { describe, it, expect } from "vitest"

import { DEFAULT_FINANCE_STATE } from "@/lib/finance/finance-storage"
import { DEFAULT_JOURNAL_STATE } from "@/lib/journal/journal-storage"
import { DEFAULT_STUDY_STATE } from "@/lib/study/study-storage"
import { DEFAULT_BUDGET_STATE } from "@/lib/budget/budget-storage"
import { DEFAULT_NET_WORTH_HISTORY } from "@/lib/net-worth/net-worth-history-storage"
import { CARD_SWIPE_DEFAULT_TAG, DEFAULT_SETTINGS } from "@/lib/settings/settings-storage"
import { DEFAULT_COLUMNS } from "@/lib/work/board"
import { DEFAULT_WORK_STATE } from "@/lib/work/work-storage"
import { DEFAULT_LIFE_PLAN_STATE, type LifePlanState } from "@/lib/life-plan/life-plan-storage"
import type { LifeNote, LifePlan } from "@/lib/life-plan/types"
import type { WordReviewState } from "@/lib/study/types"
import {
  EXPORT_VERSION,
  RESTORE_KEYS,
  buildExportPayload,
  exportFileName,
  isSnapshotEmpty,
  parseImportPayload,
  readLocalSnapshot,
  restoreCounts,
  type ExportSnapshot,
} from "@/lib/data-transfer"
import { setStoredJournal } from "@/lib/journal/journal-storage"
import { setStoredBudget } from "@/lib/budget/budget-storage"
import { setCarGoalFundId } from "@/lib/goals/car-goal-storage"

describe("buildExportPayload", () => {
  it("wraps a snapshot with the version and export timestamp", () => {
    const payload = buildExportPayload(
      {
        journal: DEFAULT_JOURNAL_STATE,
        finance: DEFAULT_FINANCE_STATE,
        study: DEFAULT_STUDY_STATE,
        settings: DEFAULT_SETTINGS,
        budget: DEFAULT_BUDGET_STATE,
        netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
        work: DEFAULT_WORK_STATE,
        lifePlan: DEFAULT_LIFE_PLAN_STATE,
        goals: { carFundId: "Quỹ mua xe" },
      },
      "2026-08-14T09:00:00.000Z"
    )

    expect(payload.version).toBe(EXPORT_VERSION)
    expect(payload.exportedAt).toBe("2026-08-14T09:00:00.000Z")
    expect(payload.journal).toBe(DEFAULT_JOURNAL_STATE)
  })
})

describe("exportFileName", () => {
  it("names the file after the local day of the export", () => {
    const exportedAt = new Date(2026, 7, 14, 16, 0).toISOString()

    expect(exportFileName(exportedAt)).toBe("orange-banana-2026-08-14.json")
  })

  it("uses the local day even before 07:00 in Vietnam, when the UTC date is still yesterday", () => {
    // 06:30 sáng 28/09 theo giờ máy = 23:30 ngày 27/09 UTC khi máy đặt giờ Việt Nam (UTC+7).
    const exportedAt = new Date(2026, 8, 28, 6, 30).toISOString()

    expect(exportFileName(exportedAt)).toBe("orange-banana-2026-09-28.json")
  })
})

describe("parseImportPayload", () => {
  it("rejects a file that isn't valid JSON", () => {
    const result = parseImportPayload("not json")
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe("File không phải JSON hợp lệ.")
  })

  it("rejects a JSON file with no version or the wrong version", () => {
    expect(parseImportPayload(JSON.stringify({ foo: "bar" })).ok).toBe(false)
    expect(parseImportPayload(JSON.stringify({ version: 2 })).ok).toBe(false)
  })

  it("fills in defaults for any section missing from the file", () => {
    const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION }))

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.journal).toEqual(DEFAULT_JOURNAL_STATE)
      expect(result.data.finance).toEqual(DEFAULT_FINANCE_STATE)
      expect(result.data.study).toEqual(DEFAULT_STUDY_STATE)
      expect(result.data.settings).toEqual(DEFAULT_SETTINGS)
      expect(result.data.budget).toEqual(DEFAULT_BUDGET_STATE)
      expect(result.data.netWorthHistory).toEqual(DEFAULT_NET_WORTH_HISTORY)
      expect(result.data.work).toEqual(DEFAULT_WORK_STATE)
      expect(result.data.lifePlan).toEqual(DEFAULT_LIFE_PLAN_STATE)
      expect(result.data.goals).toBeUndefined()
    }
  })

  it("restores the car-goal fund link from the goals section", () => {
    const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION, goals: { carFundId: "Quỹ mua xe" } }))

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.goals).toEqual({ carFundId: "Quỹ mua xe" })
  })

  it("reads the car-goal link of a backup made before funds had ids (saved by fund name)", () => {
    const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION, goals: { carFundName: "Quỹ mua xe" } }))

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.goals).toEqual({ carFundId: "Quỹ mua xe" })
  })

  it("keeps an explicit null link (no fund chosen) distinct from a missing goals section", () => {
    const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION, goals: { carFundId: null } }))

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.goals).toEqual({ carFundId: null })
  })

  it("treats a wrong-typed goals section as missing rather than guessing a link", () => {
    for (const goals of ["x", { carFundId: 123 }, { carFundId: ["a"] }, {}]) {
      const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION, goals }))

      expect(result.ok).toBe(true)
      if (result.ok) expect(result.data.goals).toBeUndefined()
    }
  })

  it("restores a valid net-worth-history section from the file (v1 backups lack this field)", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      netWorthHistory: [
        { date: "2026-09-01", net: 10_000_000, savingsTotal: 5_000_000 },
        { date: "2026-09-02", net: 10_100_000, savingsTotal: 5_100_000 },
      ],
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.netWorthHistory).toHaveLength(2)
      expect(result.data.netWorthHistory[1].savingsTotal).toBe(5_100_000)
    }
  })

  it("drops only the malformed net-worth-history entries, keeping the valid ones", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      netWorthHistory: [
        { date: "2026-09-01", net: 10_000_000, savingsTotal: 5_000_000 },
        { date: "not-a-date", net: 1, savingsTotal: 1 },
      ],
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.netWorthHistory).toHaveLength(1)
      expect(result.data.netWorthHistory[0].date).toBe("2026-09-01")
    }
  })

  it("backfills a neutral score onto moods imported from a backup saved before mood scores existed", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      settings: {
        ...DEFAULT_SETTINGS,
        moods: [{ label: "Vui", emoji: "🙂", desc: "Vui vẻ", tint: "#fff", on: true }],
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.settings.moods).toHaveLength(1)
      expect(result.data.settings.moods[0].score).toBe(3)
    }
  })

  it("restores a valid budget section from the file", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      budget: {
        salaries: [{ month: "2026-09", amount: 20_000_000 }],
        expenses: [{ id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }],
        settlements: [],
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.budget.salaries).toHaveLength(1)
      expect(result.data.budget.expenses).toHaveLength(1)
    }
  })

  it("restores recurring expense templates, and reads a copy made before they existed", () => {
    const rent = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: null, dueDay: 5 }
    const recorded = { id: 1, dayKey: "2026-09-05", amount: 3_000_000, note: "Tiền nhà", tag: null, recurringId: 1 }
    const withRecurring = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        budget: { ...DEFAULT_BUDGET_STATE, recurring: [rent], expenses: [recorded] },
      })
    )
    const older = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        budget: {
          salaries: [],
          expenses: [{ id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }],
          settlements: [],
        },
      })
    )

    expect(withRecurring.ok && withRecurring.data.budget.recurring).toEqual([rent])
    expect(withRecurring.ok && withRecurring.data.budget.expenses).toEqual([recorded])
    expect(older.ok && older.data.budget.recurring).toEqual([])
    expect(older.ok && older.data.budget.expenses).toEqual([{ id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }])
  })

  it("keeps each expense's card link when restoring a budget section, even one saved by card name before cards had ids", () => {
    const swipeTag = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }
    const payTag = { label: "Trả nợ thẻ", emoji: "🏦", tint: "#FFE0C7" }
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      budget: {
        salaries: [],
        expenses: [
          { id: 1, dayKey: "2026-10-01", amount: 500_000, tag: swipeTag, card: { kind: "swipe", cardName: "Visa" } },
          { id: 2, dayKey: "2026-10-02", amount: 200_000, tag: payTag, card: { kind: "payment", cardName: null } },
          { id: 3, dayKey: "2026-10-03", amount: 5_317_725, tag: payTag },
          { id: 4, dayKey: "2026-10-04", amount: 100_000, tag: swipeTag, card: { kind: "swipe", cardId: "c-master" } },
        ],
        settlements: [],
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.budget.expenses.map((e) => e.card)).toEqual([
        { kind: "swipe", cardId: "legacy:Visa" },
        { kind: "payment", cardId: null },
        undefined,
        { kind: "swipe", cardId: "c-master" },
      ])
    }
  })

  it("drops only a malformed card link from an imported expense, keeping the expense itself", () => {
    const swipeTag = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      budget: {
        salaries: [],
        expenses: [
          {
            id: 1,
            dayKey: "2026-10-01",
            amount: 500_000,
            tag: swipeTag,
            card: { kind: "refund", cardId: "legacy:Visa" },
          },
          { id: 2, dayKey: "2026-10-02", amount: 300_000, tag: swipeTag, card: "Visa" },
          {
            id: 3,
            dayKey: "2026-10-03",
            amount: 100_000,
            tag: swipeTag,
            card: { kind: "swipe", cardId: "legacy:Visa" },
          },
        ],
        settlements: [],
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      const expenses = result.data.budget.expenses
      expect(expenses).toEqual([
        { id: 1, dayKey: "2026-10-01", amount: 500_000, tag: swipeTag },
        { id: 2, dayKey: "2026-10-02", amount: 300_000, tag: swipeTag },
        { id: 3, dayKey: "2026-10-03", amount: 100_000, tag: swipeTag, card: { kind: "swipe", cardId: "legacy:Visa" } },
      ])
      expect(expenses[0].card).toBeUndefined()
      expect(expenses[1].card).toBeUndefined()
    }
  })

  it("falls back to defaults instead of crashing when the budget section is wrong-typed", () => {
    const raw = JSON.stringify({ version: EXPORT_VERSION, budget: { expenses: "not-an-array" } })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.budget.expenses).toEqual([])
    }
  })

  it("reads a backup made before other income existed as having none, and restores incomes from a newer one", () => {
    const income = { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus", note: "Thưởng quý" }
    const older = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        budget: { salaries: [{ month: "2026-09", amount: 20_000_000 }], expenses: [], settlements: [] },
      })
    )
    const newer = parseImportPayload(
      JSON.stringify({ version: EXPORT_VERSION, budget: { ...DEFAULT_BUDGET_STATE, incomes: [income] } })
    )

    expect(older.ok).toBe(true)
    if (older.ok) expect(older.data.budget.incomes).toEqual([])
    expect(newer.ok).toBe(true)
    if (newer.ok) expect(newer.data.budget.incomes).toEqual([income])
  })

  it("restores real data and merges missing fields within a section from defaults", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      journal: { entries: [{ id: 1, text: "Bài 1", time: "09:00", date: "10/08", words: 2, mood: null }] },
      finance: {
        savings: [{ id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 }],
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.journal.entries).toHaveLength(1)
      expect(result.data.finance.savings).toHaveLength(1)
      expect(result.data.finance.goldStores).toEqual(DEFAULT_FINANCE_STATE.goldStores)
      expect(result.data.study).toEqual(DEFAULT_STUDY_STATE)
      expect(result.summary).toBe(
        "1 bài nhật ký · 0 lần mua vàng · 0 lần mua bạc · 0 từ đã học · đã khôi phục tiết kiệm, nợ thẻ, mục tiêu"
      )
    }
  })

  it("counts the silver purchases right after the gold ones in the summary", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      finance: {
        ...DEFAULT_FINANCE_STATE,
        gold: [{ id: 1, date: "01/09/2026", phan: 10, buy: 9_000_000, store: "PNJ" }],
        silver: [
          { id: 1, date: "02/09/2026", luong: 1, buy: 1_500_000, store: "Phú Quý" },
          { id: 2, date: "03/09/2026", luong: 2, buy: 1_520_000, store: "Phú Quý" },
        ],
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.summary).toBe(
        "0 bài nhật ký · 1 lần mua vàng · 2 lần mua bạc · 0 từ đã học · đã khôi phục tiết kiệm, nợ thẻ, mục tiêu"
      )
    }
  })

  it("counts the learned words from the study section in the summary", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      study: { ...DEFAULT_STUDY_STATE, learned: ["v-1", "v-2", "v-42"] },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.summary).toBe(
        "0 bài nhật ký · 0 lần mua vàng · 0 lần mua bạc · 3 từ đã học · đã khôi phục tiết kiệm, nợ thẻ, mục tiêu"
      )
    }
  })

  it("falls back to the default array instead of crashing when an array field is wrong-typed", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      journal: { entries: null },
      finance: { gold: "not-an-array" },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.journal.entries).toEqual(DEFAULT_JOURNAL_STATE.entries)
      expect(result.data.finance.gold).toEqual(DEFAULT_FINANCE_STATE.gold)
      expect(result.summary).toBe(
        "0 bài nhật ký · 0 lần mua vàng · 0 lần mua bạc · 0 từ đã học · đã khôi phục tiết kiệm, nợ thẻ, mục tiêu"
      )
    }
  })

  it("falls back to the default modules array instead of corrupting it when wrong-typed", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      settings: { modules: "x" },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.settings.modules).toEqual(DEFAULT_SETTINGS.modules)
    }
  })

  it("falls back to the default tags array instead of corrupting it when wrong-typed", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      settings: { tags: "x" },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.settings.tags).toEqual(DEFAULT_SETTINGS.tags)
    }
  })

  it("restores a valid custom tags array from the backup", () => {
    const customTags = [{ label: "Riêng", emoji: "✨", desc: "", tint: "#FFF0B8", on: true }]
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      settings: { tags: customTags },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.settings.tags).toEqual([...customTags, CARD_SWIPE_DEFAULT_TAG])
    }
  })

  it("migrates a legacy backup file's single goldPrice + storeless purchases into one default store", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      finance: {
        gold: [{ id: 1, date: "10/08/2026", phan: 20, buy: 900_000 }],
        goldPrice: "935.000",
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.finance.goldStores).toEqual([
        { id: "legacy:Chưa gắn cửa hàng", name: "Chưa gắn cửa hàng", price: "935.000" },
      ])
      expect(result.data.finance.gold).toEqual([
        { id: 1, date: "10/08/2026", phan: 20, buy: 900_000, store: "Chưa gắn cửa hàng" },
      ])
    }
  })

  it("restores the daily prices of gold and silver stores, dropping only a broken point", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      finance: {
        goldStores: [
          {
            id: "s1",
            name: "SJC",
            price: "950.000",
            history: [
              { day: "2026-09-01", price: 930_000 },
              { day: "2026-09-02", price: "lỗi" },
            ],
          },
        ],
        silverStores: [{ id: "b1", name: "Phú Quý", price: "2.000.000" }],
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.finance.goldStores).toEqual([
        { id: "s1", name: "SJC", price: "950.000", history: [{ day: "2026-09-01", price: 930_000 }] },
      ])
      // Bản sao cũ chưa có giá theo ngày: cửa hàng vẫn đọc được, không có lịch sử.
      expect(result.data.finance.silverStores).toStrictEqual([{ id: "b1", name: "Phú Quý", price: "2.000.000" }])
    }
  })

  it("drops only the finance elements missing required fields, keeping their valid siblings", () => {
    const validCard = {
      id: "legacy:Thẻ tốt",
      name: "Thẻ tốt",
      balance: 1_000_000,
      min: 100_000,
      limit: 10_000_000,
      due: "15",
    }
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      finance: { cards: [{ name: "Thẻ lỗi" }, validCard] },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.finance.cards).toEqual([validCard])
    }
  })

  it("falls back to the default study tasks when its elements are missing required fields", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      study: { tasks: [{ label: "Thiếu done" }] },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.study.tasks).toEqual(DEFAULT_STUDY_STATE.tasks)
    }
  })

  it("drops legacy settings fields no longer part of AppSettings (e.g. old budget) from an imported backup", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      settings: { ...DEFAULT_SETTINGS, budget: { amount: "20.000.000", cycleStart: "1" } },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.settings).not.toHaveProperty("budget")
      expect(result.data.settings).toEqual(DEFAULT_SETTINGS)
    }
  })

  it("renames duplicate fund and card names from a backup so each keeps its own balance", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      finance: {
        savings: [
          { id: "legacy:Quỹ A", name: "Quỹ A", amount: 100, target: 1_000 },
          { id: "legacy:Quỹ A", name: "Quỹ A", amount: 5_000, target: 9_000 },
        ],
        cards: [
          { id: "legacy:Visa", name: "Visa", balance: 1, min: 1, limit: 10, due: "5" },
          { id: "legacy:Visa", name: "Visa", balance: 2, min: 2, limit: 20, due: "6" },
        ],
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.finance.savings.map((f) => [f.name, f.amount])).toEqual([
        ["Quỹ A", 100],
        ["Quỹ A (2)", 5_000],
      ])
      expect(result.data.finance.cards.map((c) => [c.name, c.balance])).toEqual([
        ["Visa", 1],
        ["Visa (2)", 2],
      ])
    }
  })

  it("drops a null journal entry from an imported backup, keeping the valid ones", () => {
    const entry = { id: 1, text: "Bài 1", time: "09:00", date: "10/08", words: 2, mood: null }
    const raw = JSON.stringify({ version: EXPORT_VERSION, journal: { entries: [null, entry] } })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.journal.entries).toEqual([entry])
      expect(result.summary).toBe(
        "1 bài nhật ký · 0 lần mua vàng · 0 lần mua bạc · 0 từ đã học · đã khôi phục tiết kiệm, nợ thẻ, mục tiêu"
      )
    }
  })

  it("drops null moods and tags from an imported backup instead of throwing", () => {
    const vui = DEFAULT_SETTINGS.moods[1]
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      settings: { ...DEFAULT_SETTINGS, moods: [null, vui], tags: [null] },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.settings.moods).toEqual([vui])
      expect(result.data.settings.tags).toEqual([CARD_SWIPE_DEFAULT_TAG])
    }
  })

  it("merges imported modules with the current module list, keeping only each one's on/off", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      settings: {
        modules: [
          { key: "taichinh", label: "Nhãn cũ", hint: "", on: false },
          { key: "chuoingay", label: "Chuỗi ngày", hint: "", on: true },
        ],
      },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.settings.modules).toEqual(
        DEFAULT_SETTINGS.modules.map((m) => (m.key === "taichinh" ? { ...m, on: false } : m))
      )
    }
  })

  it("keeps the valid learned ids from an imported backup and drops only a wrong-typed one", () => {
    const raw = JSON.stringify({
      version: EXPORT_VERSION,
      study: { ...DEFAULT_STUDY_STATE, learned: ["v-0001", null, "v-0002"] },
    })

    const result = parseImportPayload(raw)

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.study.learned).toEqual(["v-0001", "v-0002"])
      expect(result.summary).toBe(
        "0 bài nhật ký · 0 lần mua vàng · 0 lần mua bạc · 2 từ đã học · đã khôi phục tiết kiệm, nợ thẻ, mục tiêu"
      )
    }
  })

  it("returns the file's exportedAt so the confirm dialog can show how old the copy is", () => {
    const result = parseImportPayload(
      JSON.stringify({ version: EXPORT_VERSION, exportedAt: "2026-09-20T02:00:00.000Z" })
    )

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.exportedAt).toBe("2026-09-20T02:00:00.000Z")
  })

  it("returns a null exportedAt when a hand-made file has none or a non-string one", () => {
    for (const exportedAt of [undefined, 123]) {
      const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION, exportedAt }))

      expect(result.ok).toBe(true)
      if (result.ok) expect(result.exportedAt).toBeNull()
    }
  })
})

describe("parseImportPayload — work", () => {
  const TASK = {
    id: 1,
    title: "Gửi báo cáo",
    dueDate: "2026-10-13",
    priority: "high",
    done: false,
    doneAt: null,
    createdAt: "2026-10-12",
  }

  it("restores the board's columns, tasks and standups from the file", () => {
    const columns = [
      { id: 1, title: "Việc mới" },
      { id: 7, title: "Xong" },
    ]
    const done = { ...TASK, id: 2, columnId: 7, done: true, doneAt: "2026-10-13" }
    const standup = { day: "2026-10-13", yesterday: "- A", today: "- B", blockers: "" }
    const work = { columns, tasks: [{ ...TASK, columnId: 1 }, done], standups: [standup] }
    const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION, work }))

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.work).toEqual(work)
  })

  it("puts tasks from a file saved before the board existed onto the default columns", () => {
    const finished = { ...TASK, id: 2, done: true, doneAt: "2026-10-12" }
    const result = parseImportPayload(
      JSON.stringify({ version: EXPORT_VERSION, work: { tasks: [TASK, finished], standups: [] } })
    )

    expect(result.ok).toBe(true)
    if (result.ok)
      expect(result.data.work).toEqual({
        columns: DEFAULT_COLUMNS,
        tasks: [
          { ...TASK, columnId: 1 },
          { ...finished, columnId: 3 },
        ],
        standups: [],
      })
  })

  it("drops only the broken task, keeping the valid ones", () => {
    const result = parseImportPayload(
      JSON.stringify({ version: EXPORT_VERSION, work: { tasks: [TASK, { id: 2, title: "Hỏng" }], standups: "x" } })
    )

    expect(result.ok).toBe(true)
    if (result.ok)
      expect(result.data.work).toEqual({ columns: DEFAULT_COLUMNS, tasks: [{ ...TASK, columnId: 1 }], standups: [] })
  })
})

describe("parseImportPayload — Plan", () => {
  // Required<...>: mọi field tuỳ chọn đều có mặt — field nào rơi mất khi xuất rồi nhập lại thì test đỏ.
  const PLAN: Required<LifePlan> = {
    id: 3,
    title: "Mua nhà",
    targetYear: 2030,
    targetMonth: 6,
    status: "done",
    doneDay: "2026-05-01",
    note: "Căn 2 phòng ngủ",
  }
  const NOTE: Required<LifeNote> = {
    id: 1,
    day: "2026-10-29",
    title: "Đi xem nhà",
    content: "Xem 2 căn ở Cầu Giấy.\nCăn thứ hai sáng hơn.",
    images: [
      { id: "life-plan/production/a1b2c3d4e5f6g7h8i9j0", bytes: 245_000, width: 1600, height: 1200 },
      { id: "life-plan/production/k1l2m3n4o5p6q7r8s9t0", bytes: 180_500, width: 1200, height: 1600 },
    ],
    planId: 3,
  }
  const UNLINKED: LifeNote = { id: 2, day: "2031-01-01", title: "Đi Nhật", content: "", images: [] }
  const LIFE_PLAN: LifePlanState = { notes: [NOTE, UNLINKED], plans: [PLAN] }

  function exportedWith(lifePlan: LifePlanState): Record<string, unknown> {
    const snapshot: ExportSnapshot = {
      journal: DEFAULT_JOURNAL_STATE,
      finance: DEFAULT_FINANCE_STATE,
      study: DEFAULT_STUDY_STATE,
      settings: DEFAULT_SETTINGS,
      budget: DEFAULT_BUDGET_STATE,
      netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
      work: DEFAULT_WORK_STATE,
      lifePlan,
      goals: { carFundId: null },
    }
    return { ...buildExportPayload(snapshot, "2026-10-30T02:00:00.000Z") }
  }

  it("keeps every note, photo and plan through an export and a re-import", () => {
    const result = parseImportPayload(JSON.stringify(exportedWith(LIFE_PLAN)))

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.lifePlan).toEqual(LIFE_PLAN)
  })

  it("reads an empty Plan from a backup made before the page existed", () => {
    const older = exportedWith(LIFE_PLAN)
    delete older.lifePlan

    const result = parseImportPayload(JSON.stringify(older))

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.lifePlan).toEqual(DEFAULT_LIFE_PLAN_STATE)
      expect(restoreCounts(result.data)).toContain("0 ghi chép Plan")
    }
  })

  it("drops only the broken note or photo from a backup, keeping the rest", () => {
    const noBytes = { id: NOTE.images[0].id, width: 1600, height: 1200 }
    const untitled = { id: 4, day: "2026-10-28", content: "Quên đặt tiêu đề", images: [] }
    const lifePlan = { notes: [{ ...NOTE, images: [noBytes, NOTE.images[1]] }, untitled, UNLINKED], plans: [PLAN] }

    const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION, lifePlan }))

    expect(result.ok).toBe(true)
    if (result.ok)
      expect(result.data.lifePlan).toEqual({ notes: [{ ...NOTE, images: [NOTE.images[1]] }, UNLINKED], plans: [PLAN] })
  })

  it("shows a note whose plan is missing from the backup as not linked", () => {
    const { id, day, title, content, images } = NOTE

    const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION, lifePlan: { notes: [NOTE] } }))

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.lifePlan).toEqual({ notes: [{ id, day, title, content, images }], plans: [] })
  })

  it("falls back to an empty Plan when the section is wrong-typed", () => {
    for (const lifePlan of ["x", null, 42, { notes: "x", plans: {} }]) {
      const result = parseImportPayload(JSON.stringify({ version: EXPORT_VERSION, lifePlan }))

      expect(result.ok).toBe(true)
      if (result.ok) expect(result.data.lifePlan).toEqual(DEFAULT_LIFE_PLAN_STATE)
    }
  })
})

describe("restoreCounts", () => {
  it("lists journal entries, expenses, savings funds, gold and silver purchases, learned words, work tasks and Plan notes", () => {
    const result = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        journal: { entries: [{ id: 1, text: "Bài 1", time: "09:00", date: "10/08", words: 2, mood: null }] },
        budget: {
          expenses: [
            { id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null },
            { id: 2, dayKey: "2026-09-02", amount: 10_000, tag: null },
          ],
        },
        finance: { savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 1, target: 2 }] },
        study: { ...DEFAULT_STUDY_STATE, learned: ["v-1", "v-2", "v-3"] },
      })
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(restoreCounts(result.data)).toBe(
        "1 bài nhật ký · 2 khoản chi · 1 quỹ tiết kiệm · 0 lần mua vàng · 0 lần mua bạc · 3 từ đã học · 0 việc · 0 ghi chép Plan · 0 kế hoạch"
      )
    }
  })

  it("counts the Plan notes right after the work tasks", () => {
    const note = { day: "2026-10-29", title: "Ghi chép", content: "", images: [] }
    const task = {
      id: 1,
      title: "Gửi báo cáo",
      dueDate: null,
      priority: "normal",
      done: false,
      doneAt: null,
      createdAt: "2026-10-12",
    }
    const result = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        work: { tasks: [task], standups: [] },
        lifePlan: {
          notes: [
            { ...note, id: 1 },
            { ...note, id: 2 },
          ],
          plans: [{ id: 1, title: "Mua nhà", targetYear: 2030, status: "planned" }],
        },
      })
    )

    expect(result.ok).toBe(true)
    if (result.ok) expect(restoreCounts(result.data)).toMatch(/ · 1 việc · 2 ghi chép Plan · 1 kế hoạch$/)
  })

  it("counts life plan plans too, so restoring a copy without them warns before the plans on this device go", () => {
    const result = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        lifePlan: {
          notes: [],
          plans: [
            { id: 1, title: "Mua nhà", targetYear: 2030, status: "planned" },
            { id: 2, title: "Đi Nhật", targetYear: 2027, targetMonth: 4, status: "doing" },
          ],
        },
      })
    )

    expect(result.ok).toBe(true)
    if (result.ok) expect(restoreCounts(result.data)).toMatch(/ · 0 ghi chép Plan · 2 kế hoạch$/)
  })
})

describe("parseImportPayload — tích lũy bạc", () => {
  const silver = [{ id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "Phú Quý" }]
  const silverStores = [{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }]

  it("brings silver purchases and stores back from a backup and counts them before restoring", () => {
    const result = parseImportPayload(
      JSON.stringify({ version: EXPORT_VERSION, finance: { ...DEFAULT_FINANCE_STATE, silver, silverStores } })
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.finance.silver).toEqual(silver)
      expect(result.data.finance.silverStores).toEqual(silverStores)
      expect(restoreCounts(result.data)).toContain("1 lần mua bạc")
    }
  })

  it("reads no silver from a backup made before silver existed", () => {
    const result = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        finance: { savings: [], cards: [], gold: [], goldStores: [], invests: [] },
      })
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.finance.silver).toEqual([])
      expect(result.data.finance.silverStores).toEqual([])
      expect(restoreCounts(result.data)).toContain("0 lần mua bạc")
    }
  })
})

describe("parseImportPayload — lịch sử quỹ và hạn mục tiêu", () => {
  const savings = [{ id: "f1", name: "Quỹ A", amount: 150_000, target: 1_000_000, deadline: "2027-06" }]
  const move = { id: "m1", fundId: "f1", at: "2026-12-31T03:00:00.000Z", kind: "deposit", amount: 50_000 }

  it("brings fund moves and a fund's deadline back from a backup", () => {
    const result = parseImportPayload(
      JSON.stringify({ version: EXPORT_VERSION, finance: { ...DEFAULT_FINANCE_STATE, savings, fundMoves: [move] } })
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.finance.savings).toEqual(savings)
      expect(result.data.finance.fundMoves).toEqual([move])
    }
  })

  it("reads a backup made before fund history existed: funds as they were, no moves", () => {
    const result = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        finance: { savings: [{ name: "Quỹ A", amount: 150_000, target: 1_000_000 }], cards: [], gold: [] },
      })
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.finance.savings).toEqual([
        { id: "legacy:Quỹ A", name: "Quỹ A", amount: 150_000, target: 1_000_000 },
      ])
      expect(result.data.finance.fundMoves).toEqual([])
    }
  })

  it("drops only a malformed move from a backup", () => {
    const result = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        finance: { ...DEFAULT_FINANCE_STATE, savings, fundMoves: [{ ...move, amount: null }, move] },
      })
    )

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.finance.fundMoves).toEqual([move])
  })
})

describe("readLocalSnapshot", () => {
  it("reads every section this device holds, including the car-goal link", () => {
    window.localStorage.clear()
    setStoredJournal({ entries: [{ id: 1, text: "Bài", time: "09:00", date: "07/11", words: 1, mood: null }] })
    setCarGoalFundId("Quỹ mua xe")

    const snapshot = readLocalSnapshot()

    expect(snapshot.journal.entries).toHaveLength(1)
    expect(snapshot.goals).toEqual({ carFundId: "Quỹ mua xe" })
    expect(snapshot.lifePlan).toEqual(DEFAULT_LIFE_PLAN_STATE)
    window.localStorage.clear()
  })

  it("covers every key a restore writes", () => {
    expect(RESTORE_KEYS).toEqual(
      expect.arrayContaining(["journal-entries", "finance-data", "life-plan-data", "car-goal-fund-name"])
    )
  })
})

describe("isSnapshotEmpty", () => {
  const EMPTY: ExportSnapshot = {
    journal: DEFAULT_JOURNAL_STATE,
    finance: DEFAULT_FINANCE_STATE,
    study: DEFAULT_STUDY_STATE,
    settings: DEFAULT_SETTINGS,
    budget: DEFAULT_BUDGET_STATE,
    netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
    work: DEFAULT_WORK_STATE,
    lifePlan: DEFAULT_LIFE_PLAN_STATE,
    goals: { carFundId: null },
  }

  it("is empty with only defaults, settings or recorded net-worth history", () => {
    expect(isSnapshotEmpty(EMPTY)).toBe(true)
    expect(
      isSnapshotEmpty({
        ...EMPTY,
        settings: { ...DEFAULT_SETTINGS, profile: { ...DEFAULT_SETTINGS.profile, displayName: "Tùng" } },
        netWorthHistory: [{ date: "2026-11-07", net: 0, savingsTotal: 0 }],
      })
    ).toBe(true)
  })

  it("is not empty once anything the user enters is there", () => {
    expect(
      isSnapshotEmpty({
        ...EMPTY,
        journal: { entries: [{ id: 1, text: "a", time: "", date: "", words: 1, mood: null }] },
      })
    ).toBe(false)
    expect(
      isSnapshotEmpty({ ...EMPTY, budget: { ...DEFAULT_BUDGET_STATE, salaries: [{ month: "2026-11", amount: 1 }] } })
    ).toBe(false)
    expect(
      isSnapshotEmpty({ ...EMPTY, budget: { ...DEFAULT_BUDGET_STATE, salaries: [{ month: "2026-11", amount: 0 }] } })
    ).toBe(true)
    expect(
      isSnapshotEmpty({
        ...EMPTY,
        lifePlan: { notes: [], plans: [{ id: 1, title: "p", targetYear: 2030, status: "planned" }] },
      })
    ).toBe(false)
  })

  it("counts gold/silver gifts and sales, settlements and standups as data too", () => {
    const one = [{}] as never[]
    for (const finance of [{ goldGifts: one }, { goldSales: one }, { silverGifts: one }, { silverSales: one }]) {
      expect(isSnapshotEmpty({ ...EMPTY, finance: { ...DEFAULT_FINANCE_STATE, ...finance } })).toBe(false)
    }
    expect(isSnapshotEmpty({ ...EMPTY, budget: { ...DEFAULT_BUDGET_STATE, settlements: one } })).toBe(false)
    expect(isSnapshotEmpty({ ...EMPTY, work: { ...DEFAULT_WORK_STATE, standups: one } })).toBe(false)
  })

  it("does not count a fund move on its own: moves only show inside their fund, and deleting the fund drops them", () => {
    const move = { id: "m1", fundId: "f1", at: "2026-12-31T03:00:00.000Z", kind: "deposit" as const, amount: 1 }

    expect(isSnapshotEmpty({ ...EMPTY, finance: { ...DEFAULT_FINANCE_STATE, fundMoves: [move] } })).toBe(true)
  })

  it("counts an income outside the salary as data", () => {
    const income = { id: 1, dayKey: "2026-11-05", amount: 2_000_000, source: "bonus" as const }

    expect(isSnapshotEmpty({ ...EMPTY, budget: { ...DEFAULT_BUDGET_STATE, incomes: [income] } })).toBe(false)
  })

  it("counts recurring expense templates as data", () => {
    const rent = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: null, dueDay: 5 }

    expect(isSnapshotEmpty({ ...EMPTY, budget: { ...DEFAULT_BUDGET_STATE, recurring: [rent] } })).toBe(false)
  })

  it("reads a fresh device as empty", () => {
    window.localStorage.clear()
    setStoredBudget(DEFAULT_BUDGET_STATE)

    expect(isSnapshotEmpty(readLocalSnapshot())).toBe(true)
  })

  it("counts study progress as data: a word actually reviewed, a game high score or a game streak", () => {
    // Chỉ bấm "Quên" — không vào "đã học", nhưng là 1 lượt ôn thật.
    const reviewed: WordReviewState = {
      wordId: "w1",
      easeFactor: 2.3,
      intervalDays: 1,
      repetitions: 0,
      dueAt: "2026-12-27",
      lastReviewedAt: "2026-12-26T08:00:00.000Z",
    }
    expect(isSnapshotEmpty({ ...EMPTY, study: { ...DEFAULT_STUDY_STATE, wordReviews: { w1: reviewed } } })).toBe(false)
    expect(
      isSnapshotEmpty({
        ...EMPTY,
        study: { ...DEFAULT_STUDY_STATE, gameHighScores: { quiz: 0, match: 3, spelling: 0 } },
      })
    ).toBe(false)
    expect(
      isSnapshotEmpty({
        ...EMPTY,
        study: { ...DEFAULT_STUDY_STATE, gameStreak: { count: 1, lastPlayedDayKey: "2026-12-26" } },
      })
    ).toBe(false)
  })

  it("still reads the review schedule the study page seeds on its own, and ticks on the daily tasks, as empty", () => {
    const seeded: WordReviewState = {
      wordId: "w1",
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      dueAt: "2026-12-26",
      lastReviewedAt: null,
    }
    const ticked = DEFAULT_STUDY_STATE.tasks.map((task) => ({ ...task, done: true }))
    expect(isSnapshotEmpty({ ...EMPTY, study: { ...DEFAULT_STUDY_STATE, wordReviews: { w1: seeded } } })).toBe(true)
    expect(
      isSnapshotEmpty({ ...EMPTY, study: { ...DEFAULT_STUDY_STATE, tasks: ticked, tasksDay: "2026-12-26" } })
    ).toBe(true)
  })
})
