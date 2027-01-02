"use client"

import { Button } from "@/components/ui/button"
import { Modal } from "@/components/ui/modal"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import { signedMoney } from "@/lib/finance/finance-calculations"
import { buildFundHistory, type FundHistoryLine, type FundHistorySources } from "@/lib/finance/fund-history"
import type { SavingsFund } from "@/lib/finance/types"
import { cn } from "@/lib/utils"

interface FundHistoryModalProps {
  // null: hộp đóng (chưa bấm "Lịch sử", hay quỹ vừa bị xoá ở nơi khác).
  fund: SavingsFund | null
  sources: FundHistorySources
  onOpenChange: (open: boolean) => void
}

interface FundHistoryRowProps {
  line: FundHistoryLine
  hidden: boolean
}

// 1 dòng lịch sử: nhãn + ngày · ghi chú bên trái, số tiền có dấu (xanh vào, đỏ ra) + số dư sau dòng này bên phải. Dòng
// "Số dư trước khi có lịch sử" là 1 số dư, không phải 1 lần nạp/rút: hiện số tiền không dấu, màu thường.
function FundHistoryRow({ line, hidden }: FundHistoryRowProps) {
  const opening = line.kind === "opening"
  const detail = opening ? null : [line.date ?? "Không rõ ngày", line.note].filter(Boolean).join(" · ")
  return (
    <li
      data-testid="fund-history-row"
      className="flex items-start justify-between gap-3 border-b border-[var(--ob-color-border)] py-[10px] last:border-b-0"
    >
      <div className="min-w-0 flex-1">
        <div data-testid="fund-history-label" className="text-[14px] font-bold">
          {line.label}
        </div>
        {detail ? (
          <div className="mt-0.5 text-[12.5px] text-[var(--ob-color-text-subtle)] wrap-anywhere">{detail}</div>
        ) : null}
      </div>
      <div className="flex-none text-right [font-family:var(--ob-font-num)] tabular-nums">
        {opening ? (
          <div className="text-[13.5px] font-semibold whitespace-nowrap">{formatMoney(line.amount, hidden)}</div>
        ) : (
          <>
            <div
              className={cn(
                "text-[13.5px] font-semibold whitespace-nowrap",
                line.amount >= 0 ? "text-[var(--ob-color-income)]" : "text-[var(--ob-color-expense)]"
              )}
            >
              {signedMoney(line.amount, hidden)}
            </div>
            <div className="mt-0.5 text-[12px] whitespace-nowrap text-[var(--ob-color-text-subtle)]">
              {`Số dư ${formatMoney(line.balanceAfter, hidden)}`}
            </div>
          </>
        )}
      </div>
    </li>
  )
}

// "Lịch sử" của 1 quỹ: gộp dòng nạp/rút tự ghi, lần tất toán tháng và lần bán vàng/bạc vào quỹ, mới nhất trước (xem
// buildFundHistory). Chỉ để xem — không sửa/xoá từng dòng; ghi nhầm thì "Điều chỉnh số dư" thêm 1 lần.
function FundHistoryModal({ fund, sources, onOpenChange }: FundHistoryModalProps) {
  // Hook gọi trước return sớm (rules-of-hooks).
  const { hidden } = useMoneyVisibility()
  if (!fund) return null

  const lines = buildFundHistory(fund, sources)

  return (
    // Chỉ danh sách cuộn (min-h-0 co lại trong cột flex của hộp), tiêu đề và nút "Đóng" luôn thấy. Để cả hộp cuộn thì
    // nút "Đóng" — thứ duy nhất nhận focus, Modal tự focus lúc mở — kéo hộp xuống cuối: mở ra đã thấy dòng cũ nhất.
    <Modal
      open
      onOpenChange={onOpenChange}
      ariaLabelledBy="fund-history-title"
      panelClassName="flex max-w-[520px] flex-col"
    >
      <div id="fund-history-title" className="mb-1 text-[17px] font-bold">
        Lịch sử quỹ &quot;
        <span className="text-[var(--ob-color-action-strong)]">{fund.name}</span>
        &quot;
      </div>
      <p className="mb-3 text-sm text-[var(--ob-color-text-muted)]">Hiện có: {formatMoney(fund.amount, hidden)}</p>

      {lines.length ? (
        <ol className="min-h-0 overflow-y-auto overscroll-contain">
          {lines.map((line) => (
            <FundHistoryRow key={line.key} line={line} hidden={hidden} />
          ))}
        </ol>
      ) : (
        <p className="text-[13.5px] leading-[1.6] text-[var(--ob-color-text-muted)]">Quỹ này chưa có lịch sử nào.</p>
      )}
      <p className="mt-3 text-[12.5px] leading-[1.5] text-[var(--ob-color-text-subtle)]">
        Lịch sử chỉ để xem. Ghi nhầm thì dùng &quot;Điều chỉnh số dư&quot; để nạp/rút bù lại.
      </p>

      <div className="mt-5 flex justify-end">
        <Button variant="ghost" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Đóng
        </Button>
      </div>
    </Modal>
  )
}

export { FundHistoryModal }
export type { FundHistoryModalProps }
