import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { renderToString } from "react-dom/server"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { notifyDataChanged } from "@/lib/data-change-bus"
import { FINANCE_STORAGE_KEY } from "@/lib/finance/finance-storage"
import { formatMoney } from "@/lib/format"
import {
  getStoredNetWorthHistory,
  setStoredNetWorthHistory,
  type NetWorthSnapshot,
} from "@/lib/net-worth/net-worth-history-storage"
import { NetWorthHistoryCard } from "../../components/net-worth-history-card"

interface ApexProps {
  series: { data: { x: number; y: number }[] }[]
}

// Biểu đồ giả có 1 phần tử trong DOM để biết lúc nào thẻ vẽ hay không vẽ biểu đồ.
const apex = vi.hoisted(() => ({ calls: [] as ApexProps[] }))
vi.mock("react-apexcharts", async () => {
  const { createElement } = await import("react")
  return {
    default: (props: ApexProps) => {
      apex.calls.push(props)
      return createElement("div", { "data-testid": "apex-chart" })
    },
  }
})

function stubChartMeasurement() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    width: 600,
    height: 300,
    top: 0,
    left: 0,
    right: 600,
    bottom: 300,
    x: 0,
    y: 0,
    toJSON: () => {},
  } as DOMRect)
}

// finance-data viết tay đúng dạng bản sao lưu cũ: 1 quỹ tiết kiệm, không nợ — tài sản ròng hôm nay = số dư quỹ.
function storeSavings(amount: number) {
  window.localStorage.setItem(
    FINANCE_STORAGE_KEY,
    JSON.stringify({ savings: [{ name: "Quỹ khẩn cấp", amount, target: 100_000_000 }] })
  )
}

function day(date: string, net: number): NetWorthSnapshot {
  return { date, net, savingsTotal: net }
}

// Các ngày trước hôm nay (25/09/2026). Lúc mở, thẻ tự ghi thêm điểm hôm nay từ finance-data.
const HISTORY = [
  day("2025-01-15", 6_000_000),
  day("2025-12-01", 8_000_000),
  day("2026-06-01", 10_000_000),
  day("2026-08-01", 12_000_000),
]

// Số ngày trên biểu đồ ở lần vẽ gần nhất (biểu đồ nạp qua next/dynamic nên chờ nó hiện).
async function chartedDays(): Promise<number> {
  await screen.findByTestId("apex-chart")
  return (apex.calls.at(-1) as ApexProps).series[0].data.length
}

function changeLine(): HTMLElement {
  return screen.getByTestId("net-worth-change")
}

function chip(name: string): HTMLElement {
  return screen.getByRole("button", { name })
}

describe("NetWorthHistoryCard", () => {
  beforeEach(() => {
    window.localStorage.clear()
    stubChartMeasurement()
    apex.calls.length = 0
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 8, 25, 9, 0))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("shows only its title before the stored history has been read, so the empty message never flashes", () => {
    storeSavings(13_000_000)
    setStoredNetWorthHistory(HISTORY)

    // render của RTL chạy effect trước khi trả về nên không thấy lần vẽ đầu; vẽ phía server thì thấy.
    const html = renderToString(<NetWorthHistoryCard />)
    expect(html).toContain("Tài sản ròng theo thời gian")
    expect(html).not.toContain("Chưa đủ số liệu để vẽ biểu đồ")
  })

  it("asks for a second day of figures before drawing, leaving out the zero days of a fresh start", () => {
    storeSavings(5_000_000)
    setStoredNetWorthHistory([day("2026-09-01", 0)])

    render(<NetWorthHistoryCard />)

    expect(getStoredNetWorthHistory()).toEqual([day("2026-09-01", 0), day("2026-09-25", 5_000_000)])
    expect(screen.getByText("Chưa đủ số liệu để vẽ biểu đồ")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "6 tháng" })).not.toBeInTheDocument()
    expect(screen.queryByTestId("apex-chart")).not.toBeInTheDocument()
  })

  it("draws the last 6 months at first and says how much net worth went up", async () => {
    storeSavings(13_000_000)
    setStoredNetWorthHistory(HISTORY)

    render(<NetWorthHistoryCard />)

    expect(chip("6 tháng")).toHaveAttribute("aria-pressed", "true")
    expect(await chartedDays()).toBe(3)
    expect(changeLine()).toHaveTextContent(`Tăng ${formatMoney(3_000_000)} so với 01/06/2026`)
    expect(within(changeLine()).getByText(formatMoney(3_000_000))).toHaveClass("text-[var(--ob-color-income)]")
  })

  it("switches the time range with the chips", async () => {
    storeSavings(13_000_000)
    setStoredNetWorthHistory(HISTORY)
    render(<NetWorthHistoryCard />)

    fireEvent.click(chip("3 tháng"))
    expect(chip("3 tháng")).toHaveAttribute("aria-pressed", "true")
    expect(chip("6 tháng")).toHaveAttribute("aria-pressed", "false")
    expect(await chartedDays()).toBe(2)
    expect(changeLine()).toHaveTextContent(`Tăng ${formatMoney(1_000_000)} so với 01/08/2026`)

    fireEvent.click(chip("1 năm"))
    expect(await chartedDays()).toBe(4)
    expect(changeLine()).toHaveTextContent(`Tăng ${formatMoney(5_000_000)} so với 01/12/2025`)

    fireEvent.click(chip("Tất cả"))
    expect(await chartedDays()).toBe(5)
    expect(changeLine()).toHaveTextContent(`Tăng ${formatMoney(7_000_000)} so với 15/01/2025`)
  })

  it("shows a fall in dark red", async () => {
    storeSavings(9_000_000)
    setStoredNetWorthHistory(HISTORY)
    render(<NetWorthHistoryCard />)

    await chartedDays()
    expect(changeLine()).toHaveTextContent(`Giảm ${formatMoney(1_000_000)} so với 01/06/2026`)
    expect(within(changeLine()).getByText(formatMoney(1_000_000))).toHaveClass("text-[var(--ob-color-expense-strong)]")
  })

  it("says so when net worth is back where the range started", async () => {
    storeSavings(10_000_000)
    setStoredNetWorthHistory(HISTORY)
    render(<NetWorthHistoryCard />)

    await chartedDays()
    expect(changeLine()).toHaveTextContent("Không đổi so với 01/06/2026")
  })

  it("asks for a longer range when the chosen one holds fewer than two days", async () => {
    storeSavings(6_000_000)
    setStoredNetWorthHistory([day("2026-01-10", 5_000_000)])
    render(<NetWorthHistoryCard />)

    expect(
      screen.getByText("Trong 6 tháng gần đây chưa đủ 2 ngày có số liệu — chọn khoảng dài hơn để xem.")
    ).toBeInTheDocument()
    expect(screen.queryByTestId("apex-chart")).not.toBeInTheDocument()

    fireEvent.click(chip("1 năm"))
    expect(await chartedDays()).toBe(2)
    expect(changeLine()).toHaveTextContent(`Tăng ${formatMoney(1_000_000)} so với 10/01/2026`)
  })

  it("redraws today's point when the figures change while the card is open", async () => {
    storeSavings(13_000_000)
    setStoredNetWorthHistory(HISTORY)
    render(<NetWorthHistoryCard />)
    await chartedDays()

    act(() => {
      storeSavings(15_000_000)
      notifyDataChanged()
    })

    expect(changeLine()).toHaveTextContent(`Tăng ${formatMoney(5_000_000)} so với 01/06/2026`)
    expect(getStoredNetWorthHistory().at(-1)).toEqual(day("2026-09-25", 15_000_000))
  })

  it("hides the amount of the change while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    storeSavings(13_000_000)
    setStoredNetWorthHistory(HISTORY)

    render(
      <MoneyVisibilityProvider>
        <NetWorthHistoryCard />
      </MoneyVisibilityProvider>
    )

    await waitFor(() =>
      expect(changeLine()).toHaveTextContent(`Tăng ${formatMoney(3_000_000, true)} so với 01/06/2026`)
    )
    expect(changeLine()).not.toHaveTextContent(formatMoney(3_000_000))
  })
})
