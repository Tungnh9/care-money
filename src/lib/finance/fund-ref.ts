import type { EntityId } from "@/lib/entity-id"
import type { SavingsFund } from "@/lib/finance/types"

// 1 bản ghi lịch sử trỏ tới quỹ tiết kiệm (lần tất toán, lần bán vàng/bạc): id quỹ (null — quỹ đã bị xoá) kèm tên
// quỹ chụp lúc ghi.
interface FundRef {
  fundId: EntityId | null
  fundName: string
}

// Tên quỹ để hiện cạnh bản ghi: quỹ còn thì tên HIỆN TẠI (đã đổi tên vẫn đúng, không phải ghi lại lịch sử), quỹ đã xoá
// thì tên chụp lúc ghi kèm cờ để hiện "(đã xoá)". Quỹ mới trùng tên quỹ đã xoá có id khác nên không bao giờ nhận lịch sử cũ.
function resolveFundRef(
  ref: FundRef,
  savings: Pick<SavingsFund, "id" | "name">[]
): { fundName: string; fundDeleted: boolean } {
  const fund = ref.fundId === null ? undefined : savings.find((f) => f.id === ref.fundId)
  return fund ? { fundName: fund.name, fundDeleted: false } : { fundName: ref.fundName, fundDeleted: true }
}

export { resolveFundRef, type FundRef }
