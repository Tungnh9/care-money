import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"

import { DEFAULT_SETTINGS, setStoredSettings } from "@/lib/settings/settings-storage"
import { DEFAULT_FINANCE_STATE, setStoredFinance } from "@/lib/finance/finance-storage"
import { setCarGoalFundId } from "@/lib/goals/car-goal-storage"
import { DEFAULT_BUDGET_STATE, setStoredBudget } from "@/lib/budget/budget-storage"
import { DEFAULT_WORK_STATE, getStoredWork, setStoredWork } from "@/lib/work/work-storage"
import { formatMoney } from "@/lib/format"
import type { GrammarEntry, VocabEntry } from "@/lib/study/types"
import { OverviewView } from "../../components/overview-view"

const VOCAB: VocabEntry[] = Array.from({ length: 10 }, (_, i) => ({
  id: `v-${i}`,
  word: `word-${i}`,
  meaning: `nghĩa ${i}`,
  addedAt: "2026-08-14",
}))

const GRAMMAR: GrammarEntry[] = Array.from({ length: 5 }, (_, i) => ({
  id: `g-${i}`,
  title: `Cấu trúc ${i}`,
  explanation: `Giải thích ${i}`,
  addedAt: "2026-08-14",
}))

describe("OverviewView", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 7, 14, 9, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("hides a section when its module is turned off in Cài đặt", async () => {
    setStoredSettings({
      ...DEFAULT_SETTINGS,
      modules: DEFAULT_SETTINGS.modules.map((m) => (m.key === "muctieu" ? { ...m, on: false } : m)),
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Tài chính")).toBeInTheDocument())
    expect(screen.queryByText("Mục tiêu")).not.toBeInTheDocument()
    expect(screen.queryByText("3 mục tiêu đang chạy")).not.toBeInTheDocument()
  })

  it("shows the current month's budget summary computed from real data via useBudget()", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-08", amount: 20_000_000 }],
      expenses: [{ id: 1, dayKey: "2026-08-05", amount: 5_000_000, tag: null }],
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Chi tiêu tháng này")).toBeInTheDocument())
    const card = screen.getByText("Chi tiêu tháng này").closest("section") as HTMLElement
    await waitFor(() => expect(within(card).getByText(formatMoney(5_000_000))).toBeInTheDocument())
    expect(within(card).getByText(formatMoney(20_000_000), { exact: false })).toBeInTheDocument()
    expect(within(card).getByText(formatMoney(15_000_000), { exact: false })).toBeInTheDocument()
  })

  it("leaves card swipes out of the Chi tiêu tháng này card", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-08", amount: 20_000_000 }],
      expenses: [
        { id: 1, dayKey: "2026-08-05", amount: 5_000_000, tag: null },
        {
          id: 2,
          dayKey: "2026-08-06",
          amount: 3_000_000,
          tag: { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" },
          card: { kind: "swipe", cardId: "legacy:Visa" },
        },
      ],
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Chi tiêu tháng này")).toBeInTheDocument())
    const card = screen.getByText("Chi tiêu tháng này").closest("section") as HTMLElement
    await waitFor(() => expect(within(card).getByText(formatMoney(5_000_000))).toBeInTheDocument())
    expect(within(card).getByText(formatMoney(15_000_000), { exact: false })).toBeInTheDocument()
    expect(card).not.toHaveTextContent(formatMoney(8_000_000))
    expect(card).not.toHaveTextContent(formatMoney(12_000_000))
  })

  it("counts this month's other income into the Chi tiêu tháng này card and the section hint", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-08", amount: 20_000_000 }],
      expenses: [{ id: 1, dayKey: "2026-08-05", amount: 5_000_000, tag: null }],
      incomes: [
        { id: 1, dayKey: "2026-08-10", amount: 3_000_000, source: "bonus" },
        { id: 2, dayKey: "2026-07-31", amount: 9_000_000, source: "side-job" },
      ],
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Chi tiêu tháng này")).toBeInTheDocument())
    const card = screen.getByText("Chi tiêu tháng này").closest("section") as HTMLElement
    await waitFor(() => expect(within(card).getByText(`trên thu nhập ${formatMoney(23_000_000)}`)).toBeInTheDocument())
    // 20tr lương + 3tr thưởng tháng 8 − 5tr đã chi; khoản làm thêm 31/07 thuộc tháng trước.
    expect(within(card).getByText(formatMoney(18_000_000), { exact: false })).toBeInTheDocument()
    expect(screen.getByText(`dư ${formatMoney(18_000_000)}`)).toBeInTheDocument()
  })

  it("hides the budget section when the chitieu module is turned off", async () => {
    setStoredSettings({
      ...DEFAULT_SETTINGS,
      modules: DEFAULT_SETTINGS.modules.map((m) => (m.key === "chitieu" ? { ...m, on: false } : m)),
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Tài chính")).toBeInTheDocument())
    expect(screen.queryByText("Chi tiêu tháng này")).not.toBeInTheDocument()
  })

  it("shows today's work tasks and ticks one through useWork()", async () => {
    setStoredWork({
      ...DEFAULT_WORK_STATE,
      tasks: [
        {
          id: 1,
          title: "Gửi báo cáo",
          dueDate: "2026-08-14",
          priority: "high",
          columnId: 1,
          done: false,
          doneAt: null,
          createdAt: "2026-08-13",
        },
      ],
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    const checkbox = await screen.findByRole("checkbox", { name: "Gửi báo cáo" })
    expect(screen.getByText("Việc hôm nay")).toBeInTheDocument()
    fireEvent.click(checkbox)

    await waitFor(() =>
      expect(getStoredWork().tasks[0]).toMatchObject({ columnId: 3, done: true, doneAt: "2026-08-14" })
    )
  })

  it("hides the work section when the lamviec module is turned off", async () => {
    setStoredSettings({
      ...DEFAULT_SETTINGS,
      modules: DEFAULT_SETTINGS.modules.map((m) => (m.key === "lamviec" ? { ...m, on: false } : m)),
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Tài chính")).toBeInTheDocument())
    expect(screen.queryByText("Việc hôm nay")).not.toBeInTheDocument()
  })

  it("ticks the real task through useStudy(), not a mock", async () => {
    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    const checkbox = await screen.findByRole("checkbox", { name: /Ôn 20 từ vựng/ })
    expect(checkbox).not.toBeChecked()

    fireEvent.click(screen.getByText("Ôn 20 từ vựng"))

    await waitFor(() => expect(checkbox).toBeChecked())
  })

  it("reflects a real savings fund consistently in both the Tài chính and Mục tiêu sections", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 }],
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("1 quỹ")).toBeInTheDocument())
    expect(screen.getAllByText("Quỹ dự phòng")).toHaveLength(1)
    expect(screen.getByText(`${formatMoney(5_000_000)} / ${formatMoney(20_000_000)}`)).toBeInTheDocument()
    expect(screen.getAllByText(formatMoney(5_000_000)).length).toBeGreaterThan(0)
  })

  it("shows the real SRS due-word count for Học tập, synced with the Study page", async () => {
    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    // Toàn bộ 10 từ đều "mới" (chưa từng ôn): 0 lượt ôn, 10 từ mới hôm nay.
    await waitFor(() => expect(screen.getByText("0 từ cần ôn · 10 từ mới")).toBeInTheDocument())
    for (const entry of VOCAB.slice(0, 5)) {
      expect(screen.getByText(entry.word)).toBeInTheDocument()
    }
  })

  it("shows the real car-goal progress in the Mục tiêu section once a savings fund is linked, matching /goals", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [
        { id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 30_000_000, target: 100_000_000 },
        { id: "legacy:Quỹ khác", name: "Quỹ khác", amount: 10_000_000, target: 50_000_000 },
      ],
    })
    setCarGoalFundId("Quỹ mua xe")

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Mua xe ô tô")).toBeInTheDocument())
    // savingsTotal (40tr/100tr = 40%) khác car-goal (30tr/100tr = 30%) — tránh trùng số ngẫu nhiên.
    const carRow = screen.getByText("Mua xe ô tô").closest("div")
    expect(carRow).not.toBeNull()
    expect(within(carRow as HTMLElement).getByText("30%")).toBeInTheDocument()
  })

  it("shows a spending-anomaly insight and dismisses it correctly", async () => {
    const { setStoredBudget } = await import("@/lib/budget/budget-storage")
    // Hôm nay là 2026-08-14 (beforeEach ở trên đã setSystemTime) → currentMonth = "2026-08",
    // 3 tháng nền = 05/06/07. Nền KHÔNG được bằng nhau hệt nhau (std=0 → detectSpendingAnomaly
    // luôn trả null) — dùng đúng 3 số đã kiểm chứng ở Task 7 (mean=1,000,000, std=100,000),
    // tháng 8 vọt lên 5,000,000 → z=40, pct=400% → chắc chắn kích hoạt.
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      expenses: [
        { id: 1, dayKey: "2026-05-10", amount: 1_000_000, tag: null },
        { id: 2, dayKey: "2026-06-10", amount: 1_100_000, tag: null },
        { id: 3, dayKey: "2026-07-10", amount: 900_000, tag: null },
        { id: 4, dayKey: "2026-08-10", amount: 5_000_000, tag: null },
      ],
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText(/chi tiêu cao hơn/)).toBeInTheDocument())

    // Dữ liệu này cũng khiến detectTagAnomaly kích hoạt song song (nhóm "chưa gắn thẻ" cũng
    // vọt +400%) → có ≥2 nút "Ẩn gợi ý này" trên trang. Khoanh vùng đúng dòng insight chi tiêu
    // bất thường trước khi bấm dismiss, tránh getByRole bị mơ hồ giữa nhiều nút cùng nhãn.
    const insightRow = screen.getByText(/chi tiêu cao hơn/).closest("div") as HTMLElement
    fireEvent.click(within(insightRow).getByRole("button", { name: "Ẩn gợi ý này" }))

    await waitFor(() => expect(screen.queryByText(/chi tiêu cao hơn/)).not.toBeInTheDocument())
  })

  it("records today's net-worth snapshot with the real (hydrated) finance data, not zeros", async () => {
    // Quy hồi test cho 1 bug thật: recordSnapshot chạy trong effect riêng của OverviewView, cùng
    // 1 lượt passive-effects với effect hydrate của useFinance — nếu useFinance chưa hydrate xong
    // tại thời điểm đó, `summary` (đóng gói từ closure của lượt render đó) vẫn là 0/0, và bản ghi
    // đầu tiên trong ngày sẽ bị "khoá" ở giá trị sai đó suốt cả ngày. Đã sửa bằng cách chờ
    // `financeHydrated` trước khi ghi — test này xác nhận KHÔNG CÓ lần ghi nào (kể cả tạm thời)
    // mang giá trị 0, không chỉ "tự sửa lại sau".
    const { getStoredNetWorthHistory, NET_WORTH_HISTORY_KEY } =
      await import("@/lib/net-worth/net-worth-history-storage")
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ ABC", name: "Quỹ ABC", amount: 60_000_000, target: 100_000_000 }],
    })
    const setItemSpy = vi.spyOn(window.localStorage.__proto__, "setItem")

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(getStoredNetWorthHistory()[0]?.net).toBe(60_000_000))

    const history = getStoredNetWorthHistory()
    expect(history).toHaveLength(1)
    expect(history[0].date).toBe("2026-08-14")
    expect(history[0].savingsTotal).toBe(60_000_000)

    // Mọi lần ghi vào key net-worth-history đều phải mang giá trị THẬT — không có lần ghi tạm
    // thời nào với net/savingsTotal = 0 trước đó (chứng minh đã chờ hydrate xong mới ghi, thay
    // vì ghi sai rồi tự sửa).
    const netWorthWrites = setItemSpy.mock.calls.filter(([key]) => key === NET_WORTH_HISTORY_KEY)
    expect(netWorthWrites.length).toBeGreaterThan(0)
    for (const [, value] of netWorthWrites) {
      const written = JSON.parse(value as string)
      expect(written).toEqual([{ date: "2026-08-14", net: 60_000_000, savingsTotal: 60_000_000 }])
    }
    setItemSpy.mockRestore()
  })
  it("counts held silver into today's net-worth snapshot", async () => {
    const { getStoredNetWorthHistory } = await import("@/lib/net-worth/net-worth-history-storage")
    // 1.000.000 tiết kiệm + 2 lượng bạc × 2.000.000 giá hôm nay = 5.000.000.
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ ABC", name: "Quỹ ABC", amount: 1_000_000, target: 10_000_000 }],
      silver: [{ id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "Phú Quý" }],
      silverStores: [{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }],
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(getStoredNetWorthHistory()[0]?.net).toBe(5_000_000))
    expect(getStoredNetWorthHistory()[0].savingsTotal).toBe(1_000_000)
  })
})

describe("OverviewView — bộ nhớ đầy", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 7, 14, 9, 0))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("still opens when today's net-worth snapshot cannot be saved", async () => {
    const { getStoredNetWorthHistory, NET_WORTH_HISTORY_KEY } =
      await import("@/lib/net-worth/net-worth-history-storage")
    const realSetItem = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      if (key === NET_WORTH_HISTORY_KEY) throw new DOMException("Quota exceeded", "QuotaExceededError")
      realSetItem.call(window.localStorage, key, value)
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Tài chính")).toBeInTheDocument())
    expect(getStoredNetWorthHistory()).toEqual([])
  })
})
