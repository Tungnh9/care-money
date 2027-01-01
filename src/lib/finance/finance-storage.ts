import { z } from "zod"

import { notifyDataChanged } from "@/lib/data-change-bus"
import { isDayKey, isMonthKey } from "@/lib/date"
import { newEntityId, withEntityIds, type EntityId } from "@/lib/entity-id"
import { normalizePriceHistory } from "@/lib/finance/metal-price-history"
import { safeArray } from "@/lib/safe-array"
import type {
  CreditCard,
  FundMove,
  FundMoveKind,
  GoldPurchase,
  GoldStore,
  Investment,
  MetalGift,
  MetalPricePoint,
  MetalSale,
  MetalStore,
  SavingsFund,
  SilverPurchase,
  SilverStore,
} from "@/lib/finance/types"

interface FinanceState {
  savings: SavingsFund[]
  // Lịch sử nạp/rút do người dùng tự ghi của mọi quỹ (xem FundMove) — số dư vẫn nằm ở `savings`.
  fundMoves: FundMove[]
  cards: CreditCard[]
  gold: GoldPurchase[]
  goldStores: GoldStore[]
  goldGifts: MetalGift[]
  goldSales: MetalSale[]
  silver: SilverPurchase[]
  silverStores: SilverStore[]
  silverGifts: MetalGift[]
  silverSales: MetalSale[]
  invests: Investment[]
}

const FINANCE_STORAGE_KEY = "finance-data"
const DEFAULT_GOLD_STORE_NAME = "Chưa gắn cửa hàng"

const DEFAULT_FINANCE_STATE: FinanceState = {
  savings: [],
  fundMoves: [],
  cards: [],
  gold: [],
  goldStores: [],
  goldGifts: [],
  goldSales: [],
  silver: [],
  silverStores: [],
  silverGifts: [],
  silverSales: [],
  invests: [],
}

// `id` thiếu (dữ liệu lưu trước khi quỹ có id) hay hỏng thì parseFinanceState dựng id từ tên — không bỏ cả quỹ.
const savingsFundSchema: z.ZodType<Omit<SavingsFund, "id"> & { id?: string }> = z.object({
  id: z.string().optional().catch(undefined),
  name: z.string(),
  amount: z.number(),
  target: z.number(),
  note: z.string().optional(),
  // Hạn hỏng (sai dạng "yyyy-mm") thì chỉ mất hạn, không mất cả quỹ.
  deadline: z.string().refine(isMonthKey).optional().catch(undefined),
})

// Dòng lịch sử quỹ hỏng chỉ bị bỏ riêng nó (safeArray): dòng của quỹ đó biến mất thì dòng "Số dư trước khi có lịch sử"
// tự gánh phần chênh — số dư quỹ không đổi. Ghi chú hỏng thì chỉ mất ghi chú.
const fundMoveSchema: z.ZodType<FundMove> = z.object({
  id: z.string(),
  fundId: z.string(),
  at: z.string().refine((at) => !Number.isNaN(Date.parse(at))),
  kind: z.enum(["open", "deposit", "withdraw", "edit"]),
  amount: z.number(),
  note: z.string().optional().catch(undefined),
})

// 1 dòng lịch sử quỹ mới ghi lúc này. Ghi chú trống thì không có key `note`.
function newFundMove(fundId: EntityId, kind: FundMoveKind, amount: number, note?: string): FundMove {
  const trimmed = note?.trim()
  return {
    id: newEntityId(),
    fundId,
    at: new Date().toISOString(),
    kind,
    amount,
    ...(trimmed ? { note: trimmed } : {}),
  }
}

// `id` thiếu hay hỏng: như savingsFundSchema — parseFinanceState dựng id từ tên, không bỏ cả thẻ.
const creditCardSchema: z.ZodType<Omit<CreditCard, "id"> & { id?: string }> = z.object({
  id: z.string().optional().catch(undefined),
  name: z.string(),
  balance: z.number(),
  min: z.number(),
  limit: z.number(),
  due: z.string(),
  color: z.string().optional(),
})

// 1 điểm giá theo ngày: ngày có thật dạng yyyy-mm-dd (so/xếp ngày bằng so chuỗi), giá là số đồng lớn hơn 0.
const metalPricePointSchema: z.ZodType<MetalPricePoint> = z.object({
  day: z.string().refine(isDayKey),
  price: z.number().positive(),
})

// Cửa hàng vàng và cửa hàng bạc cùng 1 dạng (tên + giá hôm nay theo đơn vị của kim loại đó). `id` thiếu hay hỏng:
// như savingsFundSchema — parseFinanceState dựng id từ tên, không bỏ cả cửa hàng.
// `history` (giá theo ngày) có sau: dữ liệu/bản sao cũ không có key này. Lọc TỪNG điểm — 1 điểm hỏng chỉ mất riêng nó;
// lịch sử không phải mảng hay không còn điểm nào thì cửa hàng vẫn giữ, chỉ không có key `history`.
const metalStoreSchema: z.ZodType<Omit<MetalStore, "id"> & { id?: string }> = z
  .object({
    id: z.string().optional().catch(undefined),
    name: z.string(),
    price: z.string(),
    history: z.unknown().optional(),
  })
  .transform(({ history, ...store }) => {
    const points = normalizePriceHistory(safeArray(metalPricePointSchema, history))
    return points ? { ...store, history: points } : store
  })

const goldPurchaseSchema: z.ZodType<GoldPurchase> = z.object({
  id: z.number(),
  date: z.string(),
  phan: z.number(),
  buy: z.number(),
  store: z.string(),
})

const silverPurchaseSchema: z.ZodType<SilverPurchase> = z.object({
  id: z.number(),
  date: z.string(),
  luong: z.number(),
  buy: z.number(),
  store: z.string(),
})

const metalGiftSchema: z.ZodType<MetalGift> = z.object({
  id: z.number(),
  purchaseId: z.number(),
  date: z.string(),
  qty: z.number(),
  store: z.string(),
  buy: z.number(),
  note: z.string().optional(),
})

// Lần bán như đã lưu: bản lưu trước khi quỹ có id chưa có `fundId` (có thể có cờ `fundRemoved` — sổ đã xoá).
// parseFinanceState điền `fundId` bằng withSaleFundIds.
type StoredMetalSale = Omit<MetalSale, "fundId"> & { fundId?: EntityId | null; fundRemoved?: boolean }

// `received` đọc bằng z.number() (không .int()): lần bán đã ghi thì tiền đã vào sổ — bỏ lần bán lúc đọc vì 1 số
// tiền lạ sẽ làm lệch sổ so với lịch sử. Giới hạn số tiền nằm ở form và hook lúc ghi.
const metalSaleSchema: z.ZodType<StoredMetalSale> = z.object({
  id: z.number(),
  purchaseId: z.number(),
  date: z.string(),
  qty: z.number(),
  store: z.string(),
  buy: z.number(),
  received: z.number(),
  fundId: z.string().nullable().optional().catch(undefined),
  fundName: z.string(),
  fundRemoved: z.boolean().optional().catch(undefined),
  note: z.string().optional(),
})

// Lần bán lưu trước khi quỹ có id chỉ có tên sổ: trỏ sổ mang đúng tên đó trong CÙNG bản đọc (lần bán và sổ cùng 1 key,
// nên tên trong lần bán luôn là tên sổ lúc ghi). Cờ `fundRemoved`, hay không còn sổ tên đó → không sổ nào (đã xoá).
function withSaleFundIds(sales: StoredMetalSale[], savings: SavingsFund[]): MetalSale[] {
  return sales.map(({ fundId, fundRemoved, ...sale }) => ({
    ...sale,
    fundId:
      fundId !== undefined
        ? fundId
        : fundRemoved
          ? null
          : (savings.find((fund) => fund.name === sale.fundName)?.id ?? null),
  }))
}

const investmentSchema: z.ZodType<Investment> = z.object({
  id: z.number(),
  name: z.string(),
  cost: z.number(),
  value: z.number(),
})

// Quỹ, thẻ và cửa hàng vàng/bạc có id, nhưng tên vẫn phải khác nhau: người dùng phân biệt chúng bằng tên (nút
// chọn quỹ/thẻ/cửa hàng, lịch sử "vào Quỹ A", CSV), id của mục cũ chưa có id dựng từ tên, và lần mua vàng/bạc trỏ
// cửa hàng bằng tên. Bản lưu cũ (hay file sao lưu cũ) lỡ có trùng: giữ nguyên tên mục ĐẦU TIÊN (đúng mục mà find()
// theo tên vốn chọn — lần mua trỏ cửa hàng trùng tên thuộc cửa hàng đầu), đổi các mục sau thành "Tên (2)",
// "Tên (3)"... — không mất số dư nào, người dùng tự đổi lại tên cho đúng ý.
function dedupeNames<T extends { name: string }>(items: T[]): T[] {
  const taken = new Set(items.map((item) => item.name))
  const seen = new Set<string>()
  return items.map((item) => {
    if (!seen.has(item.name)) {
      seen.add(item.name)
      return item
    }
    let n = 2
    while (taken.has(`${item.name} (${n})`)) n++
    const name = `${item.name} (${n})`
    taken.add(name)
    seen.add(name)
    return { ...item, name }
  })
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

// Bản cũ chỉ có 1 `goldPrice` chung, purchase chưa có field `store`. Phải chạy TRƯỚC khi
// Zod validate `gold` — nếu không, mọi purchase thiếu `store` sẽ fail goldPurchaseSchema và
// bị bỏ khi đọc, mất sạch lịch sử mua. Không đụng vào nếu đã ở format mới
// (đã có `goldStores`, kể cả khi rỗng) — tránh migrate lặp hoặc ghi đè dữ liệu đang đúng.
function migrateGoldShape(parsed: Record<string, unknown>): { gold: unknown; goldStores: unknown } {
  if (Array.isArray(parsed.goldStores)) {
    return { gold: parsed.gold, goldStores: parsed.goldStores }
  }

  const legacyPrice = typeof parsed.goldPrice === "string" ? parsed.goldPrice : ""
  const legacyGold = Array.isArray(parsed.gold) ? parsed.gold : []

  if (!legacyGold.length && !legacyPrice.trim()) {
    return { gold: [], goldStores: [] }
  }

  const migratedGold = legacyGold.map((item) =>
    isObject(item) && typeof item.store !== "string" ? { ...item, store: DEFAULT_GOLD_STORE_NAME } : item
  )

  return { gold: migratedGold, goldStores: [{ name: DEFAULT_GOLD_STORE_NAME, price: legacyPrice }] }
}

function parseFinanceState(value: unknown): FinanceState {
  const parsed = (value ?? {}) as Record<string, unknown>
  const migrated = migrateGoldShape(parsed)
  // Lọc TỪNG phần tử (giống budget-storage): 1 purchase/thẻ hỏng chỉ mất riêng nó. Trước đây cả
  // mảng rơi về [] và lần ghi kế tiếp (vd. gõ 1 phím giá vàng) biến mất mát đó thành vĩnh viễn.
  // Lọc trước, khử trùng tên sau — bản hỏng bị bỏ thì không chiếm tên của bản hợp lệ.
  // Khử trùng tên TRƯỚC khi dựng id từ tên cho quỹ/thẻ/cửa hàng cũ chưa có id — 2 mục cũ cùng tên vẫn có 2 id khác
  // nhau. Cửa hàng vàng và cửa hàng bạc là 2 danh sách riêng, khử trùng riêng.
  const savings = withEntityIds(dedupeNames(safeArray(savingsFundSchema, parsed.savings)))
  return {
    savings,
    // Có sau: dữ liệu/bản sao lưu cũ không có key này thì safeArray trả [] — quỹ cũ chỉ có dòng "Số dư trước khi có
    // lịch sử".
    fundMoves: safeArray(fundMoveSchema, parsed.fundMoves),
    cards: withEntityIds(dedupeNames(safeArray(creditCardSchema, parsed.cards))),
    gold: safeArray(goldPurchaseSchema, migrated.gold),
    goldStores: withEntityIds(dedupeNames(safeArray(metalStoreSchema, migrated.goldStores))),
    // Bạc và các lần tặng có sau: dữ liệu/bản sao lưu cũ không có các key này thì safeArray trả [] — không
    // cần migrate.
    goldGifts: safeArray(metalGiftSchema, parsed.goldGifts),
    goldSales: withSaleFundIds(safeArray(metalSaleSchema, parsed.goldSales), savings),
    silver: safeArray(silverPurchaseSchema, parsed.silver),
    silverStores: withEntityIds(dedupeNames(safeArray(metalStoreSchema, parsed.silverStores))),
    silverGifts: safeArray(metalGiftSchema, parsed.silverGifts),
    silverSales: withSaleFundIds(safeArray(metalSaleSchema, parsed.silverSales), savings),
    invests: safeArray(investmentSchema, parsed.invests),
  }
}

function getStoredFinance(): FinanceState {
  try {
    const raw = window.localStorage.getItem(FINANCE_STORAGE_KEY)
    if (!raw) return DEFAULT_FINANCE_STATE
    return parseFinanceState(JSON.parse(raw))
  } catch {
    return DEFAULT_FINANCE_STATE
  }
}

function setStoredFinance(state: FinanceState) {
  window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify(state))
  notifyDataChanged()
}

type ApplySavingsFundDeltaResult =
  | { ok: true; before: number; after: number }
  | { ok: false; reason: "fund-not-found" | "insufficient-balance" | "invalid-amount" }

// Đọc tươi ngay tại thời điểm gọi (không nhận state đã đọc từ trước) — dùng cho flow chốt
// ngân sách, nơi có khoảng chờ người dùng (mở modal, chọn quỹ, gõ số tiền) giữa lúc đọc và ghi.
// `move`: chỉ "Điều chỉnh số dư" truyền — ghi thêm 1 dòng lịch sử quỹ trong CÙNG lần ghi với số dư, không bao giờ có số
// dư đã đổi mà thiếu dòng lịch sử (hay ngược lại). Tất toán không truyền: lần tất toán đã là bản ghi riêng ở budget-data.
function applySavingsFundDelta(
  id: EntityId,
  direction: "deposit" | "withdraw",
  amount: number,
  move?: { note?: string }
): ApplySavingsFundDeltaResult {
  // NaN/Infinity ghi vào JSON thành null — lần đọc sau savingsFundSchema bỏ luôn cả quỹ; số âm thì "nạp" thành rút
  // mà không qua kiểm tra số dư (như applyCardBalanceDelta).
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: "invalid-amount" }
  const current = getStoredFinance()
  const fund = current.savings.find((f) => f.id === id)
  if (!fund) return { ok: false, reason: "fund-not-found" }
  if (direction === "withdraw" && amount > fund.amount) return { ok: false, reason: "insufficient-balance" }

  const after = direction === "deposit" ? fund.amount + amount : fund.amount - amount
  setStoredFinance({
    ...current,
    savings: current.savings.map((f) => (f.id === id ? { ...f, amount: after } : f)),
    ...(move
      ? {
          fundMoves: [
            ...current.fundMoves,
            newFundMove(id, direction, direction === "deposit" ? amount : -amount, move.note),
          ],
        }
      : {}),
  })
  return { ok: true, before: fund.amount, after }
}

type ApplyCardBalanceDeltaResult =
  | { ok: true; before: number; after: number }
  | { ok: false; reason: "card-not-found" }
  | { ok: false; reason: "insufficient-debt"; balance: number }
  | { ok: false; reason: "invalid-delta" }

// Cộng/trừ dư nợ thẻ — useBudget gọi khi ghi/sửa/xoá khoản quẹt thẻ hoặc trả nợ thẻ. Đọc tươi tại
// thời điểm gọi (như applySavingsFundDelta) vì tab Tài chính có thể vừa sửa nợ; từ chối thay vì
// kẹp về 0 để nợ thẻ không bao giờ âm hay lệch so với khoản chi đã ghi.
function applyCardBalanceDelta(id: EntityId, delta: number): ApplyCardBalanceDeltaResult {
  // NaN/Infinity ghi vào JSON thành null — lần đọc sau creditCardSchema bỏ luôn cả thẻ.
  if (!Number.isFinite(delta)) return { ok: false, reason: "invalid-delta" }
  const current = getStoredFinance()
  const card = current.cards.find((c) => c.id === id)
  if (!card) return { ok: false, reason: "card-not-found" }
  // Chỉ chặn lần GIẢM nợ: dư nợ nhập từ file có thể đã âm sẵn, khi đó tăng nợ (quẹt, hay xoá 1 lần
  // trả) vẫn phải đi qua được thay vì bị báo là "chỉ còn nợ".
  if (delta < 0 && card.balance + delta < 0) return { ok: false, reason: "insufficient-debt", balance: card.balance }

  const after = card.balance + delta
  setStoredFinance({
    ...current,
    cards: current.cards.map((c) => (c.id === id ? { ...c, balance: after } : c)),
  })
  return { ok: true, before: card.balance, after }
}

export {
  FINANCE_STORAGE_KEY,
  DEFAULT_FINANCE_STATE,
  DEFAULT_GOLD_STORE_NAME,
  getStoredFinance,
  setStoredFinance,
  applySavingsFundDelta,
  applyCardBalanceDelta,
  parseFinanceState,
  savingsFundSchema,
  fundMoveSchema,
  newFundMove,
  creditCardSchema,
  metalStoreSchema,
  goldPurchaseSchema,
  silverPurchaseSchema,
  metalGiftSchema,
  metalSaleSchema,
  investmentSchema,
  type FinanceState,
  type ApplyCardBalanceDeltaResult,
}
