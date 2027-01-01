import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { render, waitFor } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { shiftDay } from "@/lib/date"
import { formatMoney } from "@/lib/format"
import type { MetalPriceSeries } from "@/lib/finance/metal-price-history"
import { MetalPriceChart } from "../../components/metal-price-chart"

interface ApexProps {
  type: string
  series: { name: string; data: { x: number; y: number }[] }[]
  options: {
    colors?: string[]
    stroke?: { width?: number; curve?: string; dashArray?: number[] }
    markers?: { size?: number[] }
    legend?: { show?: boolean; position?: string }
    xaxis?: { type?: string; labels?: { formatter?: (value: string | number, timestamp?: number) => string } }
    yaxis?: { title?: { text?: string }; labels?: { formatter?: (value: number) => string } }
    tooltip?: {
      shared?: boolean
      x?: { formatter?: (value: string | number) => string }
      y?: { formatter?: (value: number) => string }
    }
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

const SERIES: MetalPriceSeries[] = [
  {
    id: "s1",
    name: "SJC",
    slot: 0,
    points: [
      { day: "2025-12-01", price: 900_000 },
      { day: "2026-09-25", price: 950_000 },
    ],
  },
  { id: "s3", name: "DOJI", slot: 2, points: [{ day: "2026-09-25", price: 940_000 }] },
]

describe("MetalPriceChart", () => {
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
  // metal-price-history.test.ts (metalPriceChartSeries).
  it("draws one line per store, named after it, over a time axis", async () => {
    render(<MetalPriceChart series={SERIES} unit="phân" />)

    const props = await lastChartProps()
    expect(props.type).toBe("line")
    expect(props.series).toEqual([
      {
        name: "SJC",
        data: [
          { x: Date.UTC(2025, 11, 1), y: 900_000 },
          { x: Date.UTC(2026, 8, 25), y: 950_000 },
        ],
      },
      { name: "DOJI", data: [{ x: Date.UTC(2026, 8, 25), y: 940_000 }] },
    ])
    expect(props.options.xaxis?.type).toBe("datetime")
    expect(props.options.stroke).toMatchObject({ width: 2, curve: "straight" })
    expect(props.options.legend?.position).toBe("bottom")
    // Mỗi cửa hàng có ngày riêng: tooltip chỉ nói về điểm đang rê, không ghép các cửa hàng theo thứ tự điểm.
    expect(props.options.tooltip?.shared).toBe(false)
  })

  it("colours each line by the store's place in the list, and dashes a ninth store that reuses a colour", async () => {
    const stores = Array.from({ length: 9 }, (_, slot) => ({
      id: `s${slot}`,
      name: `Cửa hàng ${slot + 1}`,
      slot,
      points: [{ day: "2026-09-25", price: 900_000 + slot }],
    }))
    render(<MetalPriceChart series={[stores[2], stores[8]]} unit="phân" />)

    const { colors, stroke } = (await lastChartProps()).options
    expect(colors).toEqual(["#00b894", "#257de0"])
    expect(stroke?.dashArray).toEqual([0, 6])
  })

  it("dots every day of a store while its days are few — a store with one day is a dot — and only the hovered day when many", async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ day: shiftDay("2026-08-01", i), price: 900_000 + i }))
    render(
      <MetalPriceChart
        series={[
          { id: "s1", name: "SJC", slot: 0, points: many },
          { id: "s2", name: "PNJ", slot: 1, points: [{ day: "2026-09-09", price: 800_000 }] },
        ]}
        unit="phân"
      />
    )

    expect((await lastChartProps()).options.markers?.size).toEqual([0, 4])
  })

  it("labels the time axis with the day, adding the year only for another year", async () => {
    render(<MetalPriceChart series={SERIES} unit="phân" />)

    const format = (await lastChartProps()).options.xaxis?.labels?.formatter
    expect(format?.("", Date.UTC(2026, 7, 1))).toBe("01/08")
    expect(format?.("", Date.UTC(2025, 11, 1))).toBe("01/12/2025")
    // Khoảng chỉ vài ngày: ApexCharts chia vạch theo giờ — vạch giữa ngày để trống, không in lại cùng 1 ngày.
    expect(format?.("", Date.UTC(2026, 7, 1, 12))).toBe("")
  })

  it("gives prices in the metal's unit on the price axis and in the tooltip, with the full date", async () => {
    render(<MetalPriceChart series={SERIES} unit="phân" />)

    const { tooltip, yaxis } = (await lastChartProps()).options
    expect(yaxis?.title?.text).toBe("₫ / phân")
    expect(yaxis?.labels?.formatter?.(950_000)).toBe(formatMoney(950_000))
    expect(tooltip?.x?.formatter?.(Date.UTC(2026, 8, 25))).toBe("Thứ Sáu, 25/09/2026")
    expect(tooltip?.y?.formatter?.(950_000)).toBe(`${formatMoney(950_000)} / phân`)
  })

  it("uses lượng for silver", async () => {
    render(<MetalPriceChart series={SERIES} unit="lượng" />)

    const { tooltip, yaxis } = (await lastChartProps()).options
    expect(yaxis?.title?.text).toBe("₫ / lượng")
    expect(tooltip?.y?.formatter?.(2_000_000)).toBe(`${formatMoney(2_000_000)} / lượng`)
  })

  it("hides every amount on the axis and in the tooltip while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <MetalPriceChart series={SERIES} unit="phân" />
      </MoneyVisibilityProvider>
    )

    await waitFor(() =>
      expect(apex.calls.at(-1)?.options.yaxis?.labels?.formatter?.(950_000)).toBe(formatMoney(950_000, true))
    )
    const tooltipAmount = apex.calls.at(-1)?.options.tooltip?.y?.formatter?.(950_000)
    expect(tooltipAmount).toBe(`${formatMoney(950_000, true)} / phân`)
    expect(tooltipAmount).not.toMatch(/\d/)
  })
})
