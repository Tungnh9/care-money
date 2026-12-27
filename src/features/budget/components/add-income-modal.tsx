"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Modal } from "@/components/ui/modal"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { cn } from "@/lib/utils"
import { BUDGET_AMOUNT_LIMIT_HINT, exceedsBudgetAmountLimit, INCOME_SOURCES } from "@/lib/budget/budget-calculations"
import type { IncomeSource } from "@/lib/budget/types"

// Thứ tự nút chọn nguồn = thứ tự key trong INCOME_SOURCES.
const SOURCES = Object.keys(INCOME_SOURCES) as IncomeSource[]

interface AddIncomeInput {
  amount: number
  source: IncomeSource
  note?: string
}

interface AddIncomeModalProps {
  onOpenChange: (open: boolean) => void
  // true khi đã ghi — chỉ khi đó hộp mới đóng; false thì hook đã báo toast, hộp giữ nguyên chữ đang gõ để bấm lại.
  onAdd: (input: AddIncomeInput) => boolean
}

// Hộp ghi 1 khoản thu ngoài lương, mở từ nút "Thêm" của thẻ "Thu nhập khác tháng này". Thẻ chỉ gắn hộp lúc mở (mỗi lần
// mở là 1 lần gắn mới) nên các ô luôn bắt đầu trống, không cần tự xoá sau khi ghi.
function AddIncomeModal({ onOpenChange, onAdd }: AddIncomeModalProps) {
  const { hidden } = useMoneyVisibility()
  const [amount, setAmount] = useState("")
  // Chưa chọn nguồn thì chưa ghi được: không đoán thay người dùng khoản tiền này từ đâu ra.
  const [source, setSource] = useState<IncomeSource | null>(null)
  const [note, setNote] = useState("")

  const tooLarge = exceedsBudgetAmountLimit(amount)
  const amountNumber = Number(amount) || 0
  const disabled = !amountNumber || tooLarge || source === null

  function handleSubmit() {
    if (disabled || source === null) return
    const saved = onAdd({ amount: amountNumber, source, note: note.trim() || undefined })
    if (saved) onOpenChange(false)
  }

  return (
    <Modal open onOpenChange={onOpenChange} ariaLabelledBy="add-income-title">
      <div id="add-income-title" className="mb-4 text-[17px] font-bold">
        Ghi khoản thu khác
      </div>

      <Field
        label="Số tiền"
        numeric
        group
        suffix="đ"
        placeholder="0"
        masked={hidden}
        invalid={tooLarge}
        hint={tooLarge ? BUDGET_AMOUNT_LIMIT_HINT : undefined}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <div role="group" aria-label="Nguồn thu" className="mt-3 flex flex-wrap gap-2">
        {SOURCES.map((key) => {
          const active = key === source
          const { label, emoji } = INCOME_SOURCES[key]
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setSource(active ? null : key)}
              className={cn(
                "inline-flex min-h-[var(--ob-hit-min)] items-center gap-[9px] rounded-[var(--ob-radius-pill)] border-[1.5px] px-[15px] py-[9px] text-[13px] font-semibold",
                active
                  ? "border-[var(--ob-color-action)] bg-[var(--ob-color-action-soft)] text-[var(--ob-color-action-strong)]"
                  : "border-[var(--ob-color-border)] text-[var(--ob-color-text-muted)]"
              )}
            >
              {/* Emoji chỉ để nhìn — tên nút là đúng nhãn nguồn. */}
              <span aria-hidden="true" className="text-base leading-none">
                {emoji}
              </span>
              {label}
            </button>
          )
        })}
      </div>
      <Field
        className="mt-3"
        label="Ghi chú"
        placeholder="Ghi chú khoản thu"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />

      <div className="mt-5 flex justify-end gap-[10px]">
        <Button variant="ghost" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Huỷ
        </Button>
        <Button variant="primary" size="sm" type="button" disabled={disabled} onClick={handleSubmit}>
          Ghi khoản thu
        </Button>
      </div>
    </Modal>
  )
}

export { AddIncomeModal, type AddIncomeInput }
