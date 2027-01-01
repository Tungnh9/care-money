import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"

import type { MetalStore } from "@/lib/finance/types"
import { GOLD_METAL, SILVER_METAL } from "../../metal-config"
import { MetalPriceHistoryCard } from "../../components/metal-price-history-card"

interface ApexProps {
  series: { name: string; data: { x: number; y: number }[] }[]
  options: { yaxis?: { title?: { text?: string } } }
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

// Hôm nay là 25/09/2026. SJC có giá từ tháng 1 (ngoài 6 tháng gần đây) và tháng 8, chưa gõ giá hôm nay.
const SJC: MetalStore = {
  id: "s1",
  name: "SJC",
  price: "950.000",
  history: [
    { day: "2026-01-10", price: 900_000 },
    { day: "2026-08-01", price: 940_000 },
  ],
}

// Các ngày trên biểu đồ ở lần vẽ gần nhất, theo từng cửa hàng (biểu đồ nạp qua next/dynamic nên chờ nó hiện).
async function chartedDays(): Promise<Record<string, string[]>> {
  await screen.findByTestId("apex-chart")
  const { series } = apex.calls.at(-1) as ApexProps
  return Object.fromEntries(
    series.map((store) => [store.name, store.data.map((point) => new Date(point.x).toISOString().slice(0, 10))])
  )
}

function chip(name: string): HTMLElement {
  return screen.getByRole("button", { name })
}

describe("MetalPriceHistoryCard", () => {
  beforeEach(() => {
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

  it("explains how the card fills up while no store has a price yet, without chips or chart", () => {
    const { rerender } = render(<MetalPriceHistoryCard metal={GOLD_METAL} stores={[]} />)

    expect(screen.getByText("Giá theo ngày")).toBeInTheDocument()
    expect(screen.getByText("Chưa có giá nào để vẽ biểu đồ")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Mỗi ngày bạn nhập giá vàng cho 1 cửa hàng ở thẻ Giá thị trường hôm nay, app ghi lại giá của ngày đó. Đường giá của từng cửa hàng sẽ hiện ở đây."
      )
    ).toBeInTheDocument()

    rerender(<MetalPriceHistoryCard metal={GOLD_METAL} stores={[{ id: "s1", name: "SJC", price: "" }]} />)
    expect(screen.getByText("Chưa có giá nào để vẽ biểu đồ")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "6 tháng" })).not.toBeInTheDocument()
    expect(screen.queryByTestId("apex-chart")).not.toBeInTheDocument()
  })

  it("shows a store that has no history yet as a single point — today's current price", async () => {
    render(<MetalPriceHistoryCard metal={GOLD_METAL} stores={[{ id: "s1", name: "SJC", price: "950.000" }]} />)

    expect(await chartedDays()).toEqual({ SJC: ["2026-09-25"] })
    expect((apex.calls.at(-1) as ApexProps).series[0].data[0].y).toBe(950_000)
  })

  it("draws the last 6 months at first, and switches the time range with the chips", async () => {
    render(<MetalPriceHistoryCard metal={GOLD_METAL} stores={[SJC]} />)

    expect(chip("6 tháng")).toHaveAttribute("aria-pressed", "true")
    expect(await chartedDays()).toEqual({ SJC: ["2026-08-01", "2026-09-25"] })

    fireEvent.click(chip("Tất cả"))
    expect(chip("Tất cả")).toHaveAttribute("aria-pressed", "true")
    expect(chip("6 tháng")).toHaveAttribute("aria-pressed", "false")
    expect(await chartedDays()).toEqual({ SJC: ["2026-01-10", "2026-08-01", "2026-09-25"] })

    fireEvent.click(chip("1 năm"))
    expect(await chartedDays()).toEqual({ SJC: ["2026-01-10", "2026-08-01", "2026-09-25"] })

    fireEvent.click(chip("3 tháng"))
    expect(await chartedDays()).toEqual({ SJC: ["2026-08-01", "2026-09-25"] })
  })

  it("draws one line per store that has a price, in the store order", async () => {
    render(
      <MetalPriceHistoryCard
        metal={GOLD_METAL}
        stores={[SJC, { id: "s2", name: "PNJ", price: "" }, { id: "s3", name: "DOJI", price: "930.000" }]}
      />
    )

    expect(await chartedDays()).toEqual({ SJC: ["2026-08-01", "2026-09-25"], DOJI: ["2026-09-25"] })
  })

  it("says when the chosen range has no price yet and points to a longer one", async () => {
    const old: MetalStore = { id: "s1", name: "SJC", price: "", history: [{ day: "2026-01-10", price: 900_000 }] }
    render(<MetalPriceHistoryCard metal={GOLD_METAL} stores={[old]} />)

    expect(screen.getByText("Trong 6 tháng gần đây chưa có giá nào — chọn khoảng dài hơn để xem.")).toBeInTheDocument()
    expect(screen.queryByTestId("apex-chart")).not.toBeInTheDocument()

    fireEvent.click(chip("1 năm"))
    expect(await chartedDays()).toEqual({ SJC: ["2026-01-10"] })
  })

  it("prices silver per lượng", async () => {
    render(<MetalPriceHistoryCard metal={SILVER_METAL} stores={[{ id: "b1", name: "Phú Quý", price: "2.000.000" }]} />)

    await screen.findByTestId("apex-chart")
    expect((apex.calls.at(-1) as ApexProps).options.yaxis?.title?.text).toBe("₫ / lượng")
    expect(screen.getByText(/Mỗi ngày 1 điểm cho mỗi cửa hàng/)).toHaveTextContent(
      "Mỗi ngày 1 điểm cho mỗi cửa hàng: giá bạc cuối cùng bạn nhập trong ngày."
    )
  })
})
