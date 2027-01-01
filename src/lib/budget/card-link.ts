import type { CardLink, CardLinkKind } from "@/lib/budget/types"
import type { EntityId } from "@/lib/entity-id"
import type { CreditCard } from "@/lib/finance/types"

const CARD_SWIPE_TAG_LABEL = "Quẹt thẻ"
const CARD_SWIPE_TAG_EMOJI = "🧾"
const CARD_PAYMENT_TAG_LABEL = "Trả nợ thẻ"

// Chỉ 2 nhãn này mới gắn khoản chi với 1 thẻ; mọi nhãn khác (kể cả không nhãn) là khoản chi thường.
function cardLinkKindForTag(label: string | null | undefined): CardLinkKind | null {
  if (label === CARD_SWIPE_TAG_LABEL) return "swipe"
  if (label === CARD_PAYMENT_TAG_LABEL) return "payment"
  return null
}

// Độ lệch nợ thẻ khi số tiền khoản chi đổi `amountChange`: quẹt làm nợ tăng, trả làm nợ giảm.
// `amountChange` âm (sửa giảm, hoặc xoá) thì đảo chiều theo.
function cardDebtDelta(kind: CardLinkKind, amountChange: number): number {
  return kind === "swipe" ? amountChange : -amountChange
}

// Thẻ mà 1 khoản chi gắn thẻ đang trỏ tới, trong danh sách thẻ hiện có. undefined: thẻ đã bị xoá (`cardId` null, hay
// không còn thẻ nào mang id đó) — 1 thẻ mới trùng tên có id khác nên không bao giờ khớp.
function linkedCard<T extends { id: EntityId }>(link: CardLink, cards: T[]): T | undefined {
  return link.cardId === null ? undefined : cards.find((c) => c.id === link.cardId)
}

// Dòng thẻ hiện dưới 1 khoản chi gắn thẻ (và là chữ để tìm): tên HIỆN TẠI của thẻ — đổi tên thẻ thì dòng đổi theo.
function cardLinkLabel(link: CardLink, cards: Pick<CreditCard, "id" | "name">[]): string {
  const card = linkedCard(link, cards)
  return card ? `Thẻ ${card.name}` : "Thẻ đã xoá"
}

export {
  CARD_SWIPE_TAG_LABEL,
  CARD_SWIPE_TAG_EMOJI,
  CARD_PAYMENT_TAG_LABEL,
  cardLinkKindForTag,
  cardDebtDelta,
  linkedCard,
  cardLinkLabel,
}
