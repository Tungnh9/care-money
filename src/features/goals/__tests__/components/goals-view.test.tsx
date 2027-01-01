import { describe, it, expect, beforeEach } from "vitest"
import { render, screen, waitFor, within, fireEvent } from "@testing-library/react"

import { DEFAULT_FINANCE_STATE, setStoredFinance } from "@/lib/finance/finance-storage"
import { formatMoney } from "@/lib/format"
import { getCarGoalFundId, setCarGoalFundId } from "@/lib/goals/car-goal-storage"
import { GoalsView } from "../../components/goals-view"

describe("GoalsView", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it("stagger-animates the overall-progress and goal cards in on mount, like the Tài chính page", () => {
    render(<GoalsView />)

    const overallSection = screen.getByText("Tiến độ chung").closest("section") as HTMLElement
    expect(overallSection.parentElement).toHaveClass("ob-card-grid")
  })

  it("computes goal progress from real Tài chính data via useFinance(), not mock data", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ dự phòng", name: "Quỹ dự phòng", amount: 50_000_000, target: 100_000_000 }],
      gold: [{ id: 1, date: "10/08/2026", phan: 30, buy: 900_000, store: "SJC" }],
      goldStores: [{ id: "legacy:SJC", name: "SJC", price: "950000" }],
    })

    render(<GoalsView />)

    await waitFor(() => expect(screen.getByText(formatMoney(50_000_000))).toBeInTheDocument())
    expect(screen.getByText("3 chỉ")).toBeInTheDocument()
    // Số liệu mock cũ (44 triệu / 6 chỉ) không còn xuất hiện.
    expect(screen.queryByText(formatMoney(44_000_000))).not.toBeInTheDocument()
    expect(screen.queryByText("6 chỉ")).not.toBeInTheDocument()
  })

  it("computes the car goal from the fund selected via the car fund picker", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 30_000_000, target: 200_000_000 }],
    })

    render(<GoalsView />)

    await waitFor(() => expect(screen.getByText("Mua xe ô tô")).toBeInTheDocument())
    const carCard = screen.getByText("Mua xe ô tô").closest("section") as HTMLElement

    fireEvent.click(within(carCard).getByRole("button", { name: "Quỹ mua xe" }))

    await waitFor(() => expect(within(carCard).getByText(formatMoney(30_000_000))).toBeInTheDocument())
    expect(within(carCard).getByText("15%")).toBeInTheDocument()
  })

  it("links the car goal by fund id and still shows a link saved by name before funds had ids as chosen", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [
        { id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 30_000_000, target: 200_000_000 },
        { id: "f2", name: "Quỹ khác", amount: 10_000_000, target: 100_000_000 },
      ],
    })
    setCarGoalFundId("Quỹ mua xe")

    render(<GoalsView />)

    await waitFor(() => expect(screen.getByText("Mua xe ô tô")).toBeInTheDocument())
    const carCard = screen.getByText("Mua xe ô tô").closest("section") as HTMLElement
    await waitFor(() => expect(within(carCard).getByText("15%")).toBeInTheDocument())

    fireEvent.click(within(carCard).getByRole("button", { name: "Quỹ khác" }))
    expect(getCarGoalFundId()).toBe("f2")
    await waitFor(() => expect(within(carCard).getByText("10%")).toBeInTheDocument())

    // Bấm lại quỹ đang chọn là bỏ chọn — đúng cả khi liên kết cũ lưu bằng tên.
    fireEvent.click(within(carCard).getByRole("button", { name: "Quỹ khác" }))
    expect(getCarGoalFundId()).toBeNull()
  })

  it("shows the fund's compact balance on the car fund picker", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ id: "legacy:Quỹ mua xe", name: "Quỹ mua xe", amount: 30_000_000, target: 200_000_000 }],
    })

    render(<GoalsView />)

    await waitFor(() => expect(screen.getByText("Mua xe ô tô")).toBeInTheDocument())
    const carCard = screen.getByText("Mua xe ô tô").closest("section") as HTMLElement
    const chip = within(carCard).getByRole("button", { name: "Quỹ mua xe" })
    expect(within(chip).getByText("30tr")).toBeInTheDocument()
    expect(chip).toHaveAccessibleDescription("Số dư 30.000.000 ₫")
  })

  it("estimates the remaining gold value from a holdings-weighted average price across stores", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      gold: [
        { id: 1, date: "10/08/2026", phan: 10, buy: 900_000, store: "SJC" },
        { id: 2, date: "11/08/2026", phan: 10, buy: 900_000, store: "PNJ" },
      ],
      goldStores: [
        { id: "legacy:SJC", name: "SJC", price: "1.000.000" },
        { id: "legacy:PNJ", name: "PNJ", price: "800.000" },
      ],
    })

    render(<GoalsView />)

    // goldValue = 10*1.000.000 + 10*800.000 = 18.000.000 -> giá bình quân 900.000/phân
    // mục tiêu 180 phân, đang giữ 20 phân -> còn 160 phân (16 chỉ) * 900.000 = 144.000.000
    await waitFor(() =>
      expect(screen.getByText(`Còn 16 chỉ · tương đương ${formatMoney(144_000_000)}`)).toBeInTheDocument()
    )
  })

  it("estimates the gold still to buy from today's store prices when no gold is owned yet", async () => {
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      goldStores: [
        { id: "legacy:SJC", name: "SJC", price: "1.000.000" },
        { id: "legacy:PNJ", name: "PNJ", price: "800.000" },
      ],
    })

    render(<GoalsView />)

    // Chưa giữ phân nào → giá bình quân 2 cửa hàng = 900.000/phân; còn đủ 180 phân (18 chỉ).
    await waitFor(() =>
      expect(screen.getByText(`Còn 18 chỉ · tương đương ${formatMoney(162_000_000)}`)).toBeInTheDocument()
    )
  })

  it("leaves out the value estimate while no store has a price yet", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [{ id: "legacy:SJC", name: "SJC", price: "" }] })

    render(<GoalsView />)

    await waitFor(() => expect(screen.getByText("Còn 18 chỉ")).toBeInTheDocument())
  })
})
