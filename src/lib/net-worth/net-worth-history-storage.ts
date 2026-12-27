import { z } from "zod"

import { notifyDataChanged } from "@/lib/data-change-bus"
import { safeArray } from "@/lib/safe-array"

interface NetWorthSnapshot {
  date: string // dayKey "YYYY-MM-DD"
  net: number
  savingsTotal: number
}

type NetWorthHistory = NetWorthSnapshot[]

const NET_WORTH_HISTORY_KEY = "net-worth-history"
const DEFAULT_NET_WORTH_HISTORY: NetWorthHistory = []

const netWorthSnapshotSchema: z.ZodType<NetWorthSnapshot> = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  net: z.number(),
  savingsTotal: z.number(),
})

// Tách riêng để data-transfer.ts (import/export/đồng bộ cloud) dùng lại đúng 1 quy tắc lọc
// từng phần tử, thay vì tự viết lại logic validate ở nơi khác. Xếp lại theo ngày tăng dần (sort ổn định — 2 điểm
// cùng ngày giữ thứ tự gốc): biểu đồ, dự báo và appendSnapshot coi điểm cuối là mới nhất, mà bản sao sửa tay hay
// lịch sử đã lỡ ghi lệch (điểm hôm nay nối sau 1 điểm ngày tương lai) không theo thứ tự đó. date luôn đúng dạng
// YYYY-MM-DD nên so chuỗi là so ngày.
function parseNetWorthHistory(value: unknown): NetWorthHistory {
  return safeArray(netWorthSnapshotSchema, value).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

function getStoredNetWorthHistory(): NetWorthHistory {
  try {
    const raw = window.localStorage.getItem(NET_WORTH_HISTORY_KEY)
    if (!raw) return DEFAULT_NET_WORTH_HISTORY
    return parseNetWorthHistory(JSON.parse(raw))
  } catch {
    return DEFAULT_NET_WORTH_HISTORY
  }
}

function setStoredNetWorthHistory(history: NetWorthHistory) {
  window.localStorage.setItem(NET_WORTH_HISTORY_KEY, JSON.stringify(history))
  notifyDataChanged()
}

export {
  NET_WORTH_HISTORY_KEY,
  DEFAULT_NET_WORTH_HISTORY,
  getStoredNetWorthHistory,
  setStoredNetWorthHistory,
  parseNetWorthHistory,
  type NetWorthSnapshot,
  type NetWorthHistory,
}
