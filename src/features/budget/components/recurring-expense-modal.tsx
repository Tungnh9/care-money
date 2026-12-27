"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Modal } from "@/components/ui/modal"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense, TagSnapshot } from "@/lib/budget/types"
import { BUDGET_AMOUNT_LIMIT_HINT, exceedsBudgetAmountLimit } from "@/lib/budget/budget-calculations"
import { CARD_PAYMENT_TAG_LABEL, CARD_SWIPE_TAG_LABEL } from "@/lib/budget/card-link"
import { TagPicker } from "./tag-picker"

interface RecurringExpenseInput {
  name: string
  amount: number
  tag: TagSnapshot | null
  dueDay?: number
}

interface RecurringExpenseModalProps {
  // null: thêm mẫu mới. Có: sửa đúng mẫu này — bản chụp lúc bấm Sửa, hook so với bản đang lưu trước khi ghi.
  template: RecurringExpense | null
  tags: BudgetTag[]
  onOpenChange: (open: boolean) => void
  // true khi đã lưu — chỉ khi đó hộp mới đóng; false thì hook đã báo toast, hộp giữ nguyên chữ đang gõ.
  onSave: (input: RecurringExpenseInput) => boolean
}

// Mẫu không gắn thẻ: khoản quẹt/trả thẻ phải đổi nợ thẻ, việc đó chỉ đi qua ô "Ghi khoản chi" (chọn thẻ ở đó).
const CARD_TAG_LABELS = [CARD_SWIPE_TAG_LABEL, CARD_PAYMENT_TAG_LABEL]

// Ô "Hạn trong tháng" chỉ giữ chữ số. Trống = không có hạn (undefined); 1–31 = ngày hạn; còn lại (0, 32…) = sai (null).
function parseDueDay(text: string): number | undefined | null {
  if (text === "") return undefined
  const day = Number(text)
  return day >= 1 && day <= 31 ? day : null
}

// Hộp thêm/sửa 1 khoản định kỳ. Thẻ "Khoản chi định kỳ" chỉ gắn hộp này lúc mở (mỗi lần mở là 1 lần gắn mới) nên các ô
// lấy thẳng giá trị ban đầu từ mẫu đang sửa, không cần reseed như EditExpenseModal.
function RecurringExpenseModal({ template, tags, onOpenChange, onSave }: RecurringExpenseModalProps) {
  const { hidden } = useMoneyVisibility()
  const [name, setName] = useState(template?.name ?? "")
  const [amount, setAmount] = useState(template ? String(template.amount) : "")
  const [selectedLabel, setSelectedLabel] = useState<string | null>(template?.tag?.label ?? null)
  const [dueDay, setDueDay] = useState(template?.dueDay ? String(template.dueDay) : "")

  const picked = tags.find((t) => t.on && t.label === selectedLabel)
  // Như EditExpenseModal: còn chọn đúng nhãn đang gắn trên mẫu thì giữ nguyên bản chụp đó (kể cả nhãn đã tắt/xoá trong
  // Cài đặt); chọn nhãn khác mới chụp bản mới.
  const tag: TagSnapshot | null =
    template?.tag && selectedLabel === template.tag.label
      ? template.tag
      : picked
        ? { label: picked.label, emoji: picked.emoji, tint: picked.tint }
        : null
  const trimmedName = name.trim()
  const amountNumber = Number(amount) || 0
  const tooLarge = exceedsBudgetAmountLimit(amount)
  const parsedDueDay = parseDueDay(dueDay)
  const dueDayInvalid = parsedDueDay === null
  const disabled = !trimmedName || amountNumber <= 0 || tooLarge || dueDayInvalid

  function handleSave() {
    if (disabled) return
    const saved = onSave({ name: trimmedName, amount: amountNumber, tag, dueDay: parsedDueDay ?? undefined })
    if (saved) onOpenChange(false)
  }

  return (
    <Modal open onOpenChange={onOpenChange} ariaLabelledBy="recurring-expense-title">
      <div id="recurring-expense-title" className="mb-4 text-[17px] font-bold">
        {template ? "Sửa khoản định kỳ" : "Thêm khoản định kỳ"}
      </div>

      <Field label="Tên" placeholder="vd: Tiền nhà, Internet" value={name} onChange={(e) => setName(e.target.value)} />

      <Field
        className="mt-3"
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

      <div className="mt-3">
        <TagPicker
          tags={tags}
          selectedLabel={selectedLabel}
          onSelect={setSelectedLabel}
          extraTag={template?.tag}
          hiddenLabels={CARD_TAG_LABELS}
        />
      </div>

      <Field
        className="mt-3"
        label="Hạn trong tháng (ngày 1–31, tuỳ chọn)"
        numeric
        placeholder="vd: 5"
        invalid={dueDayInvalid}
        hint={dueDayInvalid ? "Chọn 1 ngày từ 1 đến 31, hoặc để trống" : undefined}
        value={dueDay}
        onChange={(e) => setDueDay(e.target.value.replace(/\D/g, ""))}
      />

      <div className="mt-5 flex justify-end gap-[10px]">
        <Button variant="ghost" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Huỷ
        </Button>
        <Button variant="primary" size="sm" type="button" disabled={disabled} onClick={handleSave}>
          Lưu
        </Button>
      </div>
    </Modal>
  )
}

export { RecurringExpenseModal, type RecurringExpenseInput }
