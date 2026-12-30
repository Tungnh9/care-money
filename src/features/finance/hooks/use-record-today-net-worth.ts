"use client"

import { useCallback, useEffect, useState } from "react"

import { useStorageSync } from "@/lib/use-storage-sync"
import { summarizeFinance } from "@/lib/finance/finance-calculations"
import { FINANCE_STORAGE_KEY, getStoredFinance } from "@/lib/finance/finance-storage"

// Ghi điểm tài sản ròng của hôm nay lúc mở trang Tài chính và mỗi lần finance-data đổi trong lúc trang còn mở (thêm
// quỹ, trả thẻ, sửa giá vàng… ở trang này, ở tab khác, hay 1 lần nạp bản sao). Số lấy từ finance-data ĐANG LƯU, đọc
// tươi ngay lúc ghi — không từ số trên màn hình: effect đầu tiên chạy trước khi useFinance của trang kịp hydrate (màn
// hình còn số mặc định 0); đọc tươi thì vẫn ghi đúng số thật mà không phải chờ cờ hydrated. recordSnapshot bỏ qua lần
// ghi trùng số (appendSnapshot trả nguyên mảng) và nuốt lỗi bộ nhớ đầy (CLAUDE.md §3 (6)), nên effect này không bao
// giờ văng lỗi ra React. Gọi SAU useNetWorthHistory() trong cùng component: effect ghi chạy sau effect hydrate của
// nó, nên nối vào lịch sử thật chứ không ghi đè.
function useRecordTodayNetWorth(recordSnapshot: (net: number, savingsTotal: number) => void) {
  // Tăng 1 mỗi lần finance-data đổi, chỉ để effect bên dưới chạy lại: reload của useStorageSync chỉ được đọc/đổi
  // state, không được ghi storage, nên lần ghi nằm trong effect.
  const [financeVersion, setFinanceVersion] = useState(0)
  const reload = useCallback(() => setFinanceVersion((version) => version + 1), [])
  useStorageSync(FINANCE_STORAGE_KEY, reload)

  useEffect(() => {
    const { net, savingsTotal } = summarizeFinance(getStoredFinance())
    recordSnapshot(net, savingsTotal)
  }, [recordSnapshot, financeVersion])
}

export { useRecordTodayNetWorth }
