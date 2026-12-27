import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { render, screen } from "@testing-library/react"

import { MIN_LABEL_GAP, TagBreakdownChart } from "../../components/tag-breakdown-chart"
import { formatMoney } from "@/lib/format"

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

describe("TagBreakdownChart", () => {
  beforeEach(() => {
    stubChartMeasurement()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("shows an empty-state message instead of an empty chart when there is no data", () => {
    render(<TagBreakdownChart data={[]} />)

    expect(screen.getByText(/Chưa có khoản chi nào/)).toBeInTheDocument()
  })

  it("renders without throwing and reflects each tag's label and percentage on the ring", () => {
    render(
      <TagBreakdownChart
        data={[
          { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8", total: 100_000 },
          { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF", total: 50_000 },
        ]}
      />
    )

    expect(screen.getByText("Tiền trọ")).toBeInTheDocument()
    expect(screen.getByText("Mua sắm")).toBeInTheDocument()
    expect(screen.getByText("67%")).toBeInTheDocument()
    expect(screen.getByText("33%")).toBeInTheDocument()
  })

  it("shows the total spent amount in the center of the donut", () => {
    render(
      <TagBreakdownChart
        data={[
          { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8", total: 100_000 },
          { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF", total: 50_000 },
        ]}
      />
    )

    expect(screen.getByText("Tổng chi")).toBeInTheDocument()
    expect(screen.getByText(formatMoney(150_000))).toBeInTheDocument()
  })

  it("shrinks the center total's font size for a long formatted amount so it doesn't overflow the donut hole", () => {
    render(<TagBreakdownChart data={[{ label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8", total: 135_456_000 }]} />)

    const total = screen.getByText(formatMoney(135_456_000))
    const smallTotal = 17
    expect(Number(getComputedStyle(total).fontSize.replace("px", ""))).toBeLessThan(smallTotal)
  })

  it("colors each ring badge from the curated chart palette, not the tag's own pale tint", () => {
    render(<TagBreakdownChart data={[{ label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8", total: 100_000 }]} />)

    const badge = document.querySelector('[data-testid="tag-badge"]')
    expect(badge).not.toBeNull()
    expect(badge).not.toHaveAttribute("fill", "#FFF0B8")
  })

  it("colours each tag from the given colour map, so it matches the other tag chart", () => {
    render(
      <TagBreakdownChart
        data={[
          { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8", total: 100_000 },
          { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF", total: 50_000 },
        ]}
        colors={
          new Map([
            ["Tiền trọ", "#22B8CF"],
            ["Mua sắm", "#FCC419"],
          ])
        }
      />
    )

    const badges = Array.from(document.querySelectorAll('[data-testid="tag-badge"]'))
    expect(badges.map((badge) => badge.getAttribute("fill"))).toEqual(["#22B8CF", "#FCC419"])
  })

  describe("nhãn quanh vòng không chồng nhau", () => {
    function entry(label: string, total: number) {
      return { label, emoji: "🏷️", tint: "#FFF0B8", total }
    }

    // Tên trên từng chú thích, theo thứ tự quanh vòng (chiều kim đồng hồ từ đỉnh).
    function calloutNames(): string[] {
      return Array.from(document.querySelectorAll("[data-callout]")).map((g) => g.getAttribute("data-callout") ?? "")
    }

    // Góc (radian, 0 = đỉnh, theo chiều kim đồng hồ) của từng huy hiệu, theo thứ tự quanh vòng.
    function badgeAngles(): number[] {
      const svg = document.querySelector("svg[data-callouts]") as SVGSVGElement
      const centerX = Number(svg.getAttribute("width")) / 2
      const centerY = Number(svg.getAttribute("height")) / 2
      return Array.from(document.querySelectorAll("[data-callout] circle")).map((circle) => {
        const angle = Math.atan2(
          Number(circle.getAttribute("cx")) - centerX,
          centerY - Number(circle.getAttribute("cy"))
        )
        return angle < 0 ? angle + 2 * Math.PI : angle
      })
    }

    function smallestGap(angles: number[]): number {
      const sorted = [...angles].sort((a, b) => a - b)
      return Math.min(
        ...sorted.map((a, i) => (i === 0 ? sorted[0] + 2 * Math.PI : a) - sorted[i === 0 ? sorted.length - 1 : i - 1])
      )
    }

    it("orders the ring from the largest tag to the smallest, whatever order the data comes in", () => {
      render(
        <TagBreakdownChart data={[entry("Cà phê", 50_000), entry("Tiền trọ", 900_000), entry("Mua sắm", 300_000)]} />
      )

      expect(calloutNames()).toEqual(["Tiền trọ", "Mua sắm", "Cà phê"])
    })

    it("names at most 6 tags of at least 3% and groups the rest into one Khác callout with their combined share", () => {
      // Tháng 12 của dữ liệu mẫu: 11 nhãn, vòng tròn chỉ đủ chỗ cho khoảng 10 chú thích.
      render(
        <TagBreakdownChart
          data={[
            entry("Cà phê", 84_000),
            entry("Ăn uống", 195_000),
            entry("Xăng xe", 80_000),
            entry("Tiền trọ", 4_500_000),
            entry("Mua sắm", 850_000),
            entry("Hẹn hò", 620_000),
            entry("Trả nợ thẻ", 1_500_000),
            entry("Sức khoẻ", 350_000),
            entry("Quà tặng", 900_000),
            entry("Giải trí", 180_000),
            entry("Không gắn thẻ", 120_000),
          ]}
        />
      )

      expect(calloutNames()).toEqual(["Tiền trọ", "Trả nợ thẻ", "Quà tặng", "Mua sắm", "Hẹn hò", "Sức khoẻ", "Khác"])
      // Ăn uống + Giải trí + Không gắn thẻ + Cà phê + Xăng xe = 659.000 / 9.379.000 ≈ 7%.
      const other = document.querySelector('[data-callout="Khác"]') as SVGGElement
      expect(other).toHaveTextContent("7%")
      expect(screen.queryByText("Cà phê")).not.toBeInTheDocument()
      expect(screen.getAllByTestId("tag-badge")).toHaveLength(6)
    })

    it("names a single small leftover tag instead of making a Khác of one", () => {
      render(
        <TagBreakdownChart
          data={[
            entry("A", 300_000),
            entry("B", 250_000),
            entry("C", 200_000),
            entry("D", 150_000),
            entry("E", 60_000),
            entry("F", 40_000),
            entry("G", 10_000),
          ]}
        />
      )

      expect(calloutNames()).toEqual(["A", "B", "C", "D", "E", "F", "G"])
      expect(document.querySelector('[data-callout="Khác"]')).toBeNull()
    })

    it("keeps every pair of neighbouring labels apart, even after spreading a crowded group", () => {
      // D, E, F dồn sát nhau gần đỉnh vòng; giãn cả cụm ra thì D bị đẩy sát vào C (cách cũ chỉ giãn 1 lượt nên D đè lên C).
      render(
        <TagBreakdownChart
          data={[
            entry("A", 400_000),
            entry("B", 300_000),
            entry("C", 200_000),
            entry("D", 40_000),
            entry("E", 35_000),
            entry("F", 25_000),
          ]}
        />
      )

      expect(calloutNames()).toEqual(["A", "B", "C", "D", "E", "F"])
      expect(smallestGap(badgeAngles())).toBeGreaterThanOrEqual(MIN_LABEL_GAP - 1e-6)
    })

    it("keeps the text of two labels apart near the top of the ring, where they sit side by side", () => {
      // 8% và 7% ở cuối vòng nằm gần đỉnh: cách nhau đủ MIN_LABEL_GAP mà chữ "Không gắn thẻ" vẫn chĩa vào "Cà phê".
      render(
        <TagBreakdownChart
          data={[
            entry("Tiền trọ", 40),
            entry("Ăn uống", 20),
            entry("Mua sắm", 15),
            entry("Xăng xe", 10),
            entry("Cà phê", 8),
            entry("Không gắn thẻ", 7),
          ]}
        />
      )

      // Khung của huy hiệu và của khối chữ 2 dòng; bề ngang chữ ước theo số ký tự (~0,62em dòng % cỡ 13, ~0,58em dòng
      // tên cỡ 11), cao từ trên dòng % tới dưới dòng tên.
      const blocks = Array.from(document.querySelectorAll("[data-callout]")).map((g) => {
        const circle = g.querySelector("circle") as SVGCircleElement
        const [, percent, name] = Array.from(g.querySelectorAll("text"))
        const cx = Number(circle.getAttribute("cx"))
        const cy = Number(circle.getAttribute("cy"))
        const textX = Number(percent.getAttribute("x"))
        const width = Math.max(
          (percent.textContent ?? "").length * 13 * 0.62,
          (name.textContent ?? "").length * 11 * 0.58
        )
        const left = percent.getAttribute("text-anchor") === "start" ? textX : textX - width
        return [
          { x1: cx - 11, x2: cx + 11, y1: cy - 11, y2: cy + 11 },
          { x1: left, x2: left + width, y1: cy - 17, y2: cy + 13 },
        ]
      })
      const clash = (a: (typeof blocks)[number], b: (typeof blocks)[number]) =>
        a.some((p) => b.some((q) => p.x1 < q.x2 && q.x1 < p.x2 && p.y1 < q.y2 && q.y1 < p.y2))

      for (let i = 0; i < blocks.length; i++) {
        for (let j = i + 1; j < blocks.length; j++) {
          expect(clash(blocks[i], blocks[j]), `${calloutNames()[i]} ↔ ${calloutNames()[j]}`).toBe(false)
        }
      }
    })
  })
})
