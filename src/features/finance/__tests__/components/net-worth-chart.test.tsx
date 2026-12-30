import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { render, waitFor } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { shiftDay } from "@/lib/date"
import { formatMoney } from "@/lib/format"
import type { NetWorthSnapshot } from "@/lib/net-worth/net-worth-history-storage"
import { NetWorthChart } from "../../components/net-worth-chart"

interface ApexProps {
  type: string
  series: { name: string; data: { x: number; y: number }[] }[]
  options: {
    colors?: string[]
    stroke?: { width?: number; curve?: string }
    markers?: { size?: number }
    legend?: { show?: boolean }
    xaxis?: { type?: string; labels?: { formatter?: (value: string | number, timestamp?: number) => string } }
    yaxis?: { labels?: { formatter?: (value: number) => string } }
    tooltip?: { x?: { formatter?: (value: string | number) => string }; y?: { formatter?: (value: number) => string } }
  }
}

const apex = vi.hoisted(() => ({ calls: [] as ApexProps[] }))
vi.mock("react-apexcharts", () => ({
  default: (props: ApexProps) => {
    apex.calls.push(props)
    return null
  },
}))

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

// Props lần vẽ gần nhất — ApexCharts được nạp qua next/dynamic nên chờ nó vẽ xong mới đọc.
async function lastChartProps(): Promise<ApexProps> {
  await waitFor(() => expect(apex.calls.length).toBeGreaterThan(0))
  return apex.calls.at(-1) as ApexProps
}

const POINTS: NetWorthSnapshot[] = [
  { date: "2025-12-01", net: 8_000_000, savingsTotal: 8_000_000 },
  { date: "2026-08-01", net: 12_000_000, savingsTotal: 10_000_000 },
  { date: "2026-09-25", net: 13_000_000, savingsTotal: 13_000_000 },
]

describe("NetWorthChart", () => {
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

  // jsdom không vẽ được ApexCharts thật — các test đọc props chart nhận được; việc chọn điểm đã test ở
  // net-worth-history-calculations.test.ts (netWorthChartPoints).
  it("draws one orange line of net worth over a time axis, without a legend", async () => {
    render(<NetWorthChart points={POINTS} />)

    const props = await lastChartProps()
    expect(props.type).toBe("line")
    expect(props.series).toEqual([
      {
        name: "Tài sản ròng",
        data: [
          { x: Date.UTC(2025, 11, 1), y: 8_000_000 },
          { x: Date.UTC(2026, 7, 1), y: 12_000_000 },
          { x: Date.UTC(2026, 8, 25), y: 13_000_000 },
        ],
      },
    ])
    expect(props.options.xaxis?.type).toBe("datetime")
    expect(props.options.colors).toEqual(["#f26311"])
    expect(props.options.stroke).toEqual({ width: 2, curve: "straight" })
    expect(props.options.legend?.show).toBe(false)
  })

  it("dots every recorded day while the days are few, and only the hovered day when they are many", async () => {
    const { unmount } = render(<NetWorthChart points={POINTS} />)
    expect((await lastChartProps()).options.markers?.size).toBe(4)
    unmount()

    apex.calls.length = 0
    const many = Array.from({ length: 40 }, (_, i) => ({ date: shiftDay("2026-08-01", i), net: i, savingsTotal: i }))
    render(<NetWorthChart points={many} />)
    expect((await lastChartProps()).options.markers?.size).toBe(0)
  })

  it("labels the time axis with the day, adding the year only for another year", async () => {
    render(<NetWorthChart points={POINTS} />)

    const format = (await lastChartProps()).options.xaxis?.labels?.formatter
    expect(format?.("", Date.UTC(2026, 7, 1))).toBe("01/08")
    expect(format?.("", Date.UTC(2025, 11, 1))).toBe("01/12/2025")
    // Khoảng chỉ vài ngày: ApexCharts chia vạch theo giờ — vạch giữa ngày để trống, không in lại cùng 1 ngày.
    expect(format?.("", Date.UTC(2026, 7, 1, 12))).toBe("")
  })

  it("shows the full date and the amount of a day in the tooltip, and amounts on the money axis", async () => {
    render(<NetWorthChart points={POINTS} />)

    const { tooltip, yaxis } = (await lastChartProps()).options
    expect(tooltip?.x?.formatter?.(Date.UTC(2026, 8, 25))).toBe("Thứ Sáu, 25/09/2026")
    expect(tooltip?.y?.formatter?.(13_000_000)).toBe(formatMoney(13_000_000))
    expect(yaxis?.labels?.formatter?.(12_000_000)).toBe(formatMoney(12_000_000))
  })

  it("hides every amount on the axis and in the tooltip while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <NetWorthChart points={POINTS} />
      </MoneyVisibilityProvider>
    )

    await waitFor(() =>
      expect(apex.calls.at(-1)?.options.yaxis?.labels?.formatter?.(12_000_000)).toBe(formatMoney(12_000_000, true))
    )
    expect(apex.calls.at(-1)?.options.tooltip?.y?.formatter?.(13_000_000)).toBe(formatMoney(13_000_000, true))
  })
})
