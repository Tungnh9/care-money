import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook } from "@testing-library/react"

import { DEFAULT_FINANCE_STATE, FINANCE_STORAGE_KEY, setStoredFinance } from "@/lib/finance/finance-storage"
import {
  DEFAULT_JOURNAL_STATE,
  JOURNAL_STORAGE_KEY,
  getStoredJournal,
  setStoredJournal,
} from "@/lib/journal/journal-storage"
import { DEFAULT_STUDY_STATE, STUDY_STORAGE_KEY } from "@/lib/study/study-storage"
import { BUDGET_STORAGE_KEY, DEFAULT_BUDGET_STATE } from "@/lib/budget/budget-storage"
import { DEFAULT_NET_WORTH_HISTORY, NET_WORTH_HISTORY_KEY } from "@/lib/net-worth/net-worth-history-storage"
import { DEFAULT_WORK_STATE, WORK_STORAGE_KEY } from "@/lib/work/work-storage"
import type { WorkState } from "@/lib/work/types"
import {
  DEFAULT_LIFE_PLAN_STATE,
  LIFE_PLAN_STORAGE_KEY,
  getStoredLifePlan,
  setStoredLifePlan,
  type LifePlanState,
} from "@/lib/life-plan/life-plan-storage"
import { notifyDataChanged, onDataChanged } from "@/lib/data-change-bus"
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from "@/lib/settings/settings-storage"
import { setSyncSecret } from "@/lib/sync-secret-storage"
import { CAR_GOAL_FUND_KEY, getCarGoalFundId, setCarGoalFundId } from "@/lib/goals/car-goal-storage"
import { EXPORT_VERSION } from "@/lib/data-transfer"
import {
  BACKUP_STATUS_KEY,
  dataFingerprint,
  getBackupStatus,
  setBackupStatus,
} from "@/lib/backup/backup-status-storage"
import { useDataManagement } from "../../hooks/use-data-management"

vi.mock("../../api", () => ({
  listCloudVersions: vi.fn(),
  pushSnapshot: vi.fn(),
  pullSnapshot: vi.fn(),
}))

vi.mock("@/lib/life-plan/image-cache", () => ({
  clearImageCache: vi.fn(() => Promise.resolve()),
  deleteCachedImage: vi.fn(),
  getCachedImage: vi.fn(),
  putCachedImage: vi.fn(),
}))

// Bọc hàm thật: các test đọc file xuất qua URL.createObjectURL (giả ở beforeEach) vẫn chạy như cũ.
vi.mock("@/lib/download-file", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/download-file")>()
  return { downloadBlob: vi.fn(actual.downloadBlob) }
})

import { listCloudVersions, pushSnapshot, pullSnapshot } from "../../api"
import { clearImageCache } from "@/lib/life-plan/image-cache"
import { downloadBlob } from "@/lib/download-file"

const WRITE_FAILED =
  "Không ghi được dữ liệu vào máy (bộ nhớ trình duyệt có thể đã đầy). Dữ liệu trên máy vẫn giữ nguyên như trước."

// Bản sao chỉ mang mã ảnh (ảnh nằm trên Cloudinary) — khôi phục ở máy khác vẫn xem được ảnh.
const RESTORED_LIFE_PLAN: LifePlanState = {
  notes: [
    {
      id: 1,
      day: "2026-10-29",
      title: "Đi xem nhà",
      content: "Xem 2 căn ở Cầu Giấy.",
      images: [{ id: "life-plan/production/a1b2c3d4e5f6g7h8i9j0", bytes: 245_000, width: 1600, height: 1200 }],
      planId: 3,
    },
    { id: 2, day: "2026-10-30", title: "Ký hợp đồng", content: "", images: [] },
  ],
  plans: [{ id: 3, title: "Mua nhà", targetYear: 2030, status: "doing" }],
}

const LOCAL_LIFE_PLAN: LifePlanState = {
  notes: [{ id: 7, day: "2026-10-01", title: "Ghi chép trên máy", content: "", images: [] }],
  plans: [],
}

const RESTORED_WORK: WorkState = {
  columns: [
    { id: 1, title: "Việc mới" },
    { id: 2, title: "Xong" },
  ],
  tasks: [
    {
      id: 1,
      title: "Gửi báo cáo",
      dueDate: "2026-10-13",
      priority: "high",
      columnId: 1,
      done: false,
      doneAt: null,
      createdAt: "2026-10-12",
    },
  ],
  standups: [],
}

const LOCAL_JOURNAL = {
  entries: [{ id: 9, text: "Bài trên máy", time: "08:00", date: "01/08", words: 3, mood: null }],
}

function renderDataManagement() {
  const onReplaceJournal = vi.fn()
  const onReplaceFinance = vi.fn()
  const onReplaceStudy = vi.fn()
  const onReplaceSettings = vi.fn()
  const onReplaceBudget = vi.fn()
  const onReplaceNetWorthHistory = vi.fn()
  const onReplaceWork = vi.fn()
  const onReplaceLifePlan = vi.fn()
  const { result, unmount } = renderHook(() =>
    useDataManagement({
      onReplaceJournal,
      onReplaceFinance,
      onReplaceStudy,
      onReplaceSettings,
      onReplaceBudget,
      onReplaceNetWorthHistory,
      onReplaceWork,
      onReplaceLifePlan,
    })
  )
  return {
    result,
    unmount,
    onReplaceJournal,
    onReplaceFinance,
    onReplaceStudy,
    onReplaceSettings,
    onReplaceBudget,
    onReplaceNetWorthHistory,
    onReplaceWork,
    onReplaceLifePlan,
  }
}

type DataManagementResult = ReturnType<typeof renderDataManagement>["result"]

function backupFile(extra: Record<string, unknown>) {
  return new File([JSON.stringify({ version: EXPORT_VERSION, ...extra })], "backup.json", {
    type: "application/json",
  })
}

// Nạp bản sao giờ gồm 2 bước: đọc + parse (xếp vào pendingRestore), rồi người dùng xác nhận.
async function importAndConfirm(result: DataManagementResult, file: File) {
  await act(async () => {
    await result.current.importData(file)
  })
  act(() => {
    result.current.confirmRestore()
  })
}

async function pullAndConfirm(result: DataManagementResult, secret: string) {
  await act(async () => {
    await result.current.pullFromCloud(secret)
  })
  act(() => {
    result.current.confirmRestore()
  })
}

describe("useDataManagement", () => {
  beforeEach(() => {
    window.localStorage.clear()
    URL.createObjectURL = vi.fn(() => "blob:mock")
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
  })

  it("exportData builds a snapshot of every feature's storage and reports the file info", () => {
    setStoredJournal({
      entries: [{ id: 1, text: "Bài 1", time: "09:00", date: "10/08", words: 2, mood: null }],
    })
    const { result } = renderDataManagement()

    act(() => {
      result.current.exportData()
    })

    expect(result.current.exported?.file).toMatch(/^orange-banana-\d{4}-\d{2}-\d{2}\.json$/)
    expect(result.current.exported?.size).toMatch(/KB$/)
    expect(result.current.imported).toBeNull()
  })

  it("exportData downloads the JSON file through the shared downloadBlob helper", () => {
    vi.mocked(downloadBlob).mockClear()
    const { result } = renderDataManagement()

    act(() => {
      result.current.exportData()
    })

    expect(downloadBlob).toHaveBeenCalledTimes(1)
    const [name, blob] = vi.mocked(downloadBlob).mock.calls[0]
    expect(name).toBe(result.current.exported?.file)
    expect(blob.type).toBe("application/json")
  })

  it("importData stages a valid backup and replaces nothing until confirmRestore", async () => {
    setStoredJournal(LOCAL_JOURNAL)
    setStoredLifePlan(LOCAL_LIFE_PLAN)
    const {
      result,
      onReplaceJournal,
      onReplaceFinance,
      onReplaceStudy,
      onReplaceSettings,
      onReplaceBudget,
      onReplaceNetWorthHistory,
      onReplaceWork,
      onReplaceLifePlan,
    } = renderDataManagement()

    const journal = {
      entries: [{ id: 1, text: "Bài 1", time: "09:00", date: "10/08", words: 2, mood: null }],
    }
    const finance = { ...DEFAULT_FINANCE_STATE, savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 1, target: 2 }] }
    const settings = { ...DEFAULT_SETTINGS, profile: { ...DEFAULT_SETTINGS.profile, displayName: "Khôi phục" } }
    const budget = { ...DEFAULT_BUDGET_STATE, salaries: [{ month: "2026-09", amount: 20_000_000 }] }
    const netWorthHistory = [{ date: "2026-09-01", net: 1_000_000, savingsTotal: 500_000 }]
    const payload = {
      version: EXPORT_VERSION,
      exportedAt: "2026-09-20T02:00:00.000Z",
      journal,
      finance,
      study: DEFAULT_STUDY_STATE,
      settings,
      budget,
      netWorthHistory,
      work: RESTORED_WORK,
      lifePlan: RESTORED_LIFE_PLAN,
    }
    const file = new File([JSON.stringify(payload)], "backup.json", { type: "application/json" })

    await act(async () => {
      await result.current.importData(file)
    })

    expect(onReplaceJournal).not.toHaveBeenCalled()
    expect(onReplaceLifePlan).not.toHaveBeenCalled()
    expect(result.current.imported).toBeNull()
    expect(result.current.pendingRestore).toMatchObject({
      source: "file",
      fileName: "backup.json",
      exportedAt: "2026-09-20T02:00:00.000Z",
      incomingCounts:
        "1 bài nhật ký · 0 khoản chi · 1 quỹ tiết kiệm · 0 lần mua vàng · 0 lần mua bạc · 0 từ đã học · 1 việc · 2 ghi chép Plan · 1 kế hoạch",
      localCounts:
        "1 bài nhật ký · 0 khoản chi · 0 quỹ tiết kiệm · 0 lần mua vàng · 0 lần mua bạc · 0 từ đã học · 0 việc · 1 ghi chép Plan · 0 kế hoạch",
    })

    act(() => {
      result.current.confirmRestore()
    })

    expect(onReplaceJournal).toHaveBeenCalledWith(journal)
    expect(onReplaceFinance).toHaveBeenCalledWith(finance)
    expect(onReplaceStudy).toHaveBeenCalledWith(DEFAULT_STUDY_STATE)
    expect(onReplaceSettings).toHaveBeenCalledWith(settings)
    expect(onReplaceBudget).toHaveBeenCalledWith(budget)
    expect(onReplaceNetWorthHistory).toHaveBeenCalledWith(netWorthHistory)
    expect(onReplaceWork).toHaveBeenCalledWith(RESTORED_WORK)
    expect(onReplaceLifePlan).toHaveBeenCalledWith(RESTORED_LIFE_PLAN)
    expect(result.current.pendingRestore).toBeNull()
    expect(result.current.imported).toEqual({
      ok: true,
      file: "backup.json",
      summary: expect.stringContaining("bài nhật ký"),
    })
  })

  it("cancelRestore drops the staged backup without writing anything", async () => {
    const { result, onReplaceJournal } = renderDataManagement()
    const file = new File([JSON.stringify({ version: EXPORT_VERSION })], "backup.json", { type: "application/json" })

    await act(async () => {
      await result.current.importData(file)
    })
    act(() => {
      result.current.cancelRestore()
    })

    expect(result.current.pendingRestore).toBeNull()
    expect(onReplaceJournal).not.toHaveBeenCalled()
    expect(result.current.imported).toBeNull()
  })

  it("importData reports an error and calls no replace callback when the file is invalid", async () => {
    const {
      result,
      onReplaceJournal,
      onReplaceFinance,
      onReplaceStudy,
      onReplaceSettings,
      onReplaceBudget,
      onReplaceNetWorthHistory,
      onReplaceWork,
      onReplaceLifePlan,
    } = renderDataManagement()

    const file = new File(["not json"], "bad.json", { type: "application/json" })
    await act(async () => {
      await result.current.importData(file)
    })

    expect(result.current.imported).toEqual({ ok: false, error: "File không phải JSON hợp lệ." })
    expect(onReplaceJournal).not.toHaveBeenCalled()
    expect(onReplaceFinance).not.toHaveBeenCalled()
    expect(onReplaceStudy).not.toHaveBeenCalled()
    expect(onReplaceSettings).not.toHaveBeenCalled()
    expect(onReplaceBudget).not.toHaveBeenCalled()
    expect(onReplaceNetWorthHistory).not.toHaveBeenCalled()
    expect(onReplaceWork).not.toHaveBeenCalled()
    expect(onReplaceLifePlan).not.toHaveBeenCalled()
  })

  it("importData clears an old result banner as soon as a new file is staged", async () => {
    const { result } = renderDataManagement()

    await act(async () => {
      await result.current.importData(new File(["not json"], "bad.json", { type: "application/json" }))
    })
    expect(result.current.imported).toEqual({ ok: false, error: "File không phải JSON hợp lệ." })

    await act(async () => {
      await result.current.importData(
        new File([JSON.stringify({ version: EXPORT_VERSION })], "backup.json", { type: "application/json" })
      )
    })

    // Hộp thoại xác nhận đang mở cho file mới — không được còn banner lỗi của file trước dưới nó, và
    // cũng không còn sau khi bấm "Huỷ" (người dùng chưa nạp gì cả).
    expect(result.current.pendingRestore).not.toBeNull()
    expect(result.current.imported).toBeNull()

    act(() => {
      result.current.cancelRestore()
    })

    expect(result.current.imported).toBeNull()
  })

  it("wipeData replaces journal/finance/study/budget/net-worth-history with empty defaults but keeps the gold and silver stores", () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "f1", name: "Quỹ A", amount: 50_000, target: 100_000 }],
      fundMoves: [{ id: "m1", fundId: "f1", at: "2026-12-31T03:00:00.000Z", kind: "open", amount: 50_000 }],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "935.000" }],
      silver: [{ id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "Phú Quý" }],
      silverStores: [{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }],
    })
    const {
      result,
      onReplaceJournal,
      onReplaceFinance,
      onReplaceStudy,
      onReplaceBudget,
      onReplaceNetWorthHistory,
      onReplaceWork,
    } = renderDataManagement()

    act(() => {
      result.current.wipeData()
    })

    expect(onReplaceJournal).toHaveBeenCalledWith(DEFAULT_JOURNAL_STATE)
    expect(onReplaceFinance).toHaveBeenCalledWith({
      savings: [],
      fundMoves: [],
      cards: [],
      gold: [],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "935.000" }],
      goldGifts: [],
      goldSales: [],
      silver: [],
      silverStores: [{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }],
      silverGifts: [],
      silverSales: [],
      invests: [],
    })
    expect(onReplaceStudy).toHaveBeenCalledWith(DEFAULT_STUDY_STATE)
    expect(onReplaceBudget).toHaveBeenCalledWith(DEFAULT_BUDGET_STATE)
    expect(onReplaceNetWorthHistory).toHaveBeenCalledWith(DEFAULT_NET_WORTH_HISTORY)
    expect(onReplaceWork).toHaveBeenCalledWith(DEFAULT_WORK_STATE)
  })

  it("wipeData also forgets the sync secret saved on this device", () => {
    setSyncSecret("real-secret")
    const { result } = renderDataManagement()

    act(() => {
      result.current.wipeData()
    })

    expect(window.localStorage.getItem("sync-secret")).toBeNull()
  })

  it("wipeData also clears the leftover status of the removed auto-backup feature", () => {
    window.localStorage.setItem(
      "auto-backup-status",
      JSON.stringify({ lastSyncedAt: null, lastError: "Sai secret đồng bộ." })
    )
    const { result } = renderDataManagement()

    act(() => {
      result.current.wipeData()
    })

    expect(window.localStorage.getItem("auto-backup-status")).toBeNull()
  })

  it("pushToCloud sends a snapshot of every feature's storage and reports the result", async () => {
    setStoredJournal({
      entries: [{ id: 1, text: "Bài 1", time: "09:00", date: "10/08", words: 2, mood: null }],
    })
    vi.mocked(pushSnapshot).mockResolvedValue({ ok: true, summary: "Đã tải lên", etag: "etag-new" })
    const { result } = renderDataManagement()

    await act(async () => {
      await result.current.pushToCloud("my-secret")
    })

    expect(pushSnapshot).toHaveBeenCalledWith(
      "my-secret",
      expect.objectContaining({
        version: EXPORT_VERSION,
        journal: expect.objectContaining({
          entries: expect.arrayContaining([expect.objectContaining({ text: "Bài 1" })]),
        }),
        finance: DEFAULT_FINANCE_STATE,
        study: DEFAULT_STUDY_STATE,
        settings: DEFAULT_SETTINGS,
        budget: DEFAULT_BUDGET_STATE,
        netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
        work: DEFAULT_WORK_STATE,
        lifePlan: DEFAULT_LIFE_PLAN_STATE,
        goals: { carFundId: null },
      }),
      { baseEtag: null, force: false }
    )
    expect(result.current.syncResult).toEqual({ ok: true, summary: "Đã tải lên" })
    expect(result.current.syncing).toBe(false)
  })

  it("pushToCloud clears an old sync result as soon as a new upload starts", async () => {
    const { result } = renderDataManagement()
    vi.mocked(pushSnapshot).mockResolvedValueOnce({ ok: false, error: "Sai secret đồng bộ." })
    let resolvePush!: (value: { ok: true; summary: string; etag: string | null }) => void
    vi.mocked(pushSnapshot).mockReturnValueOnce(new Promise((resolve) => (resolvePush = resolve)))

    await act(async () => {
      await result.current.pushToCloud("wrong-secret")
    })
    expect(result.current.syncResult).toEqual({ ok: false, error: "Sai secret đồng bộ." })

    let pending!: Promise<void>
    act(() => {
      pending = result.current.pushToCloud("my-secret")
    })

    expect(result.current.syncing).toBe(true)
    expect(result.current.syncResult).toBeNull()

    await act(async () => {
      resolvePush({ ok: true, summary: "Đã tải lên", etag: null })
      await pending
    })
    expect(result.current.syncResult).toEqual({ ok: true, summary: "Đã tải lên" })
  })

  it("wipeData clears the sync banner left by an earlier upload", async () => {
    vi.mocked(pushSnapshot).mockResolvedValue({ ok: false, error: "Sai secret đồng bộ." })
    const { result } = renderDataManagement()

    await act(async () => {
      await result.current.pushToCloud("wrong-secret")
    })
    expect(result.current.syncResult).not.toBeNull()

    act(() => {
      result.current.wipeData()
    })

    expect(result.current.syncResult).toBeNull()
  })

  it("pullFromCloud stages the cloud snapshot; confirmRestore applies it and reports the summary", async () => {
    const {
      result,
      onReplaceJournal,
      onReplaceFinance,
      onReplaceStudy,
      onReplaceSettings,
      onReplaceBudget,
      onReplaceNetWorthHistory,
      onReplaceWork,
      onReplaceLifePlan,
    } = renderDataManagement()

    const journal = {
      entries: [{ id: 1, text: "Bài 1", time: "09:00", date: "10/08", words: 2, mood: null }],
    }
    const budget = { ...DEFAULT_BUDGET_STATE, salaries: [{ month: "2026-09", amount: 20_000_000 }] }
    const netWorthHistory = [{ date: "2026-09-01", net: 1_000_000, savingsTotal: 500_000 }]
    vi.mocked(pullSnapshot).mockResolvedValue({
      ok: true,
      data: {
        journal,
        finance: DEFAULT_FINANCE_STATE,
        study: DEFAULT_STUDY_STATE,
        settings: DEFAULT_SETTINGS,
        budget,
        netWorthHistory,
        work: RESTORED_WORK,
        lifePlan: RESTORED_LIFE_PLAN,
      },
      summary: "5 bài nhật ký",
      exportedAt: "2026-09-20T02:00:00.000Z",
      etag: null,
    })

    await act(async () => {
      await result.current.pullFromCloud("my-secret")
    })

    expect(pullSnapshot).toHaveBeenCalledWith("my-secret", undefined)
    expect(onReplaceJournal).not.toHaveBeenCalled()
    expect(result.current.syncing).toBe(false)
    expect(result.current.pendingRestore).toMatchObject({ source: "cloud", exportedAt: "2026-09-20T02:00:00.000Z" })

    act(() => {
      result.current.confirmRestore()
    })

    expect(onReplaceJournal).toHaveBeenCalledWith(journal)
    expect(onReplaceFinance).toHaveBeenCalledWith(DEFAULT_FINANCE_STATE)
    expect(onReplaceStudy).toHaveBeenCalledWith(DEFAULT_STUDY_STATE)
    expect(onReplaceSettings).toHaveBeenCalledWith(DEFAULT_SETTINGS)
    expect(onReplaceBudget).toHaveBeenCalledWith(budget)
    expect(onReplaceNetWorthHistory).toHaveBeenCalledWith(netWorthHistory)
    expect(onReplaceWork).toHaveBeenCalledWith(RESTORED_WORK)
    expect(onReplaceLifePlan).toHaveBeenCalledWith(RESTORED_LIFE_PLAN)
    expect(result.current.syncResult).toEqual({ ok: true, summary: "5 bài nhật ký" })
  })

  it("writes nothing when the settings page is left before the cloud answers", async () => {
    let resolvePull!: (value: Awaited<ReturnType<typeof pullSnapshot>>) => void
    vi.mocked(pullSnapshot).mockReturnValue(new Promise((resolve) => (resolvePull = resolve)))
    const onReplaceJournal = vi.fn()
    const { result, unmount } = renderHook(() =>
      useDataManagement({
        onReplaceJournal,
        onReplaceFinance: vi.fn(),
        onReplaceStudy: vi.fn(),
        onReplaceSettings: vi.fn(),
        onReplaceBudget: vi.fn(),
        onReplaceNetWorthHistory: vi.fn(),
        onReplaceWork: vi.fn(),
        onReplaceLifePlan: vi.fn(),
      })
    )

    let pending!: Promise<void>
    act(() => {
      pending = result.current.pullFromCloud("my-secret")
    })
    unmount()
    await act(async () => {
      resolvePull({
        ok: true,
        data: {
          journal: DEFAULT_JOURNAL_STATE,
          finance: DEFAULT_FINANCE_STATE,
          study: DEFAULT_STUDY_STATE,
          settings: DEFAULT_SETTINGS,
          budget: DEFAULT_BUDGET_STATE,
          netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
          work: DEFAULT_WORK_STATE,
          lifePlan: DEFAULT_LIFE_PLAN_STATE,
        },
        summary: "ok",
        exportedAt: null,
        etag: null,
      })
      await pending
    })

    expect(onReplaceJournal).not.toHaveBeenCalled()
  })

  it("pullFromCloud reports an error and calls no replace callback when it fails", async () => {
    const {
      result,
      onReplaceJournal,
      onReplaceFinance,
      onReplaceStudy,
      onReplaceSettings,
      onReplaceBudget,
      onReplaceNetWorthHistory,
      onReplaceWork,
      onReplaceLifePlan,
    } = renderDataManagement()
    vi.mocked(pullSnapshot).mockResolvedValue({ ok: false, error: "Sai secret đồng bộ." })

    await act(async () => {
      await result.current.pullFromCloud("wrong-secret")
    })

    expect(result.current.syncResult).toEqual({ ok: false, error: "Sai secret đồng bộ." })
    expect(onReplaceJournal).not.toHaveBeenCalled()
    expect(onReplaceFinance).not.toHaveBeenCalled()
    expect(onReplaceStudy).not.toHaveBeenCalled()
    expect(onReplaceSettings).not.toHaveBeenCalled()
    expect(onReplaceBudget).not.toHaveBeenCalled()
    expect(onReplaceNetWorthHistory).not.toHaveBeenCalled()
    expect(onReplaceWork).not.toHaveBeenCalled()
    expect(onReplaceLifePlan).not.toHaveBeenCalled()
  })

  it("pullFromCloud clears an old sync result as soon as a new pull starts", async () => {
    const { result } = renderDataManagement()
    vi.mocked(pullSnapshot).mockResolvedValueOnce({ ok: false, error: "Sai secret đồng bộ." })
    vi.mocked(pullSnapshot).mockResolvedValueOnce({
      ok: true,
      data: {
        journal: DEFAULT_JOURNAL_STATE,
        finance: DEFAULT_FINANCE_STATE,
        study: DEFAULT_STUDY_STATE,
        settings: DEFAULT_SETTINGS,
        budget: DEFAULT_BUDGET_STATE,
        netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
        work: DEFAULT_WORK_STATE,
        lifePlan: DEFAULT_LIFE_PLAN_STATE,
      },
      summary: "ok",
      exportedAt: null,
      etag: null,
    })

    await act(async () => {
      await result.current.pullFromCloud("wrong-secret")
    })
    expect(result.current.syncResult).toEqual({ ok: false, error: "Sai secret đồng bộ." })

    await act(async () => {
      await result.current.pullFromCloud("my-secret")
    })

    // Hộp thoại xác nhận đang mở cho bản mới — không được còn banner lỗi của lần kéo trước dưới nó, và
    // cũng không còn sau khi bấm "Huỷ" (người dùng chưa nạp gì cả).
    expect(result.current.pendingRestore).not.toBeNull()
    expect(result.current.syncResult).toBeNull()

    act(() => {
      result.current.cancelRestore()
    })

    expect(result.current.syncResult).toBeNull()
  })

  it("importData reports an error instead of rejecting when the file cannot be read", async () => {
    const { result, onReplaceJournal } = renderDataManagement()
    const file = new File(["{}"], "backup.json", { type: "application/json" })
    Object.defineProperty(file, "text", { value: () => Promise.reject(new Error("NotReadableError")) })

    await act(async () => {
      await result.current.importData(file)
    })

    expect(result.current.imported).toEqual({ ok: false, error: "Không đọc được nội dung file." })
    expect(onReplaceJournal).not.toHaveBeenCalled()
  })

  it("importData puts every section back and reports an error when a write fails half-way through", async () => {
    setStoredJournal(LOCAL_JOURNAL)
    const { result, onReplaceJournal, onReplaceFinance, onReplaceStudy } = renderDataManagement()
    // Journal rồi finance ghi thật xuống storage, sau đó finance ném lỗi như khi localStorage hết dung
    // lượng giữa chừng. finance-data trước đó chưa có nên phải bị gỡ lại, không để lại bản dở dang.
    onReplaceJournal.mockImplementation((journal) => setStoredJournal(journal))
    onReplaceFinance.mockImplementation((finance) => {
      setStoredFinance(finance)
      throw new Error("QuotaExceededError")
    })
    const payload = {
      version: EXPORT_VERSION,
      journal: { entries: [{ id: 1, text: "Bài từ file", time: "09:00", date: "10/08", words: 3, mood: null }] },
    }
    const file = new File([JSON.stringify(payload)], "backup.json", { type: "application/json" })

    await importAndConfirm(result, file)

    expect(getStoredJournal()).toEqual(LOCAL_JOURNAL)
    expect(window.localStorage.getItem(FINANCE_STORAGE_KEY)).toBeNull()
    expect(onReplaceStudy).not.toHaveBeenCalled()
    expect(result.current.imported).toEqual({ ok: false, error: WRITE_FAILED })
  })

  it("pullFromCloud clears 'syncing' and reports an error even when the request itself throws", async () => {
    const { result } = renderDataManagement()
    vi.mocked(pullSnapshot).mockRejectedValue(new Error("boom"))

    await act(async () => {
      await result.current.pullFromCloud("my-secret")
    })

    expect(result.current.syncing).toBe(false)
    expect(result.current.syncResult).toEqual({ ok: false, error: "Không kết nối được máy chủ đồng bộ." })
  })

  it("pullFromCloud puts every section back, reports an error and stops syncing when a write fails half-way through", async () => {
    setStoredJournal(LOCAL_JOURNAL)
    const { result, onReplaceJournal, onReplaceFinance } = renderDataManagement()
    onReplaceJournal.mockImplementation((journal) => setStoredJournal(journal))
    onReplaceFinance.mockImplementation(() => {
      throw new Error("QuotaExceededError")
    })
    vi.mocked(pullSnapshot).mockResolvedValue({
      ok: true,
      data: {
        journal: { entries: [{ id: 1, text: "Bài từ cloud", time: "09:00", date: "10/08", words: 3, mood: null }] },
        finance: DEFAULT_FINANCE_STATE,
        study: DEFAULT_STUDY_STATE,
        settings: DEFAULT_SETTINGS,
        budget: DEFAULT_BUDGET_STATE,
        netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
        work: DEFAULT_WORK_STATE,
        lifePlan: DEFAULT_LIFE_PLAN_STATE,
      },
      summary: "1 bài nhật ký",
      exportedAt: null,
      etag: null,
    })

    await pullAndConfirm(result, "my-secret")

    expect(getStoredJournal()).toEqual(LOCAL_JOURNAL)
    expect(result.current.syncResult).toEqual({ ok: false, error: WRITE_FAILED })
    expect(result.current.syncing).toBe(false)
  })

  it("confirmRestore puts every written key back byte-for-byte and notifies once when a write fails half-way through", async () => {
    // Chuỗi thô cố ý lệch khỏi JSON.stringify(JSON.parse(raw)): khôi phục bằng cách serialize lại thay
    // vì trả đúng chuỗi cũ sẽ không còn khớp. Budget cố ý để trống — sau khi khôi phục nó phải bị gỡ.
    const seeds: Record<string, string> = {
      [JOURNAL_STORAGE_KEY]: '{ "seed" :  "journal" }',
      [FINANCE_STORAGE_KEY]: '{ "seed" :  "finance" }',
      [STUDY_STORAGE_KEY]: '{ "seed" :  "study" }',
      [SETTINGS_STORAGE_KEY]: '{ "seed" :  "settings" }',
      [NET_WORTH_HISTORY_KEY]: '{ "seed" :  "net-worth" }',
      [WORK_STORAGE_KEY]: '{ "seed" :  "work" }',
      [LIFE_PLAN_STORAGE_KEY]: '{ "seed" :  "life-plan" }',
      [CAR_GOAL_FUND_KEY]: "Quỹ mua xe",
    }
    for (const [key, raw] of Object.entries(seeds)) window.localStorage.setItem(key, raw)
    const watchedKeys = [...Object.keys(seeds), BUDGET_STORAGE_KEY]

    const {
      result,
      onReplaceJournal,
      onReplaceFinance,
      onReplaceStudy,
      onReplaceSettings,
      onReplaceBudget,
      onReplaceNetWorthHistory,
      onReplaceWork,
      onReplaceLifePlan,
    } = renderDataManagement()
    // Mỗi onReplace* ghi thẳng 1 chuỗi khác vào key của nó (không qua setStored* nên không notify);
    // net-worth ghi xong mới lỗi, như localStorage hết dung lượng ở lần ghi cuối. Liên kết quỹ mua xe
    // (key riêng, chuỗi thô không phải JSON) cũng đã bị ghi đè trước lúc lỗi — phải về lại như cũ.
    const writeOther = (key: string) => () => window.localStorage.setItem(key, `{"written":"${key}"}`)
    onReplaceJournal.mockImplementation(writeOther(JOURNAL_STORAGE_KEY))
    onReplaceFinance.mockImplementation(writeOther(FINANCE_STORAGE_KEY))
    onReplaceStudy.mockImplementation(writeOther(STUDY_STORAGE_KEY))
    onReplaceSettings.mockImplementation(writeOther(SETTINGS_STORAGE_KEY))
    onReplaceBudget.mockImplementation(writeOther(BUDGET_STORAGE_KEY))
    onReplaceWork.mockImplementation(writeOther(WORK_STORAGE_KEY))
    onReplaceLifePlan.mockImplementation(writeOther(LIFE_PLAN_STORAGE_KEY))
    onReplaceNetWorthHistory.mockImplementation(() => {
      writeOther(NET_WORTH_HISTORY_KEY)()
      window.localStorage.setItem(CAR_GOAL_FUND_KEY, "Quỹ đã ghi")
      throw new Error("QuotaExceededError")
    })
    const file = new File([JSON.stringify({ version: EXPORT_VERSION })], "backup.json", { type: "application/json" })

    // Nghe từ trước bước xếp hàng: nếu chỉ chọn file (chưa xác nhận) mà đã notify thì listener bị gọi 2 lần.
    const seenByListener: Array<Record<string, string | null>> = []
    const listener = vi.fn(() => {
      seenByListener.push(Object.fromEntries(watchedKeys.map((key) => [key, window.localStorage.getItem(key)])))
    })
    const unsubscribe = onDataChanged(listener)
    try {
      await importAndConfirm(result, file)
    } finally {
      unsubscribe()
    }

    for (const [key, raw] of Object.entries(seeds)) {
      expect(window.localStorage.getItem(key), key).toBe(raw)
    }
    expect(window.localStorage.getItem(BUDGET_STORAGE_KEY)).toBeNull()
    expect(listener).toHaveBeenCalledTimes(1)
    // Listener chạy khi storage đã trả về hết, không phải lúc còn dở dang.
    expect(seenByListener[0]).toEqual({ ...seeds, [BUDGET_STORAGE_KEY]: null })
    expect(result.current.imported).toEqual({ ok: false, error: WRITE_FAILED })
  })

  describe("car-goal fund link", () => {
    it("exportData writes the current car-goal link into the exported file", async () => {
      setCarGoalFundId("Quỹ mua xe")
      const { result } = renderDataManagement()

      act(() => {
        result.current.exportData()
      })

      const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob
      const text = await new Promise<string>((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.readAsText(blob)
      })
      const exported = JSON.parse(text)
      expect(exported.goals).toEqual({ carFundId: "Quỹ mua xe" })
    })

    it("pushToCloud sends the current car-goal link", async () => {
      setCarGoalFundId("Quỹ mua xe")
      vi.mocked(pushSnapshot).mockResolvedValue({ ok: true, summary: "ok", etag: null })
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.pushToCloud("my-secret")
      })

      expect(pushSnapshot).toHaveBeenCalledWith(
        "my-secret",
        expect.objectContaining({ goals: { carFundId: "Quỹ mua xe" } }),
        expect.anything()
      )
    })

    it("importData restores the link from a backup that has a goals section", async () => {
      setCarGoalFundId("Quỹ cũ")
      const { result } = renderDataManagement()

      await importAndConfirm(result, backupFile({ goals: { carFundId: "Quỹ mua xe" } }))

      expect(getCarGoalFundId()).toBe("Quỹ mua xe")
    })

    it("importData clears the link when the backup explicitly has no fund chosen", async () => {
      setCarGoalFundId("Quỹ cũ")
      const { result } = renderDataManagement()

      await importAndConfirm(result, backupFile({ goals: { carFundId: null } }))

      expect(getCarGoalFundId()).toBeNull()
    })

    it("importData keeps this device's link when the backup predates the goals section", async () => {
      setCarGoalFundId("Quỹ mua xe")
      const { result } = renderDataManagement()

      await importAndConfirm(result, backupFile({}))

      expect(getCarGoalFundId()).toBe("Quỹ mua xe")
    })

    it("pullFromCloud restores the link from the cloud snapshot", async () => {
      setCarGoalFundId("Quỹ cũ")
      vi.mocked(pullSnapshot).mockResolvedValue({
        ok: true,
        data: {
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
        summary: "ok",
        exportedAt: null,
        etag: null,
      })
      const { result } = renderDataManagement()

      await pullAndConfirm(result, "my-secret")

      expect(getCarGoalFundId()).toBe("Quỹ mua xe")
    })

    it("pullFromCloud clears the link when the cloud snapshot explicitly has no fund chosen", async () => {
      setCarGoalFundId("Quỹ cũ")
      vi.mocked(pullSnapshot).mockResolvedValue({
        ok: true,
        data: {
          journal: DEFAULT_JOURNAL_STATE,
          finance: DEFAULT_FINANCE_STATE,
          study: DEFAULT_STUDY_STATE,
          settings: DEFAULT_SETTINGS,
          budget: DEFAULT_BUDGET_STATE,
          netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
          work: DEFAULT_WORK_STATE,
          lifePlan: DEFAULT_LIFE_PLAN_STATE,
          goals: { carFundId: null },
        },
        summary: "ok",
        exportedAt: null,
        etag: null,
      })
      const { result } = renderDataManagement()

      await pullAndConfirm(result, "my-secret")

      expect(getCarGoalFundId()).toBeNull()
    })

    it("pullFromCloud keeps this device's link when the cloud snapshot predates the goals section", async () => {
      setCarGoalFundId("Quỹ mua xe")
      vi.mocked(pullSnapshot).mockResolvedValue({
        ok: true,
        data: {
          journal: DEFAULT_JOURNAL_STATE,
          finance: DEFAULT_FINANCE_STATE,
          study: DEFAULT_STUDY_STATE,
          settings: DEFAULT_SETTINGS,
          budget: DEFAULT_BUDGET_STATE,
          netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
          work: DEFAULT_WORK_STATE,
          lifePlan: DEFAULT_LIFE_PLAN_STATE,
        },
        summary: "ok",
        exportedAt: null,
        etag: null,
      })
      const { result } = renderDataManagement()

      await pullAndConfirm(result, "my-secret")

      expect(getCarGoalFundId()).toBe("Quỹ mua xe")
    })

    it("pullFromCloud leaves the link untouched when the pull fails", async () => {
      setCarGoalFundId("Quỹ mua xe")
      vi.mocked(pullSnapshot).mockResolvedValue({ ok: false, error: "Sai secret đồng bộ." })
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.pullFromCloud("wrong-secret")
      })

      expect(getCarGoalFundId()).toBe("Quỹ mua xe")
    })

    it("wipeData removes the link along with the savings funds it pointed to", () => {
      setCarGoalFundId("Quỹ mua xe")
      const { result } = renderDataManagement()

      act(() => {
        result.current.wipeData()
      })

      expect(getCarGoalFundId()).toBeNull()
    })
  })

  describe("Plan", () => {
    it("exportData writes this device's notes and plans into the exported file", async () => {
      setStoredLifePlan(RESTORED_LIFE_PLAN)
      const { result } = renderDataManagement()

      act(() => {
        result.current.exportData()
      })

      const blob = vi.mocked(URL.createObjectURL).mock.calls[0][0] as Blob
      expect(JSON.parse(await blob.text()).lifePlan).toEqual(RESTORED_LIFE_PLAN)
    })

    it("pushToCloud sends this device's notes and plans", async () => {
      setStoredLifePlan(RESTORED_LIFE_PLAN)
      vi.mocked(pushSnapshot).mockResolvedValue({ ok: true, summary: "ok", etag: null })
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.pushToCloud("my-secret")
      })

      expect(pushSnapshot).toHaveBeenLastCalledWith(
        "my-secret",
        expect.objectContaining({ lifePlan: RESTORED_LIFE_PLAN }),
        expect.anything()
      )
    })

    it("importData shows that a backup made before Plan has no notes, and empties it only on confirm", async () => {
      setStoredLifePlan(LOCAL_LIFE_PLAN)
      const { result, onReplaceLifePlan } = renderDataManagement()

      await act(async () => {
        await result.current.importData(backupFile({}))
      })

      expect(result.current.pendingRestore?.incomingCounts).toContain("0 ghi chép Plan")
      expect(result.current.pendingRestore?.localCounts).toContain("1 ghi chép Plan")
      expect(onReplaceLifePlan).not.toHaveBeenCalled()

      act(() => {
        result.current.confirmRestore()
      })

      expect(onReplaceLifePlan).toHaveBeenCalledWith(DEFAULT_LIFE_PLAN_STATE)
    })

    it("puts life-plan-data back as it was when a later write fails half-way through a restore", async () => {
      setStoredLifePlan(LOCAL_LIFE_PLAN)
      const { result, onReplaceLifePlan, onReplaceNetWorthHistory } = renderDataManagement()
      onReplaceLifePlan.mockImplementation((lifePlan: LifePlanState) => setStoredLifePlan(lifePlan))
      onReplaceNetWorthHistory.mockImplementation(() => {
        throw new Error("QuotaExceededError")
      })

      await importAndConfirm(result, backupFile({ lifePlan: RESTORED_LIFE_PLAN }))

      expect(onReplaceLifePlan).toHaveBeenCalledWith(RESTORED_LIFE_PLAN)
      expect(getStoredLifePlan()).toEqual(LOCAL_LIFE_PLAN)
      expect(result.current.imported).toEqual({ ok: false, error: WRITE_FAILED })
    })

    it("wipeData empties Plan and the photo cache on this device, leaving the photos on Cloudinary", () => {
      const fetchMock = vi.fn()
      vi.stubGlobal("fetch", fetchMock)
      vi.mocked(clearImageCache).mockClear()
      const { result, onReplaceLifePlan } = renderDataManagement()

      try {
        act(() => {
          result.current.wipeData()
        })
      } finally {
        vi.unstubAllGlobals()
      }

      expect(onReplaceLifePlan).toHaveBeenCalledWith(DEFAULT_LIFE_PLAN_STATE)
      expect(clearImageCache).toHaveBeenCalledTimes(1)
      expect(fetchMock).not.toHaveBeenCalled()
    })
  })
  // onReplace* thật ghi xuống storage (qua setStored*) — để thấy Hoàn tác trả đúng chuỗi cũ.
  function renderWritingDataManagement() {
    const rendered = renderDataManagement()
    rendered.onReplaceJournal.mockImplementation(setStoredJournal)
    rendered.onReplaceLifePlan.mockImplementation(setStoredLifePlan)
    return rendered
  }

  const INCOMING_JOURNAL = {
    entries: [{ id: 1, text: "Bài trong bản sao", time: "09:00", date: "10/08", words: 4, mood: null }],
  }

  function cloudCopy(extra: Record<string, unknown> = {}) {
    return {
      ok: true as const,
      data: {
        journal: INCOMING_JOURNAL,
        finance: DEFAULT_FINANCE_STATE,
        study: DEFAULT_STUDY_STATE,
        settings: DEFAULT_SETTINGS,
        budget: DEFAULT_BUDGET_STATE,
        netWorthHistory: DEFAULT_NET_WORTH_HISTORY,
        work: DEFAULT_WORK_STATE,
        lifePlan: RESTORED_LIFE_PLAN,
      },
      summary: "1 bài nhật ký",
      exportedAt: "2026-11-06T14:05:00.000Z",
      etag: "etag-cloud",
      ...extra,
    }
  }

  describe("hoàn tác lần nạp", () => {
    it("puts this device's data and backup status back exactly as before the restore", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      setBackupStatus({ fileAt: null, cloudAt: null, fingerprint: null, cloudEtag: "etag-before" })
      const rawJournal = window.localStorage.getItem(JOURNAL_STORAGE_KEY)
      const rawStatus = window.localStorage.getItem(BACKUP_STATUS_KEY)
      const { result } = renderWritingDataManagement()

      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))
      expect(getStoredJournal()).toEqual(INCOMING_JOURNAL)
      expect(result.current.restoreUndo).toEqual({ source: "file", status: "ready" })

      act(() => {
        result.current.undoRestore()
      })

      expect(window.localStorage.getItem(JOURNAL_STORAGE_KEY)).toBe(rawJournal)
      expect(window.localStorage.getItem(BACKUP_STATUS_KEY)).toBe(rawStatus)
      expect(result.current.restoreUndo).toEqual({ source: "file", status: "done" })
    })

    it("tells every open page to reload after undoing", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))
      const listener = vi.fn()
      const unsubscribe = onDataChanged(listener)

      try {
        act(() => {
          result.current.undoRestore()
        })
      } finally {
        unsubscribe()
      }

      expect(listener).toHaveBeenCalled()
    })

    it("stops offering undo as soon as anything else is written, so the undo can't wipe that change", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      const edited = { entries: [...INCOMING_JOURNAL.entries, { ...LOCAL_JOURNAL.entries[0], id: 2 }] }
      act(() => {
        setStoredJournal(edited)
      })

      expect(result.current.restoreUndo).toBeNull()
      act(() => {
        result.current.undoRestore()
      })
      expect(getStoredJournal()).toEqual(edited)
    })

    it("also stops when another tab writes", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      act(() => {
        window.localStorage.setItem(WORK_STORAGE_KEY, '{"from":"other tab"}')
        window.dispatchEvent(new StorageEvent("storage", { key: WORK_STORAGE_KEY }))
      })

      expect(result.current.restoreUndo).toBeNull()
    })

    it("keeps the undo through a change notification that wrote nothing new", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      act(() => {
        notifyDataChanged()
      })

      expect(result.current.restoreUndo).toEqual({ source: "file", status: "ready" })
    })

    it("keeps the undo when the overview in another tab records today's net worth, and undoing still puts that history back", async () => {
      const historyBefore = JSON.stringify([{ date: "2026-12-20", net: 1_000_000, savingsTotal: 0 }])
      window.localStorage.setItem(NET_WORTH_HISTORY_KEY, historyBefore)
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      // Tổng quan ở tab khác thấy dữ liệu vừa nạp và tự ghi mốc hôm nay — không ai nhập gì.
      act(() => {
        window.localStorage.setItem(
          NET_WORTH_HISTORY_KEY,
          JSON.stringify([{ date: "2026-12-26", net: 5_000_000, savingsTotal: 0 }])
        )
        window.dispatchEvent(new StorageEvent("storage", { key: NET_WORTH_HISTORY_KEY }))
      })
      expect(result.current.restoreUndo).toEqual({ source: "file", status: "ready" })

      act(() => {
        result.current.undoRestore()
      })
      expect(window.localStorage.getItem(NET_WORTH_HISTORY_KEY)).toBe(historyBefore)
      expect(getStoredJournal()).toEqual(LOCAL_JOURNAL)
    })

    it("takes down the 'Đã nạp' banner on undo, so the next action can't bring it back", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      vi.mocked(pushSnapshot).mockResolvedValue({ ok: false, error: "Sai secret đồng bộ." })
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      act(() => {
        result.current.undoRestore()
      })
      expect(result.current.imported).toBeNull()

      await act(async () => {
        await result.current.pushToCloud("my-secret")
      })

      expect(result.current.restoreUndo).toBeNull()
      expect(result.current.imported).toBeNull()
    })

    it("is dropped by the next action on the card", async () => {
      const { result } = renderWritingDataManagement()
      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      act(() => {
        result.current.exportData()
      })

      expect(result.current.restoreUndo).toBeNull()
    })

    it("offers no undo when the restore failed", async () => {
      const { result, onReplaceFinance } = renderDataManagement()
      onReplaceFinance.mockImplementation(() => {
        throw new Error("QuotaExceededError")
      })

      await importAndConfirm(result, backupFile({}))

      expect(result.current.imported).toEqual({ ok: false, error: WRITE_FAILED })
      expect(result.current.restoreUndo).toBeNull()
    })

    it("undoes a cloud restore too, labelled as such", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      vi.mocked(pullSnapshot).mockResolvedValue(cloudCopy())
      const { result } = renderWritingDataManagement()

      await pullAndConfirm(result, "my-secret")
      expect(result.current.restoreUndo).toEqual({ source: "cloud", status: "ready" })

      act(() => {
        result.current.undoRestore()
      })

      expect(getStoredJournal()).toEqual(LOCAL_JOURNAL)
      expect(result.current.restoreUndo).toEqual({ source: "cloud", status: "done" })
      expect(result.current.syncResult).toBeNull()
    })
  })

  describe("trạng thái sao lưu", () => {
    it("exportData records the file backup and a fingerprint of what it holds", () => {
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderDataManagement()

      act(() => {
        result.current.exportData()
      })

      const status = getBackupStatus()
      expect(status.fileAt).not.toBeNull()
      expect(status.fingerprint).toBe(dataFingerprint())
    })

    it("pushToCloud sends the ETag this device is based on and saves the new one", async () => {
      setBackupStatus({ fileAt: null, cloudAt: null, fingerprint: null, cloudEtag: "etag-base" })
      vi.mocked(pushSnapshot).mockResolvedValue({ ok: true, summary: "ok", etag: "etag-new" })
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.pushToCloud("my-secret")
      })

      expect(pushSnapshot).toHaveBeenLastCalledWith("my-secret", expect.anything(), {
        baseEtag: "etag-base",
        force: false,
      })
      const status = getBackupStatus()
      expect(status.cloudEtag).toBe("etag-new")
      expect(status.cloudAt).not.toBeNull()
      expect(status.fingerprint).toBe(dataFingerprint())
    })

    it("keeps counting a change made while the upload was on its way as not backed up", async () => {
      let resolvePush!: (value: { ok: true; summary: string; etag: string | null }) => void
      vi.mocked(pushSnapshot).mockReturnValue(new Promise((resolve) => (resolvePush = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.pushToCloud("my-secret")
      })
      setStoredJournal(LOCAL_JOURNAL)
      await act(async () => {
        resolvePush({ ok: true, summary: "ok", etag: "etag-new" })
        await pending
      })

      expect(getBackupStatus().fingerprint).not.toBe(dataFingerprint())
    })

    it("a confirmed pull remembers the cloud copy's ETag and when it was made", async () => {
      vi.mocked(pullSnapshot).mockResolvedValue(cloudCopy())
      const { result } = renderWritingDataManagement()

      await pullAndConfirm(result, "my-secret")

      expect(getBackupStatus()).toEqual({
        fileAt: null,
        cloudAt: "2026-11-06T14:05:00.000Z",
        fingerprint: dataFingerprint(),
        cloudEtag: "etag-cloud",
      })
    })

    it("a cancelled pull changes nothing", async () => {
      vi.mocked(pullSnapshot).mockResolvedValue(cloudCopy())
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.pullFromCloud("my-secret")
      })
      act(() => {
        result.current.cancelRestore()
      })

      expect(window.localStorage.getItem(BACKUP_STATUS_KEY)).toBeNull()
    })

    it("wipeData forgets everything this device knew about its backups", () => {
      setBackupStatus({ fileAt: "2026-11-01T00:00:00.000Z", cloudAt: null, fingerprint: "x", cloudEtag: "e" })
      const { result } = renderDataManagement()

      act(() => {
        result.current.wipeData()
      })

      expect(window.localStorage.getItem(BACKUP_STATUS_KEY)).toBeNull()
    })
  })

  describe("xung đột khi tải lên", () => {
    it("waits for the user instead of reporting an error, and says whether this device ever synced", async () => {
      vi.mocked(pushSnapshot).mockResolvedValue({
        ok: false,
        error: "Đã đổi.",
        conflict: true,
        cloudUploadedAt: "2026-11-06T14:05:00.000Z",
      })
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.pushToCloud("my-secret")
      })

      expect(result.current.pushConflict).toEqual({ cloudUploadedAt: "2026-11-06T14:05:00.000Z", hasBase: false })
      expect(result.current.syncResult).toBeNull()
      expect(result.current.syncing).toBe(false)
      expect(window.localStorage.getItem(BACKUP_STATUS_KEY)).toBeNull()

      act(() => {
        result.current.cancelPushConflict()
      })
      expect(result.current.pushConflict).toBeNull()
    })

    it("overwrites only when asked to, and clears the warning", async () => {
      setBackupStatus({ fileAt: null, cloudAt: null, fingerprint: null, cloudEtag: "etag-base" })
      vi.mocked(pushSnapshot).mockResolvedValueOnce({
        ok: false,
        error: "Đã đổi.",
        conflict: true,
        cloudUploadedAt: null,
      })
      vi.mocked(pushSnapshot).mockResolvedValueOnce({ ok: true, summary: "ok", etag: "etag-new" })
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.pushToCloud("my-secret")
      })
      expect(result.current.pushConflict).toEqual({ cloudUploadedAt: null, hasBase: true })

      await act(async () => {
        await result.current.pushToCloud("my-secret", true)
      })

      expect(pushSnapshot).toHaveBeenLastCalledWith("my-secret", expect.anything(), {
        baseEtag: "etag-base",
        force: true,
      })
      expect(result.current.pushConflict).toBeNull()
      expect(result.current.syncResult).toEqual({ ok: true, summary: "ok" })
    })

    it("downloading first clears the warning", async () => {
      vi.mocked(pushSnapshot).mockResolvedValue({ ok: false, error: "x", conflict: true, cloudUploadedAt: null })
      vi.mocked(pullSnapshot).mockResolvedValue(cloudCopy())
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.pushToCloud("my-secret")
      })
      await act(async () => {
        await result.current.pullFromCloud("my-secret")
      })

      expect(result.current.pushConflict).toBeNull()
      expect(result.current.pendingRestore).toMatchObject({ source: "cloud", etag: "etag-cloud", old: false })
    })
  })

  describe("bản cũ trên đám mây", () => {
    const VERSION = { id: "1762437900000", uploadedAt: "2026-11-06T14:05:00.000Z", size: 200 }

    it("loads the list of older versions", async () => {
      let resolveList!: (value: Awaited<ReturnType<typeof listCloudVersions>>) => void
      vi.mocked(listCloudVersions).mockReturnValue(new Promise((resolve) => (resolveList = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.loadCloudVersions("my-secret")
      })
      expect(result.current.cloudVersions).toEqual({ status: "loading" })

      await act(async () => {
        resolveList({ ok: true, versions: [VERSION] })
        await pending
      })
      expect(listCloudVersions).toHaveBeenCalledWith("my-secret")
      expect(result.current.cloudVersions).toEqual({ status: "ready", versions: [VERSION] })

      act(() => {
        result.current.closeCloudVersions()
      })
      expect(result.current.cloudVersions).toBeNull()
    })

    it("shows why the list could not be loaded", async () => {
      vi.mocked(listCloudVersions).mockResolvedValue({ ok: false, error: "Sai secret đồng bộ." })
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.loadCloudVersions("my-secret")
      })

      expect(result.current.cloudVersions).toEqual({ status: "error", error: "Sai secret đồng bộ." })
    })

    it("stages an older version for confirmation, and restoring it keeps this device's cloud ETag", async () => {
      setBackupStatus({ fileAt: null, cloudAt: "2026-11-07T00:00:00.000Z", fingerprint: null, cloudEtag: "etag-base" })
      vi.mocked(pullSnapshot).mockResolvedValue(cloudCopy({ etag: null }))
      const { result } = renderWritingDataManagement()

      await act(async () => {
        await result.current.pullCloudVersion("my-secret", VERSION)
      })

      expect(pullSnapshot).toHaveBeenCalledWith("my-secret", VERSION.id)
      expect(result.current.pendingRestore).toMatchObject({ source: "cloud", old: true, etag: null })

      act(() => {
        result.current.confirmRestore()
      })

      expect(getStoredJournal()).toEqual(INCOMING_JOURNAL)
      expect(getBackupStatus()).toMatchObject({ cloudEtag: "etag-base", cloudAt: "2026-11-07T00:00:00.000Z" })
    })
  })

  describe("giữ mục chỉ có trên máy này", () => {
    it("lists what only this device has when staging a restore", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      setStoredLifePlan(LOCAL_LIFE_PLAN)
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.importData(backupFile({ journal: INCOMING_JOURNAL, lifePlan: RESTORED_LIFE_PLAN }))
      })

      expect(result.current.pendingRestore?.localOnly).toBe("1 bài nhật ký · 1 ghi chép Plan")
    })

    it("has nothing to keep when the copy already holds everything on this device", async () => {
      setStoredJournal(INCOMING_JOURNAL)
      const { result } = renderDataManagement()

      await act(async () => {
        await result.current.importData(backupFile({ journal: INCOMING_JOURNAL }))
      })

      expect(result.current.pendingRestore?.localOnly).toBeNull()
    })

    it("merges them into the restored copy on 'Nạp và giữ', still counting them as not backed up", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      setStoredLifePlan(LOCAL_LIFE_PLAN)
      const { result } = renderWritingDataManagement()

      await act(async () => {
        await result.current.importData(backupFile({ journal: INCOMING_JOURNAL, lifePlan: RESTORED_LIFE_PLAN }))
      })
      act(() => {
        result.current.confirmRestore(true)
      })

      expect(getStoredJournal().entries.map((entry) => entry.text)).toEqual(["Bài trên máy", "Bài trong bản sao"])
      expect(getStoredLifePlan().notes.map((note) => note.title)).toEqual([
        "Đi xem nhà",
        "Ký hợp đồng",
        "Ghi chép trên máy",
      ])
      expect(result.current.imported).toEqual({
        ok: true,
        file: "backup.json",
        summary: expect.stringMatching(/ · giữ lại 1 bài nhật ký · 1 ghi chép Plan chỉ có trên máy này$/),
      })
      expect(getBackupStatus().fingerprint).toBeNull()
    })

    it("also keeps an entry written in another tab while the dialog was open", async () => {
      const { result } = renderWritingDataManagement()
      await act(async () => {
        await result.current.importData(backupFile({ journal: INCOMING_JOURNAL }))
      })
      expect(result.current.pendingRestore?.localOnly).toBeNull()

      setStoredJournal(LOCAL_JOURNAL)
      act(() => {
        result.current.confirmRestore(true)
      })

      expect(getStoredJournal().entries.map((entry) => entry.text)).toEqual(["Bài trên máy", "Bài trong bản sao"])
    })

    it("replaces everything on a plain confirm", async () => {
      setStoredJournal(LOCAL_JOURNAL)
      const { result } = renderWritingDataManagement()

      await importAndConfirm(result, backupFile({ journal: INCOMING_JOURNAL }))

      expect(getStoredJournal()).toEqual(INCOMING_JOURNAL)
    })
  })

  describe("kết quả về sau khi đã xoá toàn bộ hay đóng bảng", () => {
    const OLD_VERSION = { id: "1762437900000", uploadedAt: "2026-11-06T14:05:00.000Z", size: 200 }

    it("forgets an upload that finishes after the wipe, so the next upload from the emptied device still asks first", async () => {
      setBackupStatus({ fileAt: null, cloudAt: null, fingerprint: null, cloudEtag: "etag-base" })
      let resolvePush!: (value: Awaited<ReturnType<typeof pushSnapshot>>) => void
      vi.mocked(pushSnapshot).mockReturnValueOnce(new Promise((resolve) => (resolvePush = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.pushToCloud("my-secret")
      })
      act(() => {
        result.current.wipeData()
      })
      await act(async () => {
        resolvePush({ ok: true, summary: "Đã tải lên", etag: "etag-new" })
        await pending
      })

      // Máy vừa trống không "dựa trên" bản nào — lần tải lên kế tiếp phải được hỏi trước khi ghi đè.
      expect(window.localStorage.getItem(BACKUP_STATUS_KEY)).toBeNull()
      expect(result.current.syncResult).toBeNull()
      expect(result.current.syncing).toBe(false)
    })

    it("does not offer to overwrite the cloud from the emptied device when a late upload was refused", async () => {
      let resolvePush!: (value: Awaited<ReturnType<typeof pushSnapshot>>) => void
      vi.mocked(pushSnapshot).mockReturnValueOnce(new Promise((resolve) => (resolvePush = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.pushToCloud("my-secret")
      })
      act(() => {
        result.current.wipeData()
      })
      await act(async () => {
        resolvePush({ ok: false, error: "Đã đổi.", conflict: true, cloudUploadedAt: "2026-11-06T14:05:00.000Z" })
        await pending
      })

      expect(result.current.pushConflict).toBeNull()
      expect(result.current.syncing).toBe(false)
    })

    it("does not open the restore dialog for a download that finishes after the wipe", async () => {
      let resolvePull!: (value: Awaited<ReturnType<typeof pullSnapshot>>) => void
      vi.mocked(pullSnapshot).mockReturnValueOnce(new Promise((resolve) => (resolvePull = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.pullFromCloud("my-secret")
      })
      act(() => {
        result.current.wipeData()
      })
      await act(async () => {
        resolvePull(cloudCopy())
        await pending
      })

      expect(result.current.pendingRestore).toBeNull()
      expect(result.current.syncResult).toBeNull()
      expect(result.current.syncing).toBe(false)
    })

    it("does not bring back the list of older versions closed while it was loading", async () => {
      let resolveList!: (value: Awaited<ReturnType<typeof listCloudVersions>>) => void
      vi.mocked(listCloudVersions).mockReturnValueOnce(new Promise((resolve) => (resolveList = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.loadCloudVersions("my-secret")
      })
      act(() => {
        result.current.closeCloudVersions()
      })
      await act(async () => {
        resolveList({ ok: true, versions: [OLD_VERSION] })
        await pending
      })

      expect(result.current.cloudVersions).toBeNull()
    })

    it("does not bring back the list of older versions after the wipe", async () => {
      let resolveList!: (value: Awaited<ReturnType<typeof listCloudVersions>>) => void
      vi.mocked(listCloudVersions).mockReturnValueOnce(new Promise((resolve) => (resolveList = resolve)))
      const { result } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.loadCloudVersions("my-secret")
      })
      act(() => {
        result.current.wipeData()
      })
      await act(async () => {
        resolveList({ ok: true, versions: [OLD_VERSION] })
        await pending
      })

      expect(result.current.cloudVersions).toBeNull()
    })

    it("shows the list from the latest opening when an earlier one answers late", async () => {
      let resolveFirst!: (value: Awaited<ReturnType<typeof listCloudVersions>>) => void
      vi.mocked(listCloudVersions)
        .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
        .mockResolvedValueOnce({ ok: true, versions: [OLD_VERSION] })
      const { result } = renderDataManagement()

      let first!: Promise<void>
      act(() => {
        first = result.current.loadCloudVersions("my-secret")
      })
      act(() => {
        result.current.closeCloudVersions()
      })
      await act(async () => {
        await result.current.loadCloudVersions("my-secret")
      })
      await act(async () => {
        resolveFirst({ ok: false, error: "Sai secret đồng bộ." })
        await first
      })

      expect(result.current.cloudVersions).toEqual({ status: "ready", versions: [OLD_VERSION] })
    })

    it("still remembers the new cloud ETag when the settings page is left before the upload finishes", async () => {
      let resolvePush!: (value: Awaited<ReturnType<typeof pushSnapshot>>) => void
      vi.mocked(pushSnapshot).mockReturnValueOnce(new Promise((resolve) => (resolvePush = resolve)))
      const { result, unmount } = renderDataManagement()

      let pending!: Promise<void>
      act(() => {
        pending = result.current.pushToCloud("my-secret")
      })
      unmount()
      await act(async () => {
        resolvePush({ ok: true, summary: "ok", etag: "etag-new" })
        await pending
      })

      expect(getBackupStatus().cloudEtag).toBe("etag-new")
    })
  })
})
