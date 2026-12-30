import { notifyDataChanged } from "@/lib/data-change-bus"
import { legacyEntityId, type EntityId } from "@/lib/entity-id"

// Giữ tên key cũ: đổi key thì dấu vân tay sao lưu đổi ngay sau khi nâng cấp và phải dọn key cũ. Giá trị là id quỹ —
// máy lưu từ trước khi quỹ có id còn giữ TÊN quỹ, findCarGoalFund khớp được cả 2.
const CAR_GOAL_FUND_KEY = "car-goal-fund-name"

function getCarGoalFundId(): string | null {
  try {
    return window.localStorage.getItem(CAR_GOAL_FUND_KEY)
  } catch {
    return null
  }
}

function setCarGoalFundId(id: string | null) {
  if (id === null) window.localStorage.removeItem(CAR_GOAL_FUND_KEY)
  else window.localStorage.setItem(CAR_GOAL_FUND_KEY, id)
  notifyDataChanged()
}

// Quỹ đang gắn mục tiêu mua xe: quỹ có id bằng liên kết; không có thì liên kết là tên lưu từ trước khi quỹ có id —
// khớp quỹ mang id dựng từ đúng tên đó (đổi tên sau khi nâng cấp vẫn giữ id cũ nên vẫn khớp). Quỹ đã xoá, hay quỹ
// tạo sau trùng tên 1 quỹ cũ đã xoá (id ngẫu nhiên), không khớp — nên đổi tên/xoá quỹ không phải ghi lại key này.
function findCarGoalFund<T extends { id: EntityId }>(savings: T[], link: string | null): T | undefined {
  if (!link) return undefined
  return savings.find((f) => f.id === link) ?? savings.find((f) => f.id === legacyEntityId(link))
}

export { CAR_GOAL_FUND_KEY, findCarGoalFund, getCarGoalFundId, setCarGoalFundId }
