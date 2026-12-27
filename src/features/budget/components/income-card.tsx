"use client"

import { useState } from "react"
import { Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Field } from "@/components/ui/field"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { formatMoney } from "@/lib/format"
import { formatShortDayKey } from "@/lib/date"
import { signedMoney } from "@/lib/finance/finance-calculations"
import { cn } from "@/lib/utils"
import {
  BUDGET_AMOUNT_LIMIT_HINT,
  exceedsBudgetAmountLimit,
  INCOME_SOURCES,
  sameIncome,
} from "@/lib/budget/budget-calculations"
import type { Income, IncomeSource } from "@/lib/budget/types"

// Thứ tự nút chọn nguồn = thứ tự key trong INCOME_SOURCES.
const SOURCES = Object.keys(INCOME_SOURCES) as IncomeSource[]

interface IncomeCardProps {
  // Các khoản thu ngoài lương của tháng này (nơi gọi đã lọc theo tháng); thẻ tự xếp mới nhất trước.
  incomes: Income[]
  // Trả true khi khoản thu đã được ghi; chỉ khi đó thẻ mới xoá ô nhập.
  onAdd: (input: { amount: number; source: IncomeSource; note?: string }) => boolean
  // Nhận đúng khoản thu đang hiện trong hộp xác nhận — hook so với bản đang lưu trước khi xoá.
  onRemove: (income: Income) => void
}

function IncomeCard({ incomes, onAdd, onRemove }: IncomeCardProps) {
  const { hidden } = useMoneyVisibility()
  const [amount, setAmount] = useState("")
  // Chưa chọn nguồn thì chưa ghi được: không đoán thay người dùng khoản tiền này từ đâu ra.
  const [source, setSource] = useState<IncomeSource | null>(null)
  const [note, setNote] = useState("")
  // Như danh sách khoản chi: thùng rác chỉ mở hộp xác nhận, giữ bản chụp khoản thu lúc bấm; khoản đó không còn y
  // nguyên trong danh sách (tab khác vừa xoá, hay 1 khoản mới lấy lại id) thì hộp tự đóng.
  const [deletingSnapshot, setDeletingSnapshot] = useState<Income | null>(null)
  const deleting = deletingSnapshot && incomes.some((i) => sameIncome(i, deletingSnapshot)) ? deletingSnapshot : null

  const tooLarge = exceedsBudgetAmountLimit(amount)
  const amountNumber = Number(amount) || 0
  // Mới nhất trước: ngày giảm dần, cùng ngày thì khoản ghi sau (id lớn hơn) trước.
  const sorted = [...incomes].sort((a, b) => b.dayKey.localeCompare(a.dayKey) || b.id - a.id)
  const total = incomes.reduce((sum, i) => sum + i.amount, 0)

  function handleSubmit() {
    if (source === null) return
    const saved = onAdd({ amount: amountNumber, source, note: note.trim() || undefined })
    if (!saved) return
    setAmount("")
    setSource(null)
    setNote("")
  }

  return (
    <Card label="Thu nhập khác tháng này" className="min-w-0">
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
      <div className="mt-4">
        <Button
          variant="primary"
          size="sm"
          type="button"
          disabled={!amountNumber || tooLarge || source === null}
          onClick={handleSubmit}
        >
          Ghi khoản thu
        </Button>
      </div>

      {sorted.length ? (
        <div className="mt-5 border-t border-[var(--ob-color-border)]">
          {sorted.map((income) => {
            const { label, emoji } = INCOME_SOURCES[income.source]
            const day = formatShortDayKey(income.dayKey)
            return (
              <div
                key={income.id}
                data-testid="income-row"
                className="flex items-center gap-3 border-b border-[var(--ob-color-border)] py-[10px]"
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
        <p className="mt-4 text-[13.5px] text-[var(--ob-color-text-subtle)]">
          Chưa có khoản thu nào ngoài lương trong tháng này.
        </p>
      )}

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
