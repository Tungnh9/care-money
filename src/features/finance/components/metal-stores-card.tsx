"use client"

import { useState } from "react"
import { Pencil, Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Card } from "@/components/ui/card"
import { Field } from "@/components/ui/field"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { AddMetalStoreForm } from "./add-metal-store-form"
import { EditMetalStoreModal } from "./edit-metal-store-modal"
import type { EntityId } from "@/lib/entity-id"
import type { MetalPurchaseBase, MetalStore, MetalStoreInput } from "@/lib/finance/types"
import type { MetalDisplay } from "../metal-config"

interface MetalStoresCardProps {
  metal: MetalDisplay
  stores: MetalStore[]
  purchases: Pick<MetalPurchaseBase, "store">[]
  // Các lần mua còn giữ (chưa tặng/bán hết). Cửa hàng chỉ còn lần mua đã tặng/bán hết vẫn không xoá được —
  // lịch sử còn trỏ tới — nhưng tooltip nói rõ lý do đó. Không truyền thì coi như mọi lần mua đều còn giữ.
  heldPurchases?: Pick<MetalPurchaseBase, "store">[]
  // Các lần mua đã có lần bán: cửa hàng chỉ còn lần mua đã lấy ra hết thì tooltip nhắc đúng Lịch sử bán.
  soldPurchases?: Pick<MetalPurchaseBase, "store">[]
  // Các lần mua đã có lần tặng; không truyền thì coi như lần mua đã lấy ra hết là do tặng.
  giftedPurchases?: Pick<MetalPurchaseBase, "store">[]
  onAdd: (store: MetalStoreInput) => void
  onUpdate: (id: EntityId, store: MetalStoreInput) => void
  onRemove: (id: EntityId) => void
  onSetPrice: (id: EntityId, price: string) => void
}

function MetalStoresCard({
  metal,
  stores,
  purchases,
  heldPurchases = purchases,
  soldPurchases = [],
  giftedPurchases = purchases,
  onAdd,
  onUpdate,
  onRemove,
  onSetPrice,
}: MetalStoresCardProps) {
  // Hộp "Sửa" giữ id cửa hàng đang mở — cửa hàng đổi tên ở tab khác thì hộp vẫn mở đúng cửa hàng đó.
  const [editingId, setEditingId] = useState<EntityId | null>(null)
  // Bản chụp cửa hàng lúc bấm Xoá — hộp xác nhận vẫn gọi đúng tên dù cửa hàng vừa đổi ở tab khác.
  const [deleting, setDeleting] = useState<MetalStore | null>(null)
  const storeNames = stores.map((store) => store.name)

  function isInUse(name: string) {
    return purchases.some((p) => p.store === name)
  }

  function removeBlockedReason(name: string) {
    if (heldPurchases.some((p) => p.store === name)) {
      return `Không thể xoá — vẫn còn giao dịch mua ${metal.noun} gắn với cửa hàng này.`
    }
    const sold = soldPurchases.some((p) => p.store === name)
    const gifted = giftedPurchases.some((p) => p.store === name)
    const [verb, history] = !sold
      ? ["tặng", "Lịch sử tặng"]
      : gifted
        ? ["tặng và bán", "Lịch sử tặng và Lịch sử bán"]
        : ["bán", "Lịch sử bán"]
    return `Không thể xoá — các lần mua ${metal.noun} ở cửa hàng này đã ${verb} hết nhưng vẫn còn trong ${history}.`
  }

  return (
    <Card label="Giá thị trường hôm nay">
      {stores.length ? (
        <>
          {/* Nhãn cột — ẩn ở màn hẹp vì mỗi dòng tự xuống dòng (flex-wrap), lúc đó nhãn không còn
              thẳng hàng với ô tương ứng nữa. */}
          <div className="mb-1 hidden items-center gap-3 text-[11px] font-semibold tracking-[var(--ob-track-micro)] text-[var(--ob-color-text-subtle)] uppercase sm:flex">
            <div className="min-w-0 flex-1">Cửa hàng</div>
            <div className="w-[200px] flex-none">{`Giá hôm nay (mỗi ${metal.unit})`}</div>
            <div className="w-[84px] flex-none" />
          </div>
          {stores.map((store) => {
            const inUse = isInUse(store.name)
            return (
              <div
                key={store.id}
                className="flex flex-wrap items-center gap-3 border-b border-[var(--ob-color-border)] py-[10px] last:border-b-0"
              >
                <div className="min-w-0 flex-1 text-[14px] font-bold">{store.name}</div>
                <Field
                  className="w-[200px] flex-none"
                  numeric
                  group
                  suffix="đ"
                  value={store.price}
                  onChange={(e) => onSetPrice(store.id, e.target.value)}
                  // Field bọc ô trong <label> chỉ chứa hậu tố "đ" và nhãn cột ẩn dưới sm → đặt tên riêng.
                  // Không bắt đầu bằng "Giá hôm nay" để không lẫn với ô cùng tên của form thêm cửa hàng.
                  aria-label={`Giá ${store.name} hôm nay (mỗi ${metal.unit})`}
                />
                <div className="flex flex-none items-center gap-1">
                  <ActionTooltip label="Sửa">
                    <button
                      type="button"
                      aria-label={`Sửa ${store.name}`}
                      onClick={() => setEditingId(store.id)}
                      className="flex size-11 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-info)]"
                    >
                      <Pencil size={17} />
                    </button>
                  </ActionTooltip>
                  <ActionTooltip label="Xoá" disabledReason={inUse ? removeBlockedReason(store.name) : undefined}>
                    <button
                      type="button"
                      aria-label={`Xoá ${store.name}`}
                      disabled={inUse}
                      onClick={() => setDeleting(store)}
                      className="flex size-11 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Trash2 size={17} />
                    </button>
                  </ActionTooltip>
                </div>
              </div>
            )
          })}
        </>
      ) : (
        <p className="text-[13.5px] leading-[1.6] text-[var(--ob-color-text-muted)]">
          Chưa có cửa hàng nào. Thêm cửa hàng đầu tiên để bắt đầu theo dõi giá.
        </p>
      )}
      <AddMetalStoreForm metal={metal} onAdd={onAdd} existingNames={storeNames} />
      <EditMetalStoreModal
        store={stores.find((s) => s.id === editingId) ?? null}
        existingNames={storeNames}
        onOpenChange={(open) => !open && setEditingId(null)}
        onSave={(updated) => {
          if (editingId) onUpdate(editingId, updated)
          setEditingId(null)
        }}
      />
      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Xoá cửa hàng?"
        description={
          <>
            Xoá &quot;<strong>{deleting?.name}</strong>&quot; sẽ không thể hoàn tác.
          </>
        }
        confirmLabel="Xoá"
        destructive
        onConfirm={() => {
          if (deleting) onRemove(deleting.id)
        }}
      />
    </Card>
  )
}

export { MetalStoresCard }
