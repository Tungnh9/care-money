import type { SavingsFund } from "@/lib/finance/types"

interface Goal {
  key: string
  name: string
  icon: string
  now: number
  target: number
  percent: number
  done: boolean
  format: (n: number) => string
  note: string
  tone: "action" | "reward"
  linked: boolean
}

interface GoalsInput {
  savingsTotal: number
  goldPhan: number
  goldPricePerPhan: number
  savings: SavingsFund[]
  // Giá trị lưu của liên kết mục tiêu mua xe (id quỹ, hay tên quỹ lưu từ trước khi quỹ có id) — xem findCarGoalFund.
  carFundId: string | null
}

export type { Goal, GoalsInput }
