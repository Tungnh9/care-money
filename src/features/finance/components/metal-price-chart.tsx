"use client"

import dynamic from "next/dynamic"

import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { formatDayKeyWithYear, formatShortDate } from "@/lib/date"
import { formatMoney } from "@/lib/format"
import type { MetalPriceSeries } from "@/lib/finance/metal-price-history"

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false })

// Màu đường theo vị trí của cửa hàng trong danh sách (MetalPriceSeries.slot), thứ tự cố định — cửa hàng giữ màu khi đổi
// khoảng thời gian. Bảng 8 màu đã kiểm độ tách màu cho người mù màu giữa 2 màu kề nhau; màu 2 là cam hành động
// (--ob-cam-500) như đường tài sản ròng. ApexCharts tô đường bằng thuộc tính SVG nên cần mã màu thật, không dùng được
// var(--...).
const LINE_COLORS = ["#257de0", "#f26311", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"]
// Từ cửa hàng thứ 9: dùng lại màu theo vòng nhưng nét đứt — 2 đường cùng màu vẫn phân biệt được trên hình.
const REUSED_COLOR_DASH = 6
// Tới chừng này ngày thì chấm từng ngày có giá: ngày không gõ giá thì không có chấm — đoạn thẳng nối qua đó chỉ nối 2
// ngày có giá. Dày hơn thì các chấm dính thành vệt, chỉ hiện chấm ở ngày đang rê chuột. Cửa hàng chỉ có 1 ngày luôn là
// 1 chấm (không có đoạn nào để vẽ).
const MARKER_MAX_POINTS = 31
// Chữ phụ (--ob-vo-500), như nhãn trục của biểu đồ 6 tháng ở Chi tiêu.
const AXIS_TITLE_COLOR = "#7a6455"
const DAY_MS = 24 * 60 * 60 * 1000

// Ngày ↔ mốc trên trục thời gian: nửa đêm UTC (Date.UTC), và ApexCharts đọc trục theo UTC (mặc định) — ngày không
// lệch theo múi giờ của máy (nửa đêm giờ Việt Nam là 17:00 hôm trước theo UTC).
function timestampOf(day: string): number {
  const [y, m, d] = day.split("-").map(Number)
  return Date.UTC(y, m - 1, d)
}

function dayOf(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10)
}

// Nhãn trục thời gian: "dd/mm", thêm năm khi khác năm nay (formatShortDate). ApexCharts tự chọn vạch chia; khoảng chỉ
// vài ngày thì nó chia cả theo giờ — vạch không rơi đúng nửa đêm thì để trống, không in lại cùng 1 ngày nhiều lần.
function axisLabel(timestamp: number): string {
  if (timestamp % DAY_MS !== 0) return ""
  const [y, m, d] = dayOf(timestamp).split("-").map(Number)
  return formatShortDate(new Date(y, m - 1, d))
}

interface MetalPriceChartProps {
  // Các đường cần vẽ (metalPriceChartSeries) — ít nhất 1 đường.
  series: MetalPriceSeries[]
  // Đơn vị giá của kim loại: "phân" (vàng) hay "lượng" (bạc).
  unit: string
}

// Biểu đồ "Giá theo ngày" ở tab Tích lũy vàng/bạc: mỗi cửa hàng 1 đường, trục ngày thật, giá theo đơn vị của kim loại.
function MetalPriceChart({ series, unit }: MetalPriceChartProps) {
  const { hidden } = useMoneyVisibility()

  return (
    <Chart
      type="line"
      height={280}
      series={series.map((store) => ({
        name: store.name,
        data: store.points.map((point) => ({ x: timestampOf(point.day), y: point.price })),
      }))}
      options={{
        chart: { fontFamily: "inherit", toolbar: { show: false }, zoom: { enabled: false } },
        colors: series.map((store) => LINE_COLORS[store.slot % LINE_COLORS.length]),
        stroke: {
          width: 2,
          curve: "straight",
          dashArray: series.map((store) => (store.slot < LINE_COLORS.length ? 0 : REUSED_COLOR_DASH)),
        },
        markers: {
          size: series.map((store) => (store.points.length <= MARKER_MAX_POINTS ? 4 : 0)),
          hover: { size: 5 },
        },
        dataLabels: { enabled: false },
        // 1 cửa hàng thì không có chú giải (tên hiện trong tooltip); từ 2 cửa hàng, chú giải ghi tên từng đường.
        legend: { position: "bottom", fontFamily: "inherit" },
        grid: { strokeDashArray: 4 },
        xaxis: {
          type: "datetime",
          labels: { formatter: (value, timestamp) => axisLabel(timestamp ?? Number(value)) },
          // Ô ngày nhỏ dưới trục khi rê chuột: tooltip chính đã ghi ngày đầy đủ.
          tooltip: { enabled: false },
        },
        // Ẩn số tiền: mọi nhãn trục và tooltip thành dấu chấm (formatMoney), như biểu đồ 6 tháng ở Chi tiêu — hình
        // đường vẫn hiện, không lộ số nào. Tên trục chỉ ghi đơn vị, không có số.
        yaxis: {
          title: { text: `₫ / ${unit}`, style: { color: AXIS_TITLE_COLOR, fontWeight: 600 } },
          labels: { formatter: (value: number) => formatMoney(value, hidden) },
        },
        // Mỗi cửa hàng gõ giá vào những ngày khác nhau: tooltip gộp (shared) ghép các đường theo thứ tự điểm chứ không
        // theo ngày, nên chỉ nói về điểm gần chuột nhất.
        tooltip: {
          shared: false,
          intersect: false,
          x: { formatter: (value) => formatDayKeyWithYear(dayOf(Number(value))) },
          y: { formatter: (value: number) => `${formatMoney(value, hidden)} / ${unit}` },
        },
      }}
    />
  )
}

export { MetalPriceChart }
