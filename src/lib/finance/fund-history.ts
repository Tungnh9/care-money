import type { Settlement } from "@/lib/budget/types"
import { dayKeyFromIso, formatDayInput, formatMonthInput, isMonthKey } from "@/lib/date"
import { normalizePurchaseDate } from "@/lib/finance/metal-calculations"
import type { FundMove, FundMoveKind, MetalSale, SavingsFund } from "@/lib/finance/types"

// Mọi bản ghi có thể đổi số dư 1 quỹ: dòng nạp/rút tự ghi (finance-data), lần tất toán tháng (budget-data), lần bán
// vàng/bạc (finance-data). Chỉ đọc — lịch sử gộp chúng lúc hiển thị, không chép bản ghi nào sang chỗ khác.
interface FundHistorySources {
  moves: FundMove[]
  settlements: Pick<Settlement, "id" | "month" | "at" | "direction" | "amount" | "fundId">[]
  goldSales: Pick<MetalSale, "id" | "date" | "received" | "fundId" | "note">[]
  silverSales: Pick<MetalSale, "id" | "date" | "received" | "fundId" | "note">[]
}

type FundHistoryKind = FundMoveKind | "settlement" | "gold-sale" | "silver-sale" | "opening"

interface FundHistoryLine {
  // Khoá React, duy nhất trong 1 lịch sử: "<nguồn>:<id>".
  key: string
  kind: FundHistoryKind
  // dd/mm/yyyy; null — dòng "Số dư trước khi có lịch sử", hay bản ghi sửa tay không đọc được ngày.
  date: string | null
  label: string
  // Có dấu: dương = tiền vào quỹ, âm = tiền ra.
  amount: number
  balanceAfter: number
  note?: string
}

const MOVE_LABELS: Record<FundMoveKind, string> = {
  open: "Mở quỹ",
  deposit: "Nạp thêm",
  withdraw: "Rút ra",
  edit: "Sửa số dư",
}

const OPENING_LABEL = "Số dư trước khi có lịch sử"

// 1 dòng chưa có số dư sau nó, kèm thời điểm (ms) để xếp; không đọc được ngày thì 0 — xếp đầu tiên.
interface Entry {
  time: number
  line: Omit<FundHistoryLine, "balanceAfter">
}

function isoWhen(iso: string): { time: number; date: string | null } {
  const day = dayKeyFromIso(iso)
  return day ? { time: Date.parse(iso), date: formatDayInput(day) } : { time: 0, date: null }
}

// Lần bán chỉ có ngày, không có giờ: xếp ở CUỐI ngày đó — lần bán thường được ghi ngay trong ngày, sau các việc khác
// của hôm đó.
function saleWhen(date: string): { time: number; date: string | null } {
  const normalized = normalizePurchaseDate(date)
  if (!normalized) return { time: 0, date: null }
  const [day, month, year] = normalized.split("/").map(Number)
  return { time: new Date(year, month - 1, day + 1).getTime() - 1, date: normalized }
}

function saleEntries(
  sales: FundHistorySources["goldSales"],
  fundId: string,
  kind: "gold-sale" | "silver-sale"
): Entry[] {
  return sales
    .filter((sale) => sale.fundId === fundId)
    .map((sale) => {
      const { time, date } = saleWhen(sale.date)
      return {
        time,
        line: {
          key: `${kind}:${sale.id}`,
          kind,
          date,
          label: kind === "gold-sale" ? "Bán vàng" : "Bán bạc",
          amount: sale.received,
          ...(sale.note ? { note: sale.note } : {}),
        },
      }
    })
}

// Lịch sử 1 quỹ, mới nhất trước, mỗi dòng kèm số dư ngay sau nó. Số dư bắt đầu = số dư hiện tại − tổng mọi dòng (dòng
// cuối "Số dư trước khi có lịch sử"): quỹ có từ trước khi app ghi lịch sử, hay từng được sửa theo cách chưa ghi lại, vẫn
// cộng ra đúng số dư hiện tại. Dòng đó chỉ hiện khi khác 0 ₫. Cùng thời điểm thì giữ thứ tự: dòng tự ghi, tất toán, bán
// vàng, bán bạc.
function buildFundHistory(fund: Pick<SavingsFund, "id" | "amount">, sources: FundHistorySources): FundHistoryLine[] {
  const entries: Entry[] = [
    ...sources.moves
      .filter((move) => move.fundId === fund.id)
      .map((move) => {
        const { time, date } = isoWhen(move.at)
        return {
          time,
          line: {
            key: `move:${move.id}`,
            kind: move.kind,
            date,
            label: MOVE_LABELS[move.kind],
            amount: move.amount,
            ...(move.note ? { note: move.note } : {}),
          },
        }
      }),
    ...sources.settlements
      .filter((settlement) => settlement.fundId === fund.id)
      .map((settlement) => {
        const { time, date } = isoWhen(settlement.at)
        return {
          time,
          line: {
            key: `settlement:${settlement.id}`,
            kind: "settlement" as const,
            date,
            label: isMonthKey(settlement.month) ? `Tất toán tháng ${formatMonthInput(settlement.month)}` : "Tất toán",
            amount: settlement.direction === "deposit" ? settlement.amount : -settlement.amount,
          },
        }
      }),
    ...saleEntries(sources.goldSales, fund.id, "gold-sale"),
    ...saleEntries(sources.silverSales, fund.id, "silver-sale"),
  ].sort((a, b) => a.time - b.time)

  const opening = fund.amount - entries.reduce((sum, entry) => sum + entry.line.amount, 0)
  let balance = opening
  const lines: FundHistoryLine[] = entries.map(({ line }) => {
    balance += line.amount
    return { ...line, balanceAfter: balance }
  })
  // Dưới nửa đồng thì formatMoney đã hiện "0 ₫" — không có gì để nói.
  if (Math.abs(opening) >= 0.5) {
    lines.unshift({
      key: "opening",
      kind: "opening",
      date: null,
      label: OPENING_LABEL,
      amount: opening,
      balanceAfter: opening,
    })
  }
  return lines.reverse()
}

export { buildFundHistory, type FundHistoryKind, type FundHistoryLine, type FundHistorySources }
