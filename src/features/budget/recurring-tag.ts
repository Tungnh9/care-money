import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { TagSnapshot } from "@/lib/budget/types"

// Nhãn của khoản chi ghi từ 1 khoản định kỳ. Mẫu lưu bản chụp nhãn lúc tạo/sửa mẫu; tới lúc ghi, nhãn cùng tên còn bật
// trong Cài đặt thì chụp bản hiện tại (emoji/màu đổi sau khi tạo mẫu) — như 1 khoản chi ghi tay hôm nay. Nhãn đã tắt
// hay đã xoá thì giữ bản chụp của mẫu: khoản chi vẫn mang đúng nhãn người dùng đã chọn cho mẫu.
function resolveRecurringTag(tag: TagSnapshot | null, tags: BudgetTag[]): TagSnapshot | null {
  if (!tag) return null
  const active = tags.find((t) => t.on && t.label === tag.label)
  return active ? { label: active.label, emoji: active.emoji, tint: active.tint } : tag
}

export { resolveRecurringTag }
