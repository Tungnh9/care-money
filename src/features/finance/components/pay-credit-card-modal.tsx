"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Modal } from "@/components/ui/modal"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import type { EntityId } from "@/lib/entity-id"
import type { CreditCard } from "@/lib/finance/types"

interface PayCreditCardModalProps {
  card: CreditCard | null
  onOpenChange: (open: boolean) => void
  // true khi đã ghi — hộp chỉ đóng khi đó; bị từ chối (vd. trả quá dư nợ) thì giữ số vừa gõ để sửa.
  onPay: (id: EntityId, amount: number) => boolean
}

function PayCreditCardModal({ card, onOpenChange, onPay }: PayCreditCardModalProps) {
  const { hidden } = useMoneyVisibility()
  const [amount, setAmount] = useState("")

  // Modal ở lại mounted với card=null giữa các lần mở — reset số tiền đúng lúc chuyển sang mở với
  // 1 thẻ khác (so theo id — thẻ đổi tên ở tab khác vẫn là thẻ này, giữ số đang gõ), giống pattern EditExpenseModal.
  const [prevCardId, setPrevCardId] = useState<EntityId | null>(null)
  if (card && card.id !== prevCardId) {
    setAmount("")
    setPrevCardId(card.id)
  }
  if (!card && prevCardId !== null) setPrevCardId(null)

  if (!card) return null

  const cardId = card.id

  function handlePay() {
    if (onPay(cardId, Number(amount) || 0)) onOpenChange(false)
  }

  return (
    <Modal open onOpenChange={onOpenChange} ariaLabelledBy="pay-credit-card-title">
      <div id="pay-credit-card-title" className="mb-4 text-[17px] font-bold">
        Ghi một lần trả · {card.name}
      </div>

      <Field
        label="Số tiền trả"
        numeric
        group
        suffix="đ"
        placeholder="0"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        hint={`Dư nợ hiện tại ${formatMoney(card.balance, hidden)}`}
      />

      <div className="mt-5 flex justify-end gap-[10px]">
        <Button variant="ghost" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Huỷ
        </Button>
        <Button variant="primary" size="sm" type="button" disabled={!Number(amount)} onClick={handlePay}>
          Lưu
        </Button>
      </div>
    </Modal>
  )
}

export { PayCreditCardModal }
