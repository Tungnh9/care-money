"use client"

import { useState } from "react"
import { Check, Pencil, Plus, Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { formatMoney } from "@/lib/format"
import { formatShortDayKey } from "@/lib/date"
import { sameRecurring, UNTAGGED_EMOJI, type RecurringStatus } from "@/lib/budget/budget-calculations"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense, TagSnapshot } from "@/lib/budget/types"
import { RecordRecurringModal } from "./record-recurring-modal"
import { RecurringExpenseModal, type RecurringExpenseInput } from "./recurring-expense-modal"
import { resolveRecurringTag } from "../recurring-tag"

interface RecurringExpensesCardProps {
  // Đã xếp sẵn theo hạn (recurringStatusForMonth của tháng này).
  statuses: RecurringStatus[]
  tags: BudgetTag[]
  // onAdd/onUpdate/onRecord trả true khi đã ghi xong — hộp chỉ đóng khi true (hook tự báo toast mọi nhánh lỗi).
  onAdd: (input: RecurringExpenseInput) => boolean
  // Sửa / xoá / ghi nhận đúng bản chụp mẫu lúc mở hộp — hook so với bản đang lưu, lệch thì từ chối.
  onUpdate: (template: RecurringExpense, input: RecurringExpenseInput) => boolean
  onRemove: (template: RecurringExpense) => void
  onRecord: (template: RecurringExpense, input: { amount: number; tag: TagSnapshot | null }) => boolean
}

function RecurringExpensesCard({ statuses, tags, onAdd, onUpdate, onRemove, onRecord }: RecurringExpensesCardProps) {
  const { hidden } = useMoneyVisibility()
  // Hộp thêm/sửa: null = đóng; template null = thêm mới, có = sửa đúng bản chụp lúc bấm Sửa.
  const [editor, setEditor] = useState<{ template: RecurringExpense | null } | null>(null)
  const [recording, setRecording] = useState<RecurringExpense | null>(null)
  // Như ExpenseListCard: giữ bản chụp mẫu lúc bấm thùng rác; mẫu đó không còn y nguyên trong danh sách hiện tại (tab
  // khác vừa xoá, sửa, hay 1 mẫu mới lấy lại id) thì hộp xác nhận tự đóng.
  const [deletingSnapshot, setDeletingSnapshot] = useState<RecurringExpense | null>(null)
  const deleting =
    deletingSnapshot && statuses.some((s) => sameRecurring(s.template, deletingSnapshot)) ? deletingSnapshot : null

  // Sửa / Xoá ở góc trên phải của ô; -mr/-mt để vùng bấm 36px không đẩy ô to ra.
  function renderActions(template: RecurringExpense) {
    return (
      <div className="-mt-1 -mr-1 flex flex-none items-center">
        <ActionTooltip label="Sửa">
          <button
            type="button"
            aria-label={`Sửa khoản định kỳ ${template.name}`}
            onClick={() => setEditor({ template })}
            className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-action)]"
          >
            <Pencil size={17} />
          </button>
        </ActionTooltip>
        <ActionTooltip label="Xoá">
          <button
            type="button"
            aria-label={`Xoá khoản định kỳ ${template.name}`}
            onClick={() => setDeletingSnapshot(template)}
            className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)]"
          >
            <Trash2 size={17} />
          </button>
        </ActionTooltip>
      </div>
    )
  }

  return (
    <Card
      label="Khoản chi định kỳ"
      action={
        <Button variant="secondary" size="sm" type="button" onClick={() => setEditor({ template: null })}>
          <Plus size={15} aria-hidden />
          Thêm
        </Button>
      }
      className="min-w-0 w-full"
    >
      {statuses.length ? (
        // Đo theo bề rộng của chính Card: hẹp (điện thoại, Card chung hàng) thì 1 cột, từ @xl (nội dung ≥ 576px) 2 cột.
        <ul className="grid grid-cols-1 gap-2 @xl:grid-cols-2">
          {statuses.map(({ template, recorded, due }) => {
            // Như hộp Ghi: nhãn theo Cài đặt bây giờ (emoji/màu đổi sau khi tạo mẫu) — đúng nhãn sẽ ghi ra khoản chi.
            const tag = resolveRecurringTag(template.tag, tags)
            return (
              // Mọi ô cùng 1 khung, không tự xuống dòng theo độ dài chữ (trước đây ô có "Đã ghi"/"Đến hạn" bị đẩy
              // xuống dòng còn ô chỉ có nút Ghi thì không, nên các ô lệch nhau): hàng trên là icon + tên + số tiền/hạn +
              // Sửa/Xoá, hàng dưới luôn sát đáy ô và cao bằng nút — trạng thái bên trái, nút Ghi bên phải.
              <li
                key={template.id}
                data-testid="recurring-row"
                className="flex flex-col justify-between gap-1 rounded-[var(--ob-radius-md)] bg-[var(--ob-color-surface-sunken)] px-3 py-[10px]"
              >
                <div className="flex items-start gap-3">
                  <span
                    className="flex size-10 flex-none items-center justify-center rounded-full text-[21px] leading-none"
                    style={{ background: tag?.tint ?? "var(--ob-color-surface)" }}
                  >
                    {tag?.emoji ?? UNTAGGED_EMOJI}
                  </span>
                  <div className="min-w-0 flex-1 self-center">
                    <div className="text-sm font-bold wrap-anywhere">{template.name}</div>
                    <div className="mt-0.5 text-[12.5px] text-[var(--ob-color-text-subtle)]">
                      <span className="[font-family:var(--ob-font-num)]">{formatMoney(template.amount, hidden)}</span>
                      {template.dueDay ? ` · hạn ngày ${template.dueDay}` : null}
                    </div>
                  </div>
                  {renderActions(template)}
                </div>
                {/* Thụt vào bằng icon + khoảng cách (40 + 12px) để trạng thái thẳng cột với tên. */}
                <div className="flex min-h-[var(--ob-hit-min)] items-center justify-between gap-2 pl-[52px]">
                  {recorded ? (
                    <span className="flex items-center gap-1 text-[13px] font-semibold text-[var(--ob-color-income)]">
                      <Check size={15} aria-hidden />
                      {`Đã ghi ${formatShortDayKey(recorded.dayKey)}`}
                    </span>
                  ) : due ? (
                    <span className="text-[12.5px] font-semibold text-[var(--ob-color-expense)]">Đến hạn</span>
                  ) : (
                    <span />
                  )}
                  {recorded ? null : (
                    <Button
                      variant="primary"
                      size="sm"
                      type="button"
                      aria-label={`Ghi ${template.name}`}
                      onClick={() => setRecording(template)}
                    >
                      Ghi
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-[13.5px] text-[var(--ob-color-text-subtle)]">
          Chưa có khoản định kỳ nào. Thêm tiền nhà, internet, các gói đăng ký… để mỗi tháng chỉ cần bấm Ghi.
        </p>
      )}

      {editor ? (
        <RecurringExpenseModal
          key={editor.template?.id ?? "new"}
          template={editor.template}
          tags={tags}
          onOpenChange={(open) => !open && setEditor(null)}
          onSave={(input) => (editor.template ? onUpdate(editor.template, input) : onAdd(input))}
        />
      ) : null}
      {recording ? (
        <RecordRecurringModal
          key={recording.id}
          template={recording}
          tags={tags}
          onOpenChange={(open) => !open && setRecording(null)}
          onRecord={onRecord}
        />
      ) : null}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeletingSnapshot(null)}
        title="Xoá khoản định kỳ?"
        description={
          deleting ? (
            <>
              Xoá mẫu &quot;<strong>{deleting.name}</strong>&quot; khỏi danh sách định kỳ. Các khoản chi đã ghi từ mẫu
              này vẫn giữ nguyên.
            </>
          ) : null
        }
        confirmLabel="Xoá"
        destructive
        onConfirm={() => {
          if (deleting) onRemove(deleting)
        }}
      />
    </Card>
  )
}

export { RecurringExpensesCard }
