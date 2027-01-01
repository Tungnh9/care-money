"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Modal } from "@/components/ui/modal"
import type { EntityId } from "@/lib/entity-id"
import type { CreditCard, CreditCardInput } from "@/lib/finance/types"

interface EditCreditCardModalProps {
  card: CreditCard | null
  // Tên mọi thẻ đang có (tên hiện tại của chính thẻ đang sửa luôn được giữ).
  existingNames?: string[]
  onOpenChange: (open: boolean) => void
  // `balanceEdited`: ô Dư nợ khác số đã chép lúc mở hộp. false thì updateCard giữ dư nợ đang lưu, vì
  // trong lúc hộp mở có thể đã có khoản quẹt/trả ghi vào thẻ (tab khác) — số chép lúc mở đã cũ.
  onSave: (card: CreditCardInput, balanceEdited: boolean) => void
}

function EditCreditCardModal({ card, existingNames = [], onOpenChange, onSave }: EditCreditCardModalProps) {
  const [name, setName] = useState("")
  const [balance, setBalance] = useState("")
  const [min, setMin] = useState("")
  const [limit, setLimit] = useState("")
  const [due, setDue] = useState("")
  const [color, setColor] = useState("")
  // Số ở ô Dư nợ lúc mở hộp — so với số này, không với prop `card` đang sống (trang đọc lại
  // finance-data thì `card.balance` đổi nhưng ô vẫn giữ số cũ, người dùng chưa hề sửa).
  const [openedBalance, setOpenedBalance] = useState("")

  // Modal ở lại mounted với card=null giữa các lần mở — reseed field đúng lúc chuyển sang mở với
  // 1 thẻ khác (so theo id — thẻ đổi tên ở tab khác vẫn là thẻ này, giữ chữ đang gõ), giống pattern EditExpenseModal.
  const [prevCardId, setPrevCardId] = useState<EntityId | null>(null)
  if (card && card.id !== prevCardId) {
    setName(card.name)
    setBalance(String(card.balance))
    setOpenedBalance(String(card.balance))
    setMin(String(card.min))
    setLimit(String(card.limit))
    setDue(card.due)
    setColor(card.color ?? "")
    setPrevCardId(card.id)
  }
  if (!card && prevCardId !== null) setPrevCardId(null)

  if (!card) return null

  const trimmedName = name.trim()
  const duplicate = trimmedName !== card.name && existingNames.includes(trimmedName)
  const disabled = duplicate || !trimmedName || !balance.trim() || !limit.trim() || !due.trim()

  function handleSave() {
    onSave(
      {
        name: name.trim(),
        balance: Number(balance) || 0,
        min: Number(min) || 0,
        limit: Number(limit) || 0,
        due: due.trim(),
        color: color || undefined,
      },
      balance !== openedBalance
    )
    onOpenChange(false)
  }

  return (
    <Modal open onOpenChange={onOpenChange} ariaLabelledBy="edit-credit-card-title">
      <div id="edit-credit-card-title" className="mb-4 text-[17px] font-bold">
        Sửa thẻ tín dụng
      </div>

      <div className="flex flex-wrap gap-3">
        <Field
          className="min-w-0 flex-[1_1_220px]"
          label="Tên thẻ"
          placeholder="Nhập tên thẻ"
          value={name}
          onChange={(e) => setName(e.target.value)}
          invalid={duplicate}
          hint={duplicate ? "Đã có thẻ tên này — chọn tên khác" : undefined}
          prefix={
            <input
              type="color"
              aria-label="Chọn màu cho thẻ"
              value={color || "#f26311"}
              onChange={(e) => setColor(e.target.value)}
              className="size-6 cursor-pointer rounded-[var(--ob-radius-sm)] border border-[var(--ob-color-border)] bg-transparent p-0 [&::-webkit-color-swatch]:rounded-[var(--ob-radius-sm)] [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch-wrapper]:rounded-[var(--ob-radius-sm)] [&::-webkit-color-swatch-wrapper]:p-0"
            />
          }
        />
        <Field
          className="min-w-0 flex-[1_1_220px]"
          label="Dư nợ hiện tại"
          numeric
          group
          suffix="đ"
          placeholder="0"
          value={balance}
          onChange={(e) => setBalance(e.target.value)}
        />
        <Field
          className="min-w-0 flex-[1_1_220px]"
          label="Số tiền tối thiểu"
          numeric
          group
          suffix="đ"
          placeholder="0"
          value={min}
          onChange={(e) => setMin(e.target.value)}
        />
        <Field
          className="min-w-0 flex-[1_1_220px]"
          label="Hạn mức"
          numeric
          group
          suffix="đ"
          placeholder="0"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <Field
          className="min-w-0 flex-[1_1_220px]"
          label="Ngày đến hạn"
          placeholder="Nhập ngày đến hạn"
          value={due}
          onChange={(e) => setDue(e.target.value)}
        />
      </div>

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

export { EditCreditCardModal }
