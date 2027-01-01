"use client"

import { useState } from "react"
import { Calculator, History, Pencil, Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Card } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { formatMoney } from "@/lib/format"
import { formatMonthInput } from "@/lib/date"
import type { EntityId } from "@/lib/entity-id"
import { fundDeadlinePlan, type FundDeadlinePlan } from "@/lib/finance/fund-deadline"
import type { FundHistorySources } from "@/lib/finance/fund-history"
import type { MetalSale, SavingsFund, SavingsFundInput } from "@/lib/finance/types"
import { AddSavingsFundForm } from "./add-savings-fund-form"
import { AdjustSavingsFundModal } from "./adjust-savings-fund-modal"
import { EditSavingsFundModal } from "./edit-savings-fund-modal"
import { FundHistoryModal } from "./fund-history-modal"

interface DeadlineLineProps {
  plan: FundDeadlinePlan | null
  hidden: boolean
}

// Dòng hạn mục tiêu dưới thanh tiến độ: còn kịp thì mỗi tháng cần gửi thêm bao nhiêu, qua hạn mà chưa đạt thì báo đỏ.
// Đã đạt hay không đặt hạn thì không có dòng này.
function DeadlineLine({ plan, hidden }: DeadlineLineProps) {
  if (!plan) return null
  const deadline = formatMonthInput(plan.deadline)
  return plan.status === "overdue" ? (
    <div className="mt-2 text-[12.5px] font-semibold text-[var(--ob-color-expense)]">{`Đã quá hạn ${deadline}`}</div>
  ) : (
    <div className="mt-2 text-[12.5px] text-[var(--ob-color-text-muted)]">
      {`Cần gửi thêm ${formatMoney(plan.perMonth, hidden)} mỗi tháng để kịp ${deadline}`}
    </div>
  )
}

interface SavingsTabProps {
  savings: SavingsFund[]
  // Mọi lần bán vàng/bạc: xoá 1 quỹ đã nhận tiền bán thì các lần bán đó không huỷ được nữa — hộp xác nhận báo trước.
  sales?: Pick<MetalSale, "fundId">[]
  // Mọi bản ghi đổi số dư quỹ (dòng nạp/rút tự ghi, lần tất toán, lần bán vàng/bạc) — hộp "Lịch sử" lọc theo quỹ.
  history?: FundHistorySources
  onAddSavingsFund: (fund: SavingsFundInput) => void
  onUpdateSavingsFund: (id: EntityId, fund: SavingsFundInput, amountEdited?: boolean) => void
  // "Điều chỉnh số dư": nạp/rút 1 khoản trên số dư đang lưu, kèm ghi chú (không bắt buộc) cho lịch sử quỹ. true = đã
  // lưu (hộp chỉ đóng khi đó).
  onAdjustSavingsFund: (
    id: EntityId,
    direction: "deposit" | "withdraw",
    amount: number,
    note: string | undefined
  ) => boolean
  onRemoveSavingsFund: (id: EntityId) => void
}

const NO_HISTORY: FundHistorySources = { moves: [], settlements: [], goldSales: [], silverSales: [] }

function SavingsTab({
  savings,
  sales = [],
  history = NO_HISTORY,
  onAddSavingsFund,
  onUpdateSavingsFund,
  onAdjustSavingsFund,
  onRemoveSavingsFund,
}: SavingsTabProps) {
  const { hidden } = useMoneyVisibility()
  const [editingId, setEditingId] = useState<EntityId | null>(null)
  // Bản chụp quỹ lúc bấm Xoá — hộp xác nhận vẫn gọi đúng tên dù quỹ vừa đổi ở tab khác.
  const [deleting, setDeleting] = useState<SavingsFund | null>(null)
  const [adjustingId, setAdjustingId] = useState<EntityId | null>(null)
  const [historyId, setHistoryId] = useState<EntityId | null>(null)
  const savingsTotal = savings.reduce((sum, fund) => sum + fund.amount, 0)
  const fundNames = savings.map((fund) => fund.name)
  // Tháng hiện tại cho dòng hạn mục tiêu — đọc mỗi lần vẽ, qua tháng mới thì số cần gửi mỗi tháng tự tính lại.
  const now = new Date()
  // Lần bán trỏ quỹ bằng id: lần bán của 1 quỹ cũ đã xoá (dù trùng tên) không tính.
  const deletingSales = deleting ? sales.filter((sale) => sale.fundId === deleting.id).length : 0

  return (
    <Card label={`Tiết kiệm · ${formatMoney(savingsTotal, hidden)}`}>
      {savings.length ? (
        savings.map((fund) => (
          <div key={fund.id} className="border-b border-[var(--ob-color-border)] py-[14px] last:border-b-0">
            <div className="mb-2 flex items-center justify-between gap-3">
              <div className="min-w-0 text-[14px] font-bold wrap-anywhere">{fund.name}</div>
              <div className="flex flex-none items-center gap-1">
                <ActionTooltip label="Lịch sử">
                  <button
                    type="button"
                    aria-label={`Lịch sử ${fund.name}`}
                    onClick={() => setHistoryId(fund.id)}
                    className="flex size-11 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-text)]"
                  >
                    <History size={17} />
                  </button>
                </ActionTooltip>
                <ActionTooltip label="Điều chỉnh số dư">
                  <button
                    type="button"
                    aria-label={`Điều chỉnh số dư ${fund.name}`}
                    onClick={() => setAdjustingId(fund.id)}
                    className="flex size-11 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-action-strong)]"
                  >
                    <Calculator size={17} />
                  </button>
                </ActionTooltip>
                <ActionTooltip label="Sửa">
                  <button
                    type="button"
                    aria-label={`Sửa ${fund.name}`}
                    onClick={() => setEditingId(fund.id)}
                    className="flex size-11 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-info)]"
                  >
                    <Pencil size={17} />
                  </button>
                </ActionTooltip>
                <ActionTooltip label="Xoá">
                  <button
                    type="button"
                    aria-label={`Xoá ${fund.name}`}
                    onClick={() => setDeleting(fund)}
                    className="flex size-11 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)]"
                  >
                    <Trash2 size={17} />
                  </button>
                </ActionTooltip>
              </div>
            </div>
            <Progress
              value={Math.min((fund.amount / fund.target) * 100, 100)}
              tone="action"
              label={formatMoney(fund.amount, hidden)}
              hint={`trên ${formatMoney(fund.target, hidden)}`}
            />
            <DeadlineLine plan={fundDeadlinePlan(fund, now)} hidden={hidden} />
            {fund.note ? (
              <div className="mt-2 text-[12.5px] text-[var(--ob-color-text-subtle)]">{fund.note}</div>
            ) : null}
          </div>
        ))
      ) : (
        <p className="text-[13.5px] leading-[1.6] text-[var(--ob-color-text-muted)]">
          Chưa có quỹ tiết kiệm nào. Thêm quỹ đầu tiên để bắt đầu theo dõi mục tiêu.
        </p>
      )}
      <AddSavingsFundForm onAdd={onAddSavingsFund} existingNames={fundNames} />
      <AdjustSavingsFundModal
        key={adjustingId}
        open={!!adjustingId}
        fund={savings.find((f) => f.id === adjustingId) ?? null}
        onOpenChange={(open) => !open && setAdjustingId(null)}
        onConfirm={(direction, amount, note) =>
          adjustingId ? onAdjustSavingsFund(adjustingId, direction, amount, note) : false
        }
      />
      <FundHistoryModal
        fund={savings.find((f) => f.id === historyId) ?? null}
        sources={history}
        onOpenChange={(open) => !open && setHistoryId(null)}
      />
      <EditSavingsFundModal
        fund={savings.find((f) => f.id === editingId) ?? null}
        existingNames={fundNames}
        onOpenChange={(open) => !open && setEditingId(null)}
        onSave={(updated, amountEdited) => {
          if (editingId) onUpdateSavingsFund(editingId, updated, amountEdited)
          setEditingId(null)
        }}
      />
      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Xoá quỹ tiết kiệm?"
        description={
          <>
            Xoá &quot;<strong>{deleting?.name}</strong>&quot; sẽ không thể hoàn tác.
            {deletingSales
              ? ` Quỹ này đã nhận tiền từ ${deletingSales} lần bán vàng/bạc — xoá quỹ thì không huỷ được các lần bán đó nữa.`
              : null}
          </>
        }
        confirmLabel="Xoá"
        destructive
        onConfirm={() => {
          if (deleting) onRemoveSavingsFund(deleting.id)
        }}
      />
    </Card>
  )
}

export { SavingsTab }
