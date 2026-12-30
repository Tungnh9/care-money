"use client"

import dynamic from "next/dynamic"

import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { formatDayKeyWithYear, formatShortDate } from "@/lib/date"
import { formatMoney } from "@/lib/format"
import type { NetWorthSnapshot } from "@/lib/net-worth/net-worth-history-storage"

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false })

// 1 đường duy nhất, màu cam hành động (--ob-cam-500, như --ob-color-action; tương phản 3:1 trở lên trên nền trắng) —
// không cần chú giải. ApexCharts tô đường bằng thuộc tính SVG nên cần mã màu thật, không dùng được var(--...).
const LINE_COLOR = "#f26311"
// Tới chừng này ngày thì chấm từng ngày có số: ngày không mở app thì không có chấm — đoạn thẳng nối qua đó chỉ nối 2
// ngày có số. Dày hơn thì các chấm dính thành vệt, chỉ hiện chấm ở ngày đang rê chuột.
const MARKER_MAX_POINTS = 31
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

interface NetWorthChartProps {
  // Các ngày cần vẽ (netWorthChartPoints), xếp theo ngày tăng dần — ít nhất 2 ngày.
  points: NetWorthSnapshot[]
}

function NetWorthChart({ points }: NetWorthChartProps) {
  const { hidden } = useMoneyVisibility()

  return (
    <Chart
      type="line"
      height={280}
      series={[{ name: "Tài sản ròng", data: points.map((p) => ({ x: timestampOf(p.date), y: p.net })) }]}
      options={{
        chart: { fontFamily: "inherit", toolbar: { show: false }, zoom: { enabled: false } },
        colors: [LINE_COLOR],
        stroke: { width: 2, curve: "straight" },
        markers: { size: points.length <= MARKER_MAX_POINTS ? 4 : 0, hover: { size: 5 } },
        dataLabels: { enabled: false },
        legend: { show: false },
        grid: { strokeDashArray: 4 },
        xaxis: {
          type: "datetime",
          labels: { formatter: (value, timestamp) => axisLabel(timestamp ?? Number(value)) },
          // Ô ngày nhỏ dưới trục khi rê chuột: tooltip chính đã ghi ngày đầy đủ.
          tooltip: { enabled: false },
        },
        // Ẩn số tiền: mọi nhãn trục và tooltip thành dấu chấm (formatMoney), như biểu đồ 6 tháng ở Chi tiêu — hình
        // đường vẫn hiện, không lộ số nào.
        yaxis: { labels: { formatter: (value: number) => formatMoney(value, hidden) } },
        tooltip: {
          x: { formatter: (value) => formatDayKeyWithYear(dayOf(Number(value))) },
          y: { formatter: (value: number) => formatMoney(value, hidden) },
        },
      }}
    />
  )
}

export { NetWorthChart }
