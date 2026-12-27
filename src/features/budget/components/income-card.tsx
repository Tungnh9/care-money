"use client"

import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { formatMoney } from "@/lib/format"
import { formatShortDayKey } from "@/lib/date"
import { signedMoney } from "@/lib/finance/finance-calculations"
import { INCOME_SOURCES, sameIncome } from "@/lib/budget/budget-calculations"
import type { Income } from "@/lib/budget/types"
import { AddIncomeModal, type AddIncomeInput } from "./add-income-modal"

interface IncomeCardProps {
  // Các khoản thu ngoài lương của tháng này (nơi gọi đã lọc theo tháng); thẻ tự xếp mới nhất trước.
  incomes: Income[]
  // Trả true khi khoản thu đã được ghi; chỉ khi đó hộp ghi mới đóng.
  onAdd: (input: AddIncomeInput) => boolean
  // Nhận đúng khoản thu đang hiện trong hộp xác nhận — hook so với bản đang lưu trước khi xoá.
  onRemove: (income: Income) => void
}

// Thẻ chỉ là danh sách + tổng; ô nhập nằm trong hộp mở từ nút "Thêm" (như thẻ "Khoản chi định kỳ" đứng cạnh) để 2 thẻ
// cùng hàng gọn và cao xấp xỉ nhau.
function IncomeCard({ incomes, onAdd, onRemove }: IncomeCardProps) {
  const { hidden } = useMoneyVisibility()
  const [adding, setAdding] = useState(false)
  // Như danh sách khoản chi: thùng rác chỉ mở hộp xác nhận, giữ bản chụp khoản thu lúc bấm; khoản đó không còn y
  // nguyên trong danh sách (tab khác vừa xoá, hay 1 khoản mới lấy lại id) thì hộp tự đóng.
  const [deletingSnapshot, setDeletingSnapshot] = useState<Income | null>(null)
  const deleting = deletingSnapshot && incomes.some((i) => sameIncome(i, deletingSnapshot)) ? deletingSnapshot : null

  // Mới nhất trước: ngày giảm dần, cùng ngày thì khoản ghi sau (id lớn hơn) trước.
  const sorted = [...incomes].sort((a, b) => b.dayKey.localeCompare(a.dayKey) || b.id - a.id)
  const total = incomes.reduce((sum, i) => sum + i.amount, 0)

  return (
    <Card
      label="Thu nhập khác tháng này"
      action={
        // Chữ trên nút là "Thêm" như thẻ định kỳ cạnh bên; tên đọc ra nói rõ thêm gì để 2 nút không trùng tên.
        <Button variant="secondary" size="sm" type="button" aria-label="Thêm khoản thu" onClick={() => setAdding(true)}>
          <Plus size={15} aria-hidden />
          Thêm
        </Button>
      }
      className="min-w-0"
    >
      {sorted.length ? (
        <div>
          {sorted.map((income) => {
            const { label, emoji } = INCOME_SOURCES[income.source]
            const day = formatShortDayKey(income.dayKey)
            return (
              <div
                key={income.id}
                data-testid="income-row"
                className="flex items-center gap-3 border-b border-[var(--ob-color-border)] py-[10px] first:pt-0"
              >
                {/* Card hẹp (điện thoại) thì bỏ huy hiệu emoji để cột chữ không bị ép — như khối Chốt sổ. */}
                <span
                  aria-hidden="true"
                  className="hidden size-9 flex-none items-center justify-center rounded-full bg-[var(--ob-color-income-soft)] text-[19px] leading-none @xs:flex"
                >
                  {emoji}
                </span>
                {/* Nhãn và số tiền chung 1 cột tự xuống dòng như danh sách khoản chi: hàng hẹp thì số tiền xuống dưới
                    nhãn, căn phải, thay vì đẩy nút Xoá ra khỏi hàng. */}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
                  <div className="min-w-0 flex-[1_1_8rem]">
                    <div data-income-source={income.source} className="text-sm font-bold">
                      {label}
                    </div>
                    <div className="mt-0.5 text-[12.5px] text-[var(--ob-color-text-subtle)] wrap-anywhere">
                      {income.note ? `${day} · ${income.note}` : day}
                    </div>
                  </div>
                  <div
                    className="ml-auto min-w-0 text-right wrap-anywhere [font-family:var(--ob-font-num)] text-sm font-bold"
                    style={{ color: "var(--ob-color-income)" }}
                  >
                    {signedMoney(income.amount, hidden)}
                  </div>
                </div>
                <ActionTooltip label="Xoá">
                  <button
                    type="button"
                    aria-label={`Xoá khoản thu ${label}`}
                    onClick={() => setDeletingSnapshot(income)}
                    className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)]"
                  >
                    <Trash2 size={17} />
                  </button>
                </ActionTooltip>
              </div>
            )
          })}
          <div className="flex flex-wrap items-center justify-between gap-x-3 pt-[10px] text-sm">
            <span className="font-semibold">Tổng thu khác</span>
            <span
              className="ml-auto [font-family:var(--ob-font-num)] font-bold wrap-anywhere"
              style={{ color: "var(--ob-color-income)" }}
            >
              {formatMoney(total, hidden)}
            </span>
          </div>
        </div>
      ) : (
        <p className="text-[13.5px] text-[var(--ob-color-text-subtle)]">
          Chưa có khoản thu nào ngoài lương trong tháng này.
        </p>
      )}

      {adding ? <AddIncomeModal onOpenChange={(open) => !open && setAdding(false)} onAdd={onAdd} /> : null}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeletingSnapshot(null)}
        title="Xoá khoản thu?"
        description={
          deleting ? (
            <>
              Xoá khoản thu &quot;<strong>{INCOME_SOURCES[deleting.source].label}</strong>&quot;{" "}
              {formatMoney(deleting.amount, hidden)} ({formatShortDayKey(deleting.dayKey)}) sẽ không thể hoàn tác.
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

export { IncomeCard }
