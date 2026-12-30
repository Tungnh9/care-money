"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Modal } from "@/components/ui/modal"
import type { SavingsFund, SavingsFundInput } from "@/lib/finance/types"

interface EditSavingsFundModalProps {
  fund: SavingsFund | null
  // Tên mọi quỹ đang có (tên hiện tại của chính quỹ đang sửa luôn được giữ).
  existingNames?: string[]
  onOpenChange: (open: boolean) => void
  // `amountEdited`: ô "Số tiền hiện có" khác số đã chép lúc mở hộp. false thì updateSavingsFund giữ số dư đang
  // lưu, vì trong lúc hộp mở có thể đã có tiền bán vàng/bạc hay tất toán ghi vào quỹ (tab khác).
  onSave: (fund: SavingsFundInput, amountEdited: boolean) => void
}

function EditSavingsFundModal({ fund, existingNames = [], onOpenChange, onSave }: EditSavingsFundModalProps) {
  const [name, setName] = useState("")
  const [amount, setAmount] = useState("")
  const [target, setTarget] = useState("")
  const [note, setNote] = useState("")
  // Số ở ô "Số tiền hiện có" lúc mở hộp — so với số này, không với prop `fund` đang sống (trang đọc lại
  // finance-data thì `fund.amount` đổi nhưng ô vẫn giữ số cũ, người dùng chưa hề sửa).
  const [openedAmount, setOpenedAmount] = useState("")

  // Modal ở lại mounted với fund=null giữa các lần mở — reseed field đúng lúc chuyển sang mở với
  // 1 fund (mới hoặc khác fund trước), giống pattern EditExpenseModal. So theo id: quỹ đang mở bị đổi tên ở tab
  // khác vẫn là quỹ này — không xoá chữ đang gõ.
  const [prevFundId, setPrevFundId] = useState<string | null>(null)
  if (fund && fund.id !== prevFundId) {
    setName(fund.name)
    setAmount(String(fund.amount))
    setOpenedAmount(String(fund.amount))
    setTarget(String(fund.target))
    setNote(fund.note ?? "")
    setPrevFundId(fund.id)
  }
  if (!fund && prevFundId !== null) setPrevFundId(null)

  if (!fund) return null

  const trimmedName = name.trim()
  const duplicate = trimmedName !== fund.name && existingNames.includes(trimmedName)
  const disabled = duplicate || !trimmedName || !amount.trim() || !target.trim()

  function handleSave() {
    const updated: SavingsFundInput = {
      name: name.trim(),
      amount: Number(amount) || 0,
      target: Number(target) || 0,
    }
    if (note.trim()) updated.note = note.trim()
    onSave(updated, amount !== openedAmount)
    onOpenChange(false)
  }

  return (
    <Modal open onOpenChange={onOpenChange} ariaLabelledBy="edit-savings-fund-title">
      <div id="edit-savings-fund-title" className="mb-4 text-[17px] font-bold">
        Sửa quỹ tiết kiệm
      </div>

      <div className="flex flex-wrap gap-3">
        <Field
          className="min-w-0 flex-[1_1_220px]"
          label="Tên quỹ"
          placeholder="vd: Quỹ khẩn cấp"
          value={name}
          onChange={(e) => setName(e.target.value)}
          invalid={duplicate}
          hint={duplicate ? "Đã có quỹ tên này — chọn tên khác" : undefined}
        />
        <Field
          className="min-w-0 flex-[1_1_220px]"
          label="Số tiền hiện có"
          numeric
          group
          suffix="đ"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <Field
          className="min-w-0 flex-[1_1_220px]"
          label="Mục tiêu"
          numeric
          group
          suffix="đ"
          placeholder="0"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        />
        <Field
          className="min-w-0 flex-[1_1_220px]"
          label="Ghi chú"
          placeholder="vd: Duy trì 3-6 tháng chi tiêu"
          value={note}
          onChange={(e) => setNote(e.target.value)}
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

export { EditSavingsFundModal }
