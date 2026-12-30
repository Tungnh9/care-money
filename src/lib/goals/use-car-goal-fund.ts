"use client"

import { useCallback, useEffect, useState } from "react"

import { toast } from "sonner"
import { useStorageSync } from "@/lib/use-storage-sync"
import { CAR_GOAL_FUND_KEY, getCarGoalFundId, setCarGoalFundId } from "@/lib/goals/car-goal-storage"
import type { EntityId } from "@/lib/entity-id"

// `fundId` là giá trị lưu thô — có thể là TÊN quỹ lưu từ trước khi quỹ có id; tìm quỹ bằng findCarGoalFund.
function useCarGoalFund() {
  const [fundId, setFundId] = useState<string | null>(null)

  useEffect(() => {
    // localStorage không có lúc SSR, chỉ đọc được thật sau khi mount trên client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFundId(getCarGoalFundId())
  }, [])

  // Nhập file, tải xuống hay tab khác đều có thể đổi liên kết.
  const reload = useCallback(() => setFundId(getCarGoalFundId()), [])
  useStorageSync(CAR_GOAL_FUND_KEY, reload)

  // Ghi trước, đổi state sau: không ghi được (bộ nhớ đầy) thì báo và giữ nguyên quỹ đang gắn, thay vì văng lỗi khỏi
  // handler mà người dùng không thấy gì.
  const selectFund = useCallback((id: EntityId | null) => {
    try {
      setCarGoalFundId(id)
    } catch {
      toast.error("Không thể lưu quỹ đã chọn. Vui lòng thử lại.")
      return
    }
    setFundId(id)
  }, [])

  return { fundId, selectFund }
}

export { useCarGoalFund }
