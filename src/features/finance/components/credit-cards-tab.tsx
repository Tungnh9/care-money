"use client"

import { useState } from "react"
import { Pencil, Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Figure } from "@/components/ob/figure"
import { Progress } from "@/components/ui/progress"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { formatMoney } from "@/lib/format"
import type { EntityId } from "@/lib/entity-id"
import { AddCreditCardForm } from "./add-credit-card-form"
import { EditCreditCardModal } from "./edit-credit-card-modal"
import { PayCreditCardModal } from "./pay-credit-card-modal"
import type { CreditCard, CreditCardInput } from "@/lib/finance/types"

interface CreditCardsTabProps {
  cards: CreditCard[]
  onAddCard: (card: CreditCardInput) => void
  onPayCard: (id: EntityId, amount: number) => boolean
  onUpdateCard: (id: EntityId, card: CreditCardInput, balanceEdited: boolean) => void
  onRemoveCard: (id: EntityId) => void
}

function CreditCardsTab({ cards, onAddCard, onPayCard, onUpdateCard, onRemoveCard }: CreditCardsTabProps) {
  const { hidden } = useMoneyVisibility()
  // Hộp "Ghi một lần trả"/"Sửa thẻ" giữ id thẻ đang mở — thẻ đổi tên ở tab khác thì hộp vẫn mở đúng thẻ đó.
  const [payingId, setPayingId] = useState<EntityId | null>(null)
  const [editingId, setEditingId] = useState<EntityId | null>(null)
  // Bản chụp thẻ lúc bấm Xoá — hộp xác nhận vẫn gọi đúng tên dù thẻ vừa đổi ở tab khác.
  const [deleting, setDeleting] = useState<CreditCard | null>(null)
  const cardNames = cards.map((card) => card.name)

  function startEdit(id: EntityId) {
    setPayingId(null)
    setEditingId(id)
  }

  function startPay(id: EntityId) {
    setEditingId(null)
    setPayingId(id)
  }

  return (
    <div>
      <div className="ob-card-grid flex flex-wrap gap-4">
        {cards.length ? (
          cards.map((card) => {
            const limitPct = card.limit ? (card.balance / card.limit) * 100 : 0
            return (
              <Card
                key={card.id}
                label={<span style={card.color ? { color: card.color } : undefined}>{card.name}</span>}
                className="min-w-0 flex-[1_1_300px]"
              >
                <Figure value={formatMoney(card.balance, hidden)} />
                <div className="my-4 flex flex-col divide-y divide-[var(--ob-color-border)]">
                  {(
                    [
                      ["Hạn thanh toán", card.due],
                      ["Trả tối thiểu", formatMoney(card.min, hidden)],
                      ["Hạn mức", formatMoney(card.limit, hidden)],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-3 py-[9px] first:pt-0 last:pb-0">
                      <span className="[font:var(--ob-text-micro)] uppercase tracking-[var(--ob-track-micro)] text-[var(--ob-color-text-subtle)]">
                        {k}
                      </span>
                      <span className="text-[13.5px] [font-family:var(--ob-font-num)] tabular-nums">{v}</span>
                    </div>
                  ))}
                </div>
                <Progress
                  value={Math.min(limitPct, 100)}
                  tone={limitPct > 100 ? "expense" : "action"}
                  hint={`${Math.round(limitPct)}% hạn mức`}
                />
                <div className="mt-4 flex flex-wrap items-center gap-[10px]">
                  <Button variant="secondary" size="sm" type="button" onClick={() => startPay(card.id)}>
                    Ghi một lần trả
                  </Button>
                  <ActionTooltip label="Sửa">
                    <button
                      type="button"
                      aria-label={`Sửa thẻ ${card.name}`}
                      onClick={() => startEdit(card.id)}
                      className="flex size-11 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-info)]"
                    >
                      <Pencil size={17} />
                    </button>
                  </ActionTooltip>
                  <ActionTooltip label="Xoá">
                    <button
                      type="button"
                      aria-label={`Xoá thẻ ${card.name}`}
                      onClick={() => setDeleting(card)}
                      className="flex size-11 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)]"
                    >
                      <Trash2 size={17} />
                    </button>
                  </ActionTooltip>
                </div>
              </Card>
            )
          })
        ) : (
          <Card label="Nợ thẻ tín dụng" className="min-w-0 flex-[1_1_300px]">
            <p className="text-[13.5px] leading-[1.6] text-[var(--ob-color-text-muted)]">
              Chưa có thẻ tín dụng nào. Thêm thẻ đầu tiên để theo dõi dư nợ và hạn trả.
            </p>
          </Card>
        )}

        <Card tone="soft" label="Nhắc trả nợ" className="min-w-0 flex-[1_1_300px]">
          <p className="text-[13.5px] leading-[1.6] text-[var(--ob-color-text-muted)]">
            Trả đủ và đúng hạn để tránh mất lãi phát sinh trên dư nợ thẻ tín dụng.
          </p>
        </Card>
      </div>
      <AddCreditCardForm onAdd={onAddCard} existingNames={cardNames} />
      <PayCreditCardModal
        card={cards.find((c) => c.id === payingId) ?? null}
        onOpenChange={(open) => !open && setPayingId(null)}
        onPay={(id, amount) => {
          const paid = onPayCard(id, amount)
          if (paid) setPayingId(null)
          return paid
        }}
      />
      <EditCreditCardModal
        card={cards.find((c) => c.id === editingId) ?? null}
        existingNames={cardNames}
        onOpenChange={(open) => !open && setEditingId(null)}
        onSave={(updated, balanceEdited) => {
          if (editingId) onUpdateCard(editingId, updated, balanceEdited)
          setEditingId(null)
        }}
      />
      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Xoá thẻ tín dụng?"
        description={
          <>
            Xoá thẻ &quot;<strong>{deleting?.name}</strong>&quot; sẽ không thể hoàn tác.
          </>
        }
        confirmLabel="Xoá"
        destructive
        onConfirm={() => {
          if (deleting) onRemoveCard(deleting.id)
        }}
      />
    </div>
  )
}

export { CreditCardsTab }
