import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"

import { setStoredJournal } from "@/lib/journal/journal-storage"
import { setStoredFinance, DEFAULT_FINANCE_STATE } from "@/lib/finance/finance-storage"
import { setStoredBudget, DEFAULT_BUDGET_STATE } from "@/lib/budget/budget-storage"
import { setStoredNetWorthHistory } from "@/lib/net-worth/net-worth-history-storage"
import { setStoredStudy, DEFAULT_STUDY_STATE } from "@/lib/study/study-storage"
import { getStoredSettings } from "@/lib/settings/settings-storage"
import { DEFAULT_WORK_STATE, setStoredWork } from "@/lib/work/work-storage"
import { DEFAULT_LIFE_PLAN_STATE, getStoredLifePlan, setStoredLifePlan } from "@/lib/life-plan/life-plan-storage"
import { MOCK_ACCOUNT } from "@/lib/mock-account"
import { EXPORT_VERSION } from "@/lib/data-transfer"
import { SettingsView } from "../../components/settings-view"

describe("SettingsView", () => {
  beforeEach(() => {
    window.localStorage.clear()
    URL.createObjectURL = vi.fn(() => "blob:mock")
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
  })

  it("renders every settings card", async () => {
    render(<SettingsView />)

    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())
    expect(screen.getByText("Tâm trạng dùng trong nhật ký")).toBeInTheDocument()
    expect(screen.getByText("Nhãn dùng trong chi tiêu")).toBeInTheDocument()
    expect(screen.getByText("Module hiển thị")).toBeInTheDocument()
    expect(screen.getByText("Dữ liệu")).toBeInTheDocument()
    expect(screen.getByText("Bắt đầu lại")).toBeInTheDocument()
  })

  it("exports a JSON backup and shows the file info banner", async () => {
    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xuất file JSON" }))

    expect(await screen.findByText("kiểm tra thư mục Tải xuống", { exact: false })).toBeInTheDocument()
  })

  it("shows the real content counts before wiping, then clears storage and shows the done state", async () => {
    setStoredJournal({ entries: [{ id: 1, text: "Bài 1", time: "09:00", date: "13/08", words: 2, mood: null }] })
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ A", name: "Quỹ A", amount: 1, target: 2 }],
    })

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))

    expect(screen.getByText("1 bài nhật ký", { exact: false })).toBeInTheDocument()
    expect(screen.getByText("1 quỹ tiết kiệm", { exact: false })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Xoá vĩnh viễn" }))
    fireEvent.change(screen.getByLabelText("Mật khẩu", { exact: false }), {
      target: { value: MOCK_ACCOUNT.password },
    })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(screen.getByText("Đã xoá sạch.")).toBeInTheDocument()
  })

  it("shrinks the storage usage line right after the data is wiped", async () => {
    setStoredJournal({
      entries: [{ id: 1, text: "a".repeat(300_000), time: "09:00", date: "13/08", words: 1, mood: null }],
    })
    const usageKb = () => Number(/(\d+) KB/.exec(screen.getByText(/^Dữ liệu đang dùng/).textContent ?? "")?.[1])

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())
    expect(usageKb()).toBeGreaterThan(580)

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))
    fireEvent.click(screen.getByRole("button", { name: "Xoá vĩnh viễn" }))
    fireEvent.change(screen.getByLabelText("Mật khẩu", { exact: false }), {
      target: { value: MOCK_ACCOUNT.password },
    })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(screen.getByText("Đã xoá sạch.")).toBeInTheDocument()
    expect(usageKb()).toBeLessThan(20)
  })

  it("wraps the settings cards in the ob-card-grid entrance animation class", async () => {
    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    const grid = screen.getByText("Module hiển thị").closest("section")?.parentElement
    expect(grid).toHaveClass("ob-card-grid")
  })

  it("also counts salaries, settlements, net-worth history, review progress and mini-game records, since wiping deletes them", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-09", amount: 20_000_000 }],
      settlements: [
        {
          id: 1,
          month: "2026-08",
          at: "2026-08-31T12:00:00.000Z",
          direction: "deposit",
          amount: 500_000,
          fundId: "legacy:Quỹ A",
          fundName: "Quỹ A",
          fundAmountBefore: 0,
          fundAmountAfter: 500_000,
        },
      ],
    })
    setStoredNetWorthHistory([
      { date: "2026-09-20", net: 1_000_000, savingsTotal: 1_000_000 },
      { date: "2026-09-21", net: 1_000_000, savingsTotal: 1_000_000 },
    ])
    setStoredStudy({
      ...DEFAULT_STUDY_STATE,
      gameHighScores: { quiz: 7, match: 0, spelling: 0 },
      gameStreak: { count: 3, lastPlayedDayKey: "2026-09-21" },
      wordReviews: {
        "v-0001": {
          wordId: "v-0001",
          easeFactor: 2.5,
          intervalDays: 1,
          repetitions: 1,
          dueAt: "2026-09-22",
          lastReviewedAt: "2026-09-21T09:00:00.000Z",
        },
      },
    })

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))

    expect(screen.queryByText("Không còn gì để xoá.")).not.toBeInTheDocument()
    expect(screen.getByText(/tháng lương/)).toHaveTextContent(
      "tiến độ ôn 1 từ, điểm cao mini-game, chuỗi ngày chơi mini-game, 1 tháng lương, 1 lần tất toán, 2 ngày lịch sử tài sản"
    )
  })

  it("counts work tasks and standups too, since wiping deletes them", async () => {
    setStoredWork({
      ...DEFAULT_WORK_STATE,
      tasks: [
        {
          id: 1,
          title: "A",
          dueDate: null,
          priority: "normal",
          columnId: 1,
          done: false,
          doneAt: null,
          createdAt: "2026-10-12",
        },
        {
          id: 2,
          title: "B",
          dueDate: null,
          priority: "normal",
          columnId: 3,
          done: true,
          doneAt: "2026-10-12",
          createdAt: "2026-10-12",
        },
      ],
      standups: [{ day: "2026-10-12", yesterday: "", today: "- A", blockers: "" }],
    })

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))

    expect(screen.getByText(/bản standup/)).toHaveTextContent("2 việc, 1 bản standup")
  })

  it("counts recurring expense templates too, since wiping deletes them", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      recurring: [
        { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: null, dueDay: 5 },
        { id: 2, name: "Internet", amount: 250_000, tag: null },
      ],
    })

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))

    expect(screen.queryByText("Không còn gì để xoá.")).not.toBeInTheDocument()
    expect(screen.getByText(/khoản chi định kỳ/)).toHaveTextContent("2 khoản chi định kỳ")
  })

  it("counts other income too, since wiping deletes it", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      incomes: [
        { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus" },
        { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" },
      ],
    })

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))

    expect(screen.queryByText("Không còn gì để xoá.")).not.toBeInTheDocument()
    expect(screen.getByText(/khoản thu khác/)).toHaveTextContent("2 khoản thu khác")
  })

  it("counts Plan notes and plans before wiping, then empties them on this device", async () => {
    setStoredLifePlan({
      notes: [
        { id: 1, day: "2026-10-29", title: "Đi xem nhà", content: "", images: [] },
        { id: 2, day: "2026-10-30", title: "Ký hợp đồng", content: "", images: [] },
      ],
      plans: [{ id: 1, title: "Mua nhà", targetYear: 2030, status: "planned" }],
    })

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))

    expect(screen.getByText(/ghi chép Plan/)).toHaveTextContent("2 ghi chép Plan, 1 kế hoạch")

    fireEvent.click(screen.getByRole("button", { name: "Xoá vĩnh viễn" }))
    fireEvent.change(screen.getByLabelText("Mật khẩu", { exact: false }), {
      target: { value: MOCK_ACCOUNT.password },
    })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(screen.getByText("Đã xoá sạch.")).toBeInTheDocument()
    expect(getStoredLifePlan()).toEqual(DEFAULT_LIFE_PLAN_STATE)
  })

  it("counts silver purchases too, since wiping deletes them", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      silver: [
        { id: 1, date: "10/08/2026", luong: 2, buy: 1_800_000, store: "Phú Quý" },
        { id: 2, date: "11/08/2026", luong: 5, buy: 1_900_000, store: "Phú Quý" },
      ],
      silverStores: [{ id: "legacy:Phú Quý", name: "Phú Quý", price: "2.000.000" }],
    })

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))

    expect(screen.getByText(/lần mua bạc/)).toHaveTextContent("2 lần mua bạc")
  })

  it("restores settings from an imported backup and shows the success banner", async () => {
    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    const payload = {
      version: EXPORT_VERSION,
      settings: {
        profile: { displayName: "Khôi phục", greeting: "Chào buổi sáng, Khôi phục" },
        moods: [],
        modules: [],
      },
    }
    const file = new File([JSON.stringify(payload)], "backup.json", { type: "application/json" })
    const input = document.querySelector('input[type="file"]') as HTMLInputElement

    fireEvent.change(input, { target: { files: [file] } })

    // Chưa ghi gì cho tới khi xác nhận trong hộp thoại.
    const dialog = await screen.findByRole("alertdialog")
    expect(getStoredSettings().profile.displayName).toBe("Tungnh2k1")
    fireEvent.click(within(dialog).getByRole("button", { name: "Thay dữ liệu" }))

    expect(await screen.findByText("Đã nạp backup.json", { exact: false })).toBeInTheDocument()
    expect(getStoredSettings().profile.displayName).toBe("Khôi phục")
  })

  it("keeps this device's data when the restore is cancelled", async () => {
    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    const payload = {
      version: EXPORT_VERSION,
      settings: { profile: { displayName: "Khôi phục", greeting: "Chào buổi sáng, Khôi phục" } },
    }
    const file = new File([JSON.stringify(payload)], "backup.json", { type: "application/json" })
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } })

    const dialog = await screen.findByRole("alertdialog")
    fireEvent.click(within(dialog).getByRole("button", { name: "Huỷ" }))

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(getStoredSettings().profile.displayName).toBe("Tungnh2k1")
    expect(screen.queryByText("Đã nạp backup.json", { exact: false })).not.toBeInTheDocument()
  })

  it("saves a new display name, keeping the greeting prefix and persisting both to localStorage", async () => {
    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    const originalGreeting = getStoredSettings().profile.greeting

    fireEvent.change(screen.getByLabelText("Tên hiển thị", { exact: false }), {
      target: { value: "Tùng mới" },
    })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(getStoredSettings().profile.displayName).toBe("Tùng mới")
    expect(getStoredSettings().profile.greeting).toBe(originalGreeting.replace("Tungnh2k1", "Tùng mới"))
    expect(screen.getByLabelText("Tên hiển thị", { exact: false })).toHaveValue("Tùng mới")
  })
})
