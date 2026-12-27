"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"

import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import { CHART_PALETTE, type TagBreakdownEntry } from "@/lib/budget/budget-calculations"

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false })

interface TagBreakdownChartProps {
  data: TagBreakdownEntry[]
  // Màu theo nhãn (tagChartColors) — BudgetView truyền chung 1 bảng cho cả 2 chart nhãn để cùng 1
  // nhãn cùng 1 màu. Không truyền (hoặc thiếu nhãn) thì tô theo thứ tự như trước.
  colors?: Map<string, string>
}

const CHART_HEIGHT = 300
const CENTER_Y = CHART_HEIGHT / 2
// ApexCharts không expose bán kính/tâm vòng đã vẽ qua prop/API nào (khác recharts, label
// renderer nhận thẳng cx/cy/outerRadius chính xác) — đo bằng getBoundingClientRect() trên
// .apexcharts-pie-area thật rồi chỉnh tay. Đo với nhiều bề rộng khung khác nhau (300 và 460, cùng
// height 300) cho kết quả outerRadius giống hệt nhau và tâm luôn đúng bằng (width/2, height/2) —
// nghĩa là ApexCharts luôn vẽ vòng tròn theo chiều THẤP hơn của khung rồi canh giữa, không co giãn
// theo chiều rộng. Vì vậy chỉ cần đo 1 lần ở chiều cao cố định 300; tâm X mới cần đo theo bề rộng
// thật (đo bằng ResizeObserver, xem useMeasuredWidth).
const CUSTOM_SCALE = 0.5
const OUTER_R = 70
// Tỉ lệ lỗ giữa/bán kính ngoài (plotOptions.pie.donut.size) — dùng chung hằng số này cho cả cấu
// hình chart lẫn công thức tính cỡ chữ, tránh 2 nơi lệch nhau như lần trước.
const DONUT_SIZE_RATIO = 0.8
const HOLE_DIAMETER = OUTER_R * DONUT_SIZE_RATIO * 2

function useMeasuredWidth(fallback: number) {
  // Callback ref (không phải useRef thường) vì data có thể rỗng ở lần render đầu (trước khi
  // useBudget hydrate xong từ localStorage) — component early-return, div chưa mount lúc đó.
  // useEffect(fn, []) chỉ chạy 1 lần sau lần commit đầu tiên nên sẽ mãi mãi thấy ref null nếu dùng
  // useRef thường; callback ref re-fire đúng lúc div thật sự mount ở lần render sau.
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(fallback)

  useEffect(() => {
    if (!node) return
    const observer = new ResizeObserver((entries) => {
      const measured = entries[0]?.contentRect.width
      if (measured) setWidth(measured)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])

  return [setNode, width] as const
}

interface CalloutItem {
  key: string
  label: string
  emoji: string
  fraction: number
  mid: number
  color: string
  // Chú thích "Khác" gom các lát nhỏ — không phải 1 nhãn thật.
  other: boolean
}

// Vòng tròn chỉ đủ chỗ cho khoảng 2π / MIN_LABEL_GAP ≈ 10 chú thích — tháng dùng 11 nhãn là chú thích đè lên nhau. Chỉ
// ghi tên tối đa MAX_NAMED_CALLOUTS lát lớn nhất, mỗi lát từ MIN_NAMED_FRACTION trở lên; các lát còn lại (đã xếp lớn
// trước nên dồn liền nhau ở cuối vòng) gom thành 1 chú thích "Khác" với % cộng lại. Vòng màu vẫn vẽ đủ từng lát, rê
// chuột vào lát vẫn hiện tên + số tiền (tooltip ApexCharts), thẻ "Tổng hợp chi tiêu tháng" vẫn liệt kê đủ.
const MAX_NAMED_CALLOUTS = 6
const MIN_NAMED_FRACTION = 0.03
const OTHER_LABEL = "Khác"
const OTHER_COLOR = "var(--ob-color-text-subtle)"

// `entries` đã xếp lớn trước, `colors` cùng thứ tự.
function buildCallouts(entries: TagBreakdownEntry[], colors: string[], total: number): CalloutItem[] {
  const slices = entries.map((entry, i) => ({
    entry,
    color: colors[i],
    fraction: entry.total / total,
    start: entries.slice(0, i).reduce((sum, e) => sum + e.total, 0) / total,
  }))
  const firstUnnamed = slices.findIndex((s, i) => i >= MAX_NAMED_CALLOUTS || s.fraction < MIN_NAMED_FRACTION)
  const cut = firstUnnamed === -1 ? slices.length : firstUnnamed
  // Chỉ dư đúng 1 lát thì ghi luôn tên nó: "Khác" của 1 nhãn chỉ giấu tên mà không bớt được chú thích nào.
  const namedCount = slices.length - cut === 1 ? slices.length : cut
  const named: CalloutItem[] = slices.slice(0, namedCount).map((s) => ({
    key: s.entry.label,
    label: s.entry.label,
    emoji: s.entry.emoji,
    fraction: s.fraction,
    mid: s.start + s.fraction / 2,
    color: s.color,
    other: false,
  }))
  const rest = slices.slice(namedCount)
  if (!rest.length) return named
  const restFraction = rest.reduce((sum, s) => sum + s.fraction, 0)
  return [
    ...named,
    {
      // Key riêng, không trùng nhãn thật nào kể cả 1 nhãn người dùng tự đặt tên "Khác".
      key: "__other__",
      label: OTHER_LABEL,
      emoji: "⋯",
      fraction: restFraction,
      mid: rest[0].start + restFraction / 2,
      color: OTHER_COLOR,
      other: true,
    },
  ]
}

// Lỗ giữa donut có đường kính cố định (HOLE_DIAMETER) trong khi số tiền dài ngắn tuỳ ý (chi tiêu
// có thể lên chục/trăm triệu, thậm chí tỷ) — cỡ chữ cố định sẽ tràn ra khỏi lỗ, đè lên vòng màu
// khi số đủ dài. Lần đầu thử ghim cỡ chữ theo vài mốc độ dài đo tay bằng screenshot — quá mong
// manh: chỉ cách biên tràn vài px, một font-rendering khác (máy khác/trình duyệt khác) là tràn
// ngay dù đúng số ký tự đã đo. Thay bằng công thức tính theo bề rộng lỗ thật + tỉ lệ bề ngang mỗi
// ký tự của font --ob-font-num (JetBrains Mono, đo thực nghiệm ~0.588em/ký tự, làm tròn lên
// 0.6 và chỉ dùng 80% đường kính lỗ) để luôn có biên an toàn thay vì áp sát ranh giới.
const CHAR_WIDTH_EM = 0.6
const HOLE_SAFETY = 0.8
const MAX_TOTAL_FONT = 17
const MIN_TOTAL_FONT = 8

function totalFontSize(formatted: string) {
  const availableWidth = HOLE_DIAMETER * HOLE_SAFETY
  const bySpace = Math.floor(availableWidth / (formatted.length * CHAR_WIDTH_EM))
  return Math.max(MIN_TOTAL_FONT, Math.min(MAX_TOTAL_FONT, bySpace))
}

function pointAtAngle(centerX: number, angle: number, radius: number) {
  return { x: centerX + radius * Math.sin(angle), y: CENTER_Y - radius * Math.cos(angle) }
}

// Đặt nhãn đúng góc thật của mỗi lát khiến các lát nhỏ nằm cạnh nhau (vd 2% cạnh 8%) có nhãn
// đè lên nhau — nhất là quanh khu vực nhiều lát nhỏ dồn cục.
const MIN_LABEL_GAP = 0.6 // radian (~34°) — khoảng cách tối thiểu giữa 2 nhãn liền kề, ở bất kỳ đâu trên vòng
const MAX_DECLUTTER_PASSES = 400
const DECLUTTER_STEP = 0.01 // radian — mỗi lượt đẩy 2 nhãn còn đè chữ ra thêm chừng này
const ANGLE_EPSILON = 1e-9

// Vị trí huy hiệu và chữ của 1 chú thích, so với tâm vòng — dùng chung cho lúc vẽ và lúc kiểm tra 2 chú thích có đè nhau.
const LABEL_RADIUS = OUTER_R + 24
const BADGE_RADIUS = 11
const TEXT_OFFSET = 14
const PERCENT_FONT = 13
const NAME_FONT = 11
// Khối chữ 2 dòng (% ở baseline −6, tên ở baseline +9 so với tâm huy hiệu) chiếm từ ~17px trên tới ~13px dưới tâm.
const TEXT_TOP = -17
const TEXT_BOTTOM = 13

interface Box {
  x1: number
  x2: number
  y1: number
  y2: number
}

// Lúc render chưa đo được chữ thật — ước lượng bề ngang theo số ký tự, rộng tay (~0,62em/ký tự cho dòng % đậm, ~0,58em
// cho dòng tên) để ước sai về phía thừa chỗ.
function calloutTextWidth(percent: string, name: string): number {
  return Math.max(percent.length * PERCENT_FONT * 0.62, name.length * NAME_FONT * 0.58)
}

// Chữ nằm bên phải huy hiệu khi huy hiệu ở nửa phải vòng, bên trái khi ở nửa trái — như lúc vẽ.
function calloutBoxes(angle: number, textWidth: number): Box[] {
  const x = LABEL_RADIUS * Math.sin(angle)
  const y = -LABEL_RADIUS * Math.cos(angle)
  const textX = x >= 0 ? x + TEXT_OFFSET : x - TEXT_OFFSET - textWidth
  return [
    { x1: x - BADGE_RADIUS, x2: x + BADGE_RADIUS, y1: y - BADGE_RADIUS, y2: y + BADGE_RADIUS },
    { x1: textX, x2: textX + textWidth, y1: y + TEXT_TOP, y2: y + TEXT_BOTTOM },
  ]
}

function calloutsClash(a: Box[], b: Box[]): boolean {
  return a.some((p) => b.some((q) => p.x1 < q.x2 && q.x1 < p.x2 && p.y1 < q.y2 && q.y1 < p.y2))
}

// Giãn nhãn cho mọi cặp liền kề, tính cả cặp nối qua đỉnh vòng (nhãn cuối với nhãn đầu): cặp nào gần hơn MIN_LABEL_GAP,
// hay còn đè chữ lên nhau, thì đẩy 2 nhãn ra 2 phía bằng nhau, rồi lặp lại tới khi không còn cặp nào vướng. Khoảng góc
// thôi chưa đủ: ở đỉnh và đáy vòng 2 nhãn đứng ngang hàng, chữ của nhãn này chĩa thẳng vào nhãn kia, nên cần xa hơn hẳn
// so với 2 bên hông (ở đó nhãn xếp chồng theo chiều dọc). Chỉ giãn 1 lượt (cách cũ: gom cụm rồi rải đều) thì nhãn ngoài
// cùng của cụm có thể bị đẩy sát vào nhãn kế bên mà không ai sửa lại. Tối đa MAX_NAMED_CALLOUTS + 1 = 7 nhãn nên vòng
// luôn đủ chỗ; MAX_DECLUTTER_PASSES chỉ để chắc chắn vòng lặp dừng.
function declutterAngles(trueAngles: number[], textWidths: number[]): number[] {
  const result = [...trueAngles]
  const count = result.length
  if (count < 2) return result
  for (let pass = 0; pass < MAX_DECLUTTER_PASSES; pass++) {
    let moved = false
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count
      const gap = result[next] - result[i] + (next === 0 ? 2 * Math.PI : 0)
      const short = MIN_LABEL_GAP - gap
      if (
        short > ANGLE_EPSILON ||
        calloutsClash(calloutBoxes(result[i], textWidths[i]), calloutBoxes(result[next], textWidths[next]))
      ) {
        const push = Math.max(short, DECLUTTER_STEP) / 2
        result[i] -= push
        result[next] += push
        moved = true
      }
    }
    if (!moved) break
  }
  return result
}

interface RingCalloutsProps {
  items: CalloutItem[]
  width: number
  centerX: number
}

// Callout kiểu "icon badge + đường nối + %/tên" quanh vòng — ApexCharts không có label renderer
// nhận toạ độ từng lát như recharts, phải tự tính góc giữa mỗi lát từ % cộng dồn rồi overlay 1
// lớp SVG riêng đè lên chart. % cộng dồn (mid) được tính sẵn trong TagBreakdownChart bằng
// slice/reduce thuần (không dùng biến let cộng dồn qua từng vòng lặp) vì eslint's
// react-hooks/immutability rule chặn reassign biến trong lúc render.
function RingCallouts({ items, width, centerX }: RingCalloutsProps) {
  const trueAngles = items.map((item) => item.mid * 2 * Math.PI)
  const percents = items.map((item) => `${Math.round(item.fraction * 100)}%`)
  const labelAngles = declutterAngles(
    trueAngles,
    items.map((item, i) => calloutTextWidth(percents[i], item.label))
  )

  return (
    <svg
      data-callouts
      width={width}
      height={CHART_HEIGHT}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      {items.map(({ key, label, emoji, color, other }, i) => {
        // Đường nối luôn bám góc THẬT của lát (trỏ đúng vị trí trên vòng); chỉ vị trí nhãn dùng
        // góc đã dời (labelAngle) để tránh chồng lên nhãn bên cạnh.
        const lineStart = pointAtAngle(centerX, trueAngles[i], OUTER_R + 4)
        const badge = pointAtAngle(centerX, labelAngles[i], LABEL_RADIUS)
        const isRight = badge.x >= centerX
        const textX = badge.x + (isRight ? TEXT_OFFSET : -TEXT_OFFSET)

        return (
          <g key={key} data-callout={label}>
            <path
              d={`M${lineStart.x},${lineStart.y} L${badge.x},${badge.y}`}
              stroke={color}
              strokeWidth={1.5}
              fill="none"
            />
            <circle
              data-testid={other ? "tag-badge-other" : "tag-badge"}
              cx={badge.x}
              cy={badge.y}
              r={BADGE_RADIUS}
              fill={color}
            />
            {/* "⋯" của chú thích Khác là chữ, không phải emoji có màu sẵn — tô sáng để nổi trên huy hiệu xám. */}
            <text
              x={badge.x}
              y={badge.y}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={12}
              fontWeight={other ? 700 : undefined}
              fill={other ? "var(--ob-color-surface)" : undefined}
            >
              {emoji}
            </text>
            <text
              x={textX}
              y={badge.y - 6}
              textAnchor={isRight ? "start" : "end"}
              fontSize={PERCENT_FONT}
              fontWeight={700}
              fill={color}
            >
              {percents[i]}
            </text>
            <text
              x={textX}
              y={badge.y + 9}
              textAnchor={isRight ? "start" : "end"}
              fontSize={NAME_FONT}
              fill="var(--ob-color-text-subtle)"
            >
              {label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function TagBreakdownChart({ data, colors: tagColors }: TagBreakdownChartProps) {
  const { hidden } = useMoneyVisibility()
  const [containerRef, width] = useMeasuredWidth(320)

  if (!data.length) {
    return <p className="text-[13.5px] text-[var(--ob-color-text-subtle)]">Chưa có khoản chi nào để thống kê.</p>
  }

  // Lớn trước, nhỏ sau theo chiều kim đồng hồ từ đỉnh vòng (thứ tự ApexCharts vẽ lát): các lát nhỏ dồn liền nhau ở cuối
  // vòng để gom được thành 1 chú thích "Khác", thay vì nằm rải rác chen giữa các lát lớn như khi theo thứ tự ghi khoản chi.
  const sorted = [...data].sort((a, b) => b.total - a.total)
  const total = sorted.reduce((sum, entry) => sum + entry.total, 0)
  const colors = sorted.map((entry, i) => tagColors?.get(entry.label) ?? CHART_PALETTE[i % CHART_PALETTE.length])
  const items = buildCallouts(sorted, colors, total)
  const centerX = width / 2

  return (
    <div ref={containerRef} className="relative" style={{ height: CHART_HEIGHT }}>
      <Chart
        type="donut"
        width={width}
        height={CHART_HEIGHT}
        series={sorted.map((entry) => entry.total)}
        options={{
          labels: sorted.map((entry) => entry.label),
          colors,
          legend: { show: false },
          dataLabels: { enabled: false },
          stroke: { width: 2, colors: ["var(--ob-color-surface)"] },
          chart: { fontFamily: "inherit" },
          tooltip: { y: { formatter: (val: number) => formatMoney(val, hidden) } },
          plotOptions: {
            pie: {
              customScale: CUSTOM_SCALE,
              donut: {
                size: `${DONUT_SIZE_RATIO * 100}%`,
                // Tổng ở giữa tự vẽ bằng div riêng bên dưới (luôn hiện "Tổng chi", không đổi khi
                // hover) — tắt label giữa mặc định của ApexCharts để tránh nó tự đổi qua tên+giá
                // trị thô của lát đang hover.
                labels: { show: false },
              },
            },
          },
        }}
      />
      <RingCallouts items={items} width={width} centerX={centerX} />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-2">
        <span className="[font:var(--ob-text-micro)] uppercase tracking-[var(--ob-track-micro)] text-[var(--ob-color-text-subtle)]">
          Tổng chi
        </span>
        <span
          className="[font-family:var(--ob-font-num)] font-bold text-[var(--ob-color-text)]"
          style={{ fontSize: totalFontSize(formatMoney(total, hidden)) }}
        >
          {formatMoney(total, hidden)}
        </span>
      </div>
    </div>
  )
}

export { TagBreakdownChart, MIN_LABEL_GAP }
