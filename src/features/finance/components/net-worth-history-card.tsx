"use client"

import { useState } from "react"

import { Empty } from "@/components/ob/empty"
import { Card } from "@/components/ui/card"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { dayKey, formatDayInput } from "@/lib/date"
import { formatMoney } from "@/lib/format"
import { netWorthChange, netWorthChartPoints } from "@/lib/net-worth/net-worth-history-calculations"
import { useNetWorthHistory } from "@/lib/net-worth/use-net-worth-history"
import { cn } from "@/lib/utils"
import { useRecordTodayNetWorth } from "../hooks/use-record-today-net-worth"
import { NetWorthChart } from "./net-worth-chart"

// Các khoảng thời gian của biểu đồ: số tháng gần nhất, null = mọi ngày. Mở trang là 6 tháng.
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

// Thẻ "Tài sản ròng theo thời gian" ở trang Tài chính: tự đọc lịch sử tài sản ròng và tự ghi điểm hôm nay (lúc mở và
// mỗi lần số liệu tài chính đổi), nên không nhận prop nào từ FinanceView.
function NetWorthHistoryCard() {
  const { hidden } = useMoneyVisibility()
  const { history, hydrated, recordSnapshot } = useNetWorthHistory()
  // Gọi SAU useNetWorthHistory: effect ghi điểm hôm nay chạy sau effect hydrate của nó, nối vào lịch sử thật.
  useRecordTodayNetWorth(recordSnapshot)
  const [range, setRange] = useState<Range>(DEFAULT_RANGE)

  const today = dayKey()
  const enoughToDraw = netWorthChartPoints(history, null, today).length >= 2
  const points = netWorthChartPoints(history, range.months, today)
  const change = netWorthChange(points)

  return (
    <Card label="Tài sản ròng theo thời gian" className="min-w-0 w-full">
      {/* Chưa đọc xong lịch sử thì chưa vẽ gì — không chớp câu "Chưa đủ số liệu" mỗi lần mở trang. */}
      {!hydrated ? null : !enoughToDraw ? (
        <Empty
          size={78}
          title="Chưa đủ số liệu để vẽ biểu đồ"
          hint="Mỗi ngày bạn mở Tổng quan hay Tài chính, app ghi lại tài sản ròng của ngày đó. Từ ngày thứ hai, đường tài sản ròng sẽ hiện ở đây."
        />
      ) : (
        <>
          {/* Thẻ hẹp: chip ở trên, dòng thay đổi ở dưới. Thẻ rộng (@xl, ≥ 576px): cùng 1 hàng, dòng thay đổi bên
              trái, chip bên phải. Chip đứng trước trong DOM nên bấm Tab tới chip trước. */}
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
            {change ? (
              // Số tiền đổi in đậm: tăng xanh, giảm đỏ đậm (như tổng "đã chi" ở bộ lọc Chi tiêu).
              <p data-testid="net-worth-change" className="text-[13px] text-[var(--ob-color-text-muted)]">
                {change.delta === 0 ? (
                  "Không đổi"
                ) : (
                  <>
                    {change.delta > 0 ? "Tăng" : "Giảm"}{" "}
                    <strong
                      className={cn(
                        "font-bold",
                        change.delta > 0 ? "text-[var(--ob-color-income)]" : "text-[var(--ob-color-expense-strong)]"
                      )}
                    >
                      {formatMoney(Math.abs(change.delta), hidden)}
                    </strong>
                  </>
                )}
                {` so với ${formatDayInput(change.since)}`}
              </p>
            ) : (
              <p className="text-[13px] text-[var(--ob-color-text-muted)]">
                {`Trong ${range.label} gần đây chưa đủ 2 ngày có số liệu — chọn khoảng dài hơn để xem.`}
              </p>
            )}
          </div>
          {change ? (
            // Giữ sẵn chỗ cho biểu đồ (ApexCharts nạp sau qua next/dynamic) để thẻ không giật chiều cao.
            <div className="mt-2 min-h-[280px]">
              <NetWorthChart points={points} />
            </div>
          ) : null}
        </>
      )}
    </Card>
  )
}

export { NetWorthHistoryCard }
