"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Modal } from "@/components/ui/modal"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense, TagSnapshot } from "@/lib/budget/types"
import {
  BUDGET_AMOUNT_LIMIT_HINT,
  exceedsBudgetAmountLimit,
  UNTAGGED_EMOJI,
  UNTAGGED_LABEL,
} from "@/lib/budget/budget-calculations"
import { resolveRecurringTag } from "../recurring-tag"

interface RecordRecurringModalProps {
  // Bản chụp mẫu lúc bấm "Ghi" — hook so với bản đang lưu, lệch (hay tháng này đã ghi ở tab khác) thì từ chối.
  template: RecurringExpense
  tags: BudgetTag[]
  onOpenChange: (open: boolean) => void
  // true khi đã ghi khoản chi — chỉ khi đó hộp mới đóng.
  onRecord: (template: RecurringExpense, input: { amount: number; tag: TagSnapshot | null }) => boolean
}

// Hộp xác nhận "Ghi" 1 khoản định kỳ: số tiền điền sẵn từ mẫu, sửa được (hoá đơn điện/nước đổi mỗi tháng). Chỉ gắn lúc
// mở nên ô số tiền lấy thẳng số của mẫu. Nhãn hiện trong hộp đúng là nhãn sẽ ghi (đã giải theo Cài đặt hiện tại).
function RecordRecurringModal({ template, tags, onOpenChange, onRecord }: RecordRecurringModalProps) {
  const { hidden } = useMoneyVisibility()
  const [amount, setAmount] = useState(String(template.amount))
  const tag = resolveRecurringTag(template.tag, tags)
  const amountNumber = Number(amount) || 0
  const tooLarge = exceedsBudgetAmountLimit(amount)
  const disabled = amountNumber <= 0 || tooLarge

  function handleRecord() {
    if (disabled) return
    if (onRecord(template, { amount: amountNumber, tag })) onOpenChange(false)
  }

  return (
    <Modal open onOpenChange={onOpenChange} ariaLabelledBy="record-recurring-title">
      <div id="record-recurring-title" className="mb-1 text-[17px] font-bold wrap-anywhere">
        {`Ghi "${template.name}"`}
      </div>
      <p className="mb-4 text-[13px] text-[var(--ob-color-text-subtle)]">
        {`${tag?.emoji ?? UNTAGGED_EMOJI} ${tag?.label ?? UNTAGGED_LABEL} · ghi vào hôm nay`}
      </p>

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

      <div className="mt-5 flex justify-end gap-[10px]">
        <Button variant="ghost" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Huỷ
        </Button>
        <Button variant="primary" size="sm" type="button" disabled={disabled} onClick={handleRecord}>
          Ghi khoản chi
        </Button>
      </div>
    </Modal>
  )
}

export { RecordRecurringModal }
