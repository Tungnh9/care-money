"use client"

import { useState } from "react"
import { TrendingDown, TrendingUp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Modal } from "@/components/ui/modal"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { cn } from "@/lib/utils"
import { formatMoney } from "@/lib/format"
import type { SavingsFund } from "@/lib/finance/types"

type AdjustDirection = "add" | "subtract"

interface AdjustSavingsFundModalProps {
  open: boolean
  fund: SavingsFund | null
  onOpenChange: (open: boolean) => void
  // Gửi phần chênh (nạp/rút bao nhiêu), không gửi số dư mới: hook cộng/trừ trên bản đọc tươi. `note`: ghi chú đã cắt
  // khoảng trắng, không có thì undefined — lưu cùng dòng lịch sử quỹ. true = đã lưu.
  onConfirm: (direction: "deposit" | "withdraw", amount: number, note: string | undefined) => boolean
}

function AdjustSavingsFundModal({ open, fund, onOpenChange, onConfirm }: AdjustSavingsFundModalProps) {
  const { hidden } = useMoneyVisibility()
  const [direction, setDirection] = useState<AdjustDirection>("add")
  const [amount, setAmount] = useState("")
  const [note, setNote] = useState("")

  if (!open || !fund) return null

  const delta = Number(amount) || 0
  // Không kẹp về 0: trừ quá số dư thì tắt nút Xác nhận và nói rõ quỹ còn bao nhiêu.
  const overdrawn = direction === "subtract" && delta > fund.amount
  const previewAmount = direction === "add" ? fund.amount + delta : fund.amount - delta

  function handleConfirm() {
    if (!fund) return
    if (onConfirm(direction === "add" ? "deposit" : "withdraw", delta, note.trim() || undefined)) onOpenChange(false)
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      ariaLabelledBy="adjust-savings-fund-title"
      backdropTestId="adjust-savings-fund-backdrop"
    >
      <div id="adjust-savings-fund-title" className="mb-1 text-[17px] font-bold">
        Điều chỉnh số tiền quỹ &quot;
        <span className="text-[var(--ob-color-action-strong)]">{fund.name}</span>
        &quot;
      </div>
      <p className="mb-4 text-sm text-[var(--ob-color-text-muted)]">Hiện có: {formatMoney(fund.amount, hidden)}</p>

      <div className="mb-4 grid grid-cols-2 gap-[10px]">
        <button
          type="button"
          aria-pressed={direction === "add"}
          onClick={() => setDirection("add")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-[var(--ob-radius-md)] border-[1.5px] py-[10px] text-[13.5px] font-semibold transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)]",
            direction === "add"
              ? "border-[var(--ob-color-income)] bg-[var(--ob-color-income)]/10 text-[var(--ob-color-income)]"
              : "border-[var(--ob-color-border)] bg-transparent text-[var(--ob-color-text-muted)]"
          )}
        >
          <TrendingUp size={16} />
          Cộng tiền
        </button>
        <button
          type="button"
          aria-pressed={direction === "subtract"}
          onClick={() => setDirection("subtract")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-[var(--ob-radius-md)] border-[1.5px] py-[10px] text-[13.5px] font-semibold transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)]",
            direction === "subtract"
              ? "border-[var(--ob-color-expense)] bg-[var(--ob-color-expense)]/10 text-[var(--ob-color-expense)]"
              : "border-[var(--ob-color-border)] bg-transparent text-[var(--ob-color-text-muted)]"
          )}
        >
          <TrendingDown size={16} />
          Trừ tiền
        </button>
      </div>

      <Field
        label="Số tiền"
        numeric
        group
        suffix="đ"
        placeholder="0"
        autoFocus
        invalid={overdrawn}
        hint={overdrawn ? `Quỹ chỉ còn ${formatMoney(fund.amount, hidden)}` : undefined}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />

      <Field
        className="mt-3"
        label="Ghi chú"
        placeholder="Không bắt buộc, vd: Thưởng Tết"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <p className="mt-3 text-sm text-[var(--ob-color-text-muted)]">
        Số dư mới:{" "}
        <span className="font-semibold text-[var(--ob-color-text)]">{formatMoney(previewAmount, hidden)}</span>
      </p>

      <div className="mt-5 flex justify-end gap-[10px]">
        <Button variant="ghost" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Huỷ
        </Button>
        <Button variant="primary" size="sm" type="button" disabled={!delta || overdrawn} onClick={handleConfirm}>
          Xác nhận
        </Button>
      </div>
    </Modal>
  )
}

export { AdjustSavingsFundModal }
export type { AdjustSavingsFundModalProps }
