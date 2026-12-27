"use client"

import { useCallback, useEffect, useState } from "react"

import { toast } from "sonner"
import { useStorageSync } from "@/lib/use-storage-sync"
import { CAR_GOAL_FUND_KEY, getCarGoalFundName, setCarGoalFundName } from "@/lib/goals/car-goal-storage"

function useCarGoalFund() {
  const [fundName, setFundName] = useState<string | null>(null)

  useEffect(() => {
    // localStorage không có lúc SSR, chỉ đọc được thật sau khi mount trên client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFundName(getCarGoalFundName())
  }, [])

  // Xoá/đổi tên quỹ ở trang Tài chính, nhập file, tải xuống hay tab khác đều có thể đổi liên kết.
  const reload = useCallback(() => setFundName(getCarGoalFundName()), [])
  useStorageSync(CAR_GOAL_FUND_KEY, reload)

  // Ghi trước, đổi state sau: không ghi được (bộ nhớ đầy) thì báo và giữ nguyên quỹ đang gắn, thay vì văng lỗi khỏi
  // handler mà người dùng không thấy gì.
  const selectFund = useCallback((name: string | null) => {
    try {
      setCarGoalFundName(name)
    } catch {
      toast.error("Không thể lưu quỹ đã chọn. Vui lòng thử lại.")
      return
    }
    setFundName(name)
  }, [])

  return { fundName, selectFund }
}

export { useCarGoalFund }
