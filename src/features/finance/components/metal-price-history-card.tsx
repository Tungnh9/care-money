"use client"

import { useState } from "react"

import { Empty } from "@/components/ob/empty"
import { Card } from "@/components/ui/card"
import { dayKey } from "@/lib/date"
import { metalPriceChartSeries } from "@/lib/finance/metal-price-history"
import type { MetalStore } from "@/lib/finance/types"
import { cn } from "@/lib/utils"
import type { MetalDisplay } from "../metal-config"
import { MetalPriceChart } from "./metal-price-chart"

// Các khoảng thời gian của biểu đồ: số tháng gần nhất, null = mọi ngày. Mở tab là 6 tháng — cùng chip với biểu đồ tài
// sản ròng.
const RANGES = [
  { label: "3 tháng", months: 3 },
  { label: "6 tháng", months: 6 },
  { label: "1 năm", months: 12 },
  { label: "Tất cả", months: null },
] as const
type Range = (typeof RANGES)[number]
const DEFAULT_RANGE: Range = RANGES[1]

const CHIP =
  "inline-flex min-h-[var(--ob-hit-min)] items-center rounded-[var(--ob-radius-pill)] border-[1.5px] px-[14px] text-[13px] font-semibold whitespace-nowrap transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)]"
const CHIP_ON = "border-[var(--ob-color-action)] bg-[var(--ob-color-action-soft)] text-[var(--ob-color-action-strong)]"
const CHIP_OFF = "border-[var(--ob-color-border)] bg-transparent text-[var(--ob-color-text-muted)]"

interface MetalPriceHistoryCardProps {
  metal: MetalDisplay
  stores: MetalStore[]
}

// Thẻ "Giá theo ngày" ở tab Tích lũy vàng/bạc: giá từng cửa hàng qua các ngày, từ giá theo ngày đã lưu (ghi lúc người
// dùng gõ giá ở thẻ "Giá thị trường hôm nay") cộng điểm hôm nay = giá đang nhập (metalPriceChartSeries). Chỉ đọc, không
// ghi gì.
function MetalPriceHistoryCard({ metal, stores }: MetalPriceHistoryCardProps) {
  const [range, setRange] = useState<Range>(DEFAULT_RANGE)

  const today = dayKey()
  const anyPrice = metalPriceChartSeries(stores, null, today).length > 0
  const series = metalPriceChartSeries(stores, range.months, today)

  return (
    <Card label="Giá theo ngày">
      {!anyPrice ? (
        <Empty
          size={78}
          title="Chưa có giá nào để vẽ biểu đồ"
          hint={`Mỗi ngày bạn nhập giá ${metal.noun} cho 1 cửa hàng ở thẻ Giá thị trường hôm nay, app ghi lại giá của ngày đó. Đường giá của từng cửa hàng sẽ hiện ở đây.`}
        />
      ) : (
        <>
          {/* Thẻ hẹp: chip ở trên, dòng giải thích ở dưới. Thẻ rộng (@xl, ≥ 576px): cùng 1 hàng, giải thích bên trái,
              chip bên phải — như thẻ tài sản ròng theo thời gian. Chip đứng trước trong DOM nên bấm Tab tới chip trước. */}
          <div className="flex flex-col gap-3 @xl:flex-row-reverse @xl:items-center @xl:justify-between">
            <div role="group" aria-label="Khoảng thời gian" className="flex flex-wrap gap-[6px]">
              {RANGES.map((option) => (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={option === range}
                  onClick={() => setRange(option)}
                  className={cn(CHIP, option === range ? CHIP_ON : CHIP_OFF)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="max-w-[46ch] text-[13px] leading-[1.5] text-[var(--ob-color-text-muted)]">
              {series.length
                ? `Mỗi ngày 1 điểm cho mỗi cửa hàng: giá ${metal.noun} cuối cùng bạn nhập trong ngày. Điểm hôm nay là giá đang nhập ở thẻ Giá thị trường hôm nay.`
                : `Trong ${range.label} gần đây chưa có giá nào — chọn khoảng dài hơn để xem.`}
            </p>
          </div>
          {series.length ? (
            // Giữ sẵn chỗ cho biểu đồ (ApexCharts nạp sau qua next/dynamic) để thẻ không giật chiều cao.
            <div className="mt-2 min-h-[280px]">
              <MetalPriceChart series={series} unit={metal.unit} />
            </div>
          ) : null}
        </>
      )}
    </Card>
  )
}

export { MetalPriceHistoryCard }
