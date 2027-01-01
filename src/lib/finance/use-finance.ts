"use client"

import { useCallback, useEffect, useState } from "react"

import {
  applyCardBalanceDelta,
  applySavingsFundDelta,
  DEFAULT_FINANCE_STATE,
  FINANCE_STORAGE_KEY,
  getStoredFinance,
  newFundMove,
  setStoredFinance,
  type ApplyCardBalanceDeltaResult,
  type FinanceState,
} from "@/lib/finance/finance-storage"
import {
  earliestTakeoutDate,
  parsePurchaseDate,
  saleUndoBlockedReason,
  takenOutByPurchase,
} from "@/lib/finance/metal-calculations"
import { GOLD_NAMING, SILVER_NAMING, formatTakenOut, type MetalNaming } from "@/lib/finance/metal-naming"
import { withPriceOnDay } from "@/lib/finance/metal-price-history"
import type {
  CreditCard,
  CreditCardInput,
  GoldPurchase,
  Investment,
  MetalGift,
  MetalGiftInput,
  MetalPurchaseBase,
  MetalSale,
  MetalSaleInput,
  MetalStore,
  MetalStoreInput,
  SavingsFund,
  SavingsFundInput,
  SilverPurchase,
} from "@/lib/finance/types"
import { toast } from "sonner"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import { MAX_BUDGET_AMOUNT } from "@/lib/budget/budget-calculations"
import { dayKey } from "@/lib/date"
import { newEntityId, type EntityId } from "@/lib/entity-id"
import { nextId } from "@/lib/next-id"
import { useStorageSync } from "@/lib/use-storage-sync"

// Thẻ bị xoá ở tab khác trong lúc hộp "Sửa thẻ"/"Ghi một lần trả" hay hộp xác nhận xoá còn mở.
const CARD_GONE_MESSAGE = "Không tìm thấy thẻ này nữa — có thể thẻ vừa bị xoá ở nơi khác."
// Như CARD_GONE_MESSAGE, cho hộp "Sửa" / hộp xác nhận xoá cửa hàng vàng/bạc.
const STORE_GONE_MESSAGE = "Không tìm thấy cửa hàng này nữa — có thể cửa hàng vừa bị xoá ở nơi khác."

// Cách 1 kim loại (vàng/bạc) nằm trong FinanceState: mảng lần mua, mảng cửa hàng, mảng lần tặng, mảng lần
// bán, khối lượng của 1 lần mua, và tên gọi dùng trong toast. `withId` gắn id cho lần mua mới/đã sửa — ở đây biết
// kiểu cụ thể nên không cần ép kiểu.
interface MetalLens<P extends MetalPurchaseBase> {
  naming: MetalNaming
  quantityOf: (purchase: P) => number
  purchases: (state: FinanceState) => P[]
  stores: (state: FinanceState) => MetalStore[]
  gifts: (state: FinanceState) => MetalGift[]
  sales: (state: FinanceState) => MetalSale[]
  withPurchases: (state: FinanceState, purchases: P[]) => FinanceState
  withStores: (state: FinanceState, stores: MetalStore[]) => FinanceState
  withGifts: (state: FinanceState, gifts: MetalGift[]) => FinanceState
  withSales: (state: FinanceState, sales: MetalSale[]) => FinanceState
  withId: (purchase: Omit<P, "id">, id: number) => P
}

const GOLD_LENS: MetalLens<GoldPurchase> = {
  naming: GOLD_NAMING,
  quantityOf: (purchase) => purchase.phan,
  purchases: (state) => state.gold,
  stores: (state) => state.goldStores,
  gifts: (state) => state.goldGifts,
  sales: (state) => state.goldSales,
  withPurchases: (state, gold) => ({ ...state, gold }),
  withStores: (state, goldStores) => ({ ...state, goldStores }),
  withGifts: (state, goldGifts) => ({ ...state, goldGifts }),
  withSales: (state, goldSales) => ({ ...state, goldSales }),
  withId: (purchase, id) => ({ ...purchase, id }),
}

const SILVER_LENS: MetalLens<SilverPurchase> = {
  naming: SILVER_NAMING,
  quantityOf: (purchase) => purchase.luong,
  purchases: (state) => state.silver,
  stores: (state) => state.silverStores,
  gifts: (state) => state.silverGifts,
  sales: (state) => state.silverSales,
  withPurchases: (state, silver) => ({ ...state, silver }),
  withStores: (state, silverStores) => ({ ...state, silverStores }),
  withGifts: (state, silverGifts) => ({ ...state, silverGifts }),
  withSales: (state, silverSales) => ({ ...state, silverSales }),
  withId: (purchase, id) => ({ ...purchase, id }),
}

// Phần đã lấy ra khỏi 1 lần mua, đọc từ bản đọc tươi `state`: tổng đã tặng và tổng đã bán.
function takenOutOf<P extends MetalPurchaseBase>(lens: MetalLens<P>, state: FinanceState, purchaseId: number) {
  return {
    gifted: takenOutByPurchase(lens.gifts(state)).get(purchaseId) ?? 0,
    sold: takenOutByPurchase(lens.sales(state)).get(purchaseId) ?? 0,
  }
}

// Số lượng 1 lần tặng/bán phải là số nguyên dương và không vượt `available` (phần còn lại của lần mua). Form
// đã chặn trước, đây là chốt cuối trên dữ liệu đọc tươi — tab khác có thể vừa tặng/bán bớt từ cùng lần mua.
function takeoutQuantityError(
  qty: number,
  available: number,
  naming: MetalNaming,
  verb: "tặng" | "bán"
): string | null {
  if (!Number.isInteger(qty) || qty <= 0) return `Số lượng ${verb} phải là số nguyên lớn hơn 0.`
  if (qty > available) {
    return `Lần mua này chỉ còn ${naming.formatQuantity(available)} — không đủ để ${verb} ${naming.formatQuantity(qty)}.`
  }
  return null
}

// Tiền nhận của 1 lần bán: đồng nguyên, cùng mức trần với số tiền ở Chi tiêu.
function receivedError(received: number): string | null {
  return Number.isInteger(received) && received >= 1 && received <= MAX_BUDGET_AMOUNT
    ? null
    : `Số tiền nhận phải là số nguyên từ 1 đến ${MAX_BUDGET_AMOUNT.toLocaleString("vi-VN")} đ.`
}

// Cộng `delta` (âm = rút) vào đúng sổ có id `fundId` (null — sổ đã xoá — không khớp sổ nào).
function withFundDelta(state: FinanceState, fundId: EntityId | null, delta: number): FinanceState {
  return {
    ...state,
    savings: state.savings.map((fund) => (fund.id === fundId ? { ...fund, amount: fund.amount + delta } : fund)),
  }
}

// Chỉ lấy đúng 4 trường gốc từ `base` (có thể là cả lần tặng cũ): ghi chú cũ không được sống sót khi người
// dùng đã xoá nó. Ghi chú trống thì không có key `note` — giống lần tặng chưa từng có ghi chú.
function giftRecord(base: Pick<MetalGift, "id" | "purchaseId" | "store" | "buy">, input: MetalGiftInput): MetalGift {
  const { id, purchaseId, store, buy } = base
  return { id, purchaseId, store, buy, date: input.date, qty: input.qty, ...(input.note ? { note: input.note } : {}) }
}

// Như giftRecord: `store`, `buy` chụp từ lần mua và `fundName` từ sổ nhận tiền lúc bán; ghi chú trống thì không có
// key `note`.
function saleRecord(
  base: Pick<MetalSale, "id" | "purchaseId" | "store" | "buy" | "fundName">,
  input: MetalSaleInput
): MetalSale {
  const { id, purchaseId, store, buy, fundName } = base
  const { date, qty, received, fundId, note } = input
  return { id, purchaseId, store, buy, date, qty, received, fundId, fundName, ...(note ? { note } : {}) }
}

// Các thao tác ghi của 1 kim loại — vàng và bạc dùng chung, mỗi kim loại chỉ đụng tới mảng của chính nó
// (trùng tên, đổi tên lan sang lần mua, chặn xoá cửa hàng còn lần mua, lần tặng, lần bán đều xét trong kim loại
// đó; chỉ lần bán chạm thêm sổ tiết kiệm nhận tiền).
// `lens` là hằng cấp module nên các hàm trả ra ổn định như useCallback thường.
function useMetalActions<P extends MetalPurchaseBase>(lens: MetalLens<P>, persist: (next: FinanceState) => void) {
  const addStore = useCallback(
    (store: MetalStoreInput) => {
      const current = getStoredFinance()
      if (lens.stores(current).some((s) => s.name === store.name)) {
        toast.error(`Đã có cửa hàng tên "${store.name}". Vui lòng chọn tên khác.`)
        return
      }
      try {
        // Cửa hàng mới luôn nhận 1 id mới — không bao giờ là id của 1 cửa hàng đã xoá (dù trùng tên). Giá gõ ở form
        // thêm là điểm đầu của giá theo ngày (hôm nay), ghi cùng lần thêm.
        const added = withPriceOnDay({ id: newEntityId(), name: store.name, price: store.price }, store.price, dayKey())
        persist(lens.withStores(current, [...lens.stores(current), added]))
        toast.success(`Đã thêm cửa hàng "${store.name}"`)
      } catch {
        toast.error(`Không thể thêm cửa hàng "${store.name}". Vui lòng thử lại.`)
      }
    },
    [lens, persist]
  )

  const setStorePrice = useCallback(
    (id: EntityId, price: string) => {
      const current = getStoredFinance()
      // Gõ trực tiếp từng phím, không phải submit 1 lần — không toast để tránh spam,
      // chỉ chặn throw khi ghi storage lỗi (khác payCard/updateCard là hành động rời rạc).
      // Cửa hàng vừa bị xoá ở tab khác: không có gì để đặt giá, bỏ qua im lặng.
      if (!lens.stores(current).some((s) => s.id === id)) return
      // Giá theo ngày ghi trong CHÍNH lần ghi này (không thêm lần ghi nào): điểm hôm nay = giá vừa gõ, gõ tiếp trong
      // ngày chỉ ghi đè nó; ô bị xoá trống thì bỏ điểm hôm nay (withPriceOnDay).
      const today = dayKey()
      try {
        persist(
          lens.withStores(
            current,
            lens.stores(current).map((s) => (s.id === id ? withPriceOnDay(s, price, today) : s))
          )
        )
      } catch {
        // im lặng bỏ qua, giữ nguyên giá trị hiển thị cũ
      }
    },
    [lens, persist]
  )

  const updateStore = useCallback(
    (id: EntityId, store: MetalStoreInput) => {
      const current = getStoredFinance()
      const stores = lens.stores(current)
      // Tên đang lưu (đọc tươi) — cửa hàng có thể vừa đổi tên ở tab khác trong lúc hộp "Sửa" mở; lần mua trỏ theo
      // tên đó.
      const originalName = stores.find((s) => s.id === id)?.name
      if (originalName === undefined) {
        // Cửa hàng vừa bị xoá ở tab khác trong lúc hộp "Sửa" mở: không có gì để sửa.
        toast.error(STORE_GONE_MESSAGE)
        return
      }
      if (stores.some((s) => s.id !== id && s.name === store.name)) {
        toast.error(`Đã có cửa hàng tên "${store.name}". Vui lòng chọn tên khác.`)
        return
      }
      try {
        const purchases = lens.purchases(current)
        persist(
          lens.withPurchases(
            lens.withStores(
              current,
              // Hộp "Sửa" chỉ đổi tên; giá lấy bản đang lưu, không lấy bản chép lúc mở hộp — giá vừa gõ ở tab
              // khác không bị ghi đè bằng giá cũ. Giá chỉ đổi qua setStorePrice.
              stores.map((s) => (s.id === id ? { ...s, name: store.name } : s))
            ),
            // Lần mua tham chiếu cửa hàng theo tên (sống, không snapshot) — đổi tên phải
            // cascade luôn, nếu không sẽ mồ côi giống bug car-goal-fund đã fix trước đó.
            store.name !== originalName
              ? purchases.map((p) => (p.store === originalName ? { ...p, store: store.name } : p))
              : purchases
          )
        )
        toast.success(`Đã cập nhật cửa hàng "${store.name}"`)
      } catch {
        toast.error(`Không thể cập nhật cửa hàng "${store.name}". Vui lòng thử lại.`)
      }
    },
    [lens, persist]
  )

  const removeStore = useCallback(
    (id: EntityId) => {
      const current = getStoredFinance()
      const name = lens.stores(current).find((s) => s.id === id)?.name
      if (name === undefined) {
        toast.error(STORE_GONE_MESSAGE)
        return
      }
      // Chặn xoá khi còn lần mua tham chiếu — không cascade-xoá lần mua hay âm thầm
      // gán lại cửa hàng khác, tránh lặp lại lớp bug "orphan reference" theo hướng ngược.
      if (lens.purchases(current).some((p) => p.store === name)) {
        toast.error(`Không thể xoá "${name}" vì vẫn còn giao dịch mua ${lens.naming.noun} gắn với cửa hàng này.`)
        return
      }
      try {
        persist(
          lens.withStores(
            current,
            lens.stores(current).filter((s) => s.id !== id)
          )
        )
        toast.success(`Đã xoá cửa hàng "${name}"`)
      } catch {
        toast.error(`Không thể xoá cửa hàng "${name}". Vui lòng thử lại.`)
      }
    },
    [lens, persist]
  )

  const addPurchase = useCallback(
    (purchase: Omit<P, "id">) => {
      const current = getStoredFinance()
      try {
        const purchases = lens.purchases(current)
        // Tính cả id mà lần tặng/bán còn trỏ tới (lần tặng/bán mồ côi từ file sửa tay): lần mua mới lấy lại id
        // đó sẽ âm thầm bị trừ phần "đã tặng"/"đã bán" không phải của nó.
        const takeouts = [...lens.gifts(current), ...lens.sales(current)]
        const takenIds = [...purchases, ...takeouts.map((takeout) => ({ id: takeout.purchaseId }))]
        persist(lens.withPurchases(current, [lens.withId(purchase, nextId(takenIds)), ...purchases]))
        toast.success(`Đã thêm lần mua ${lens.naming.noun} ngày ${purchase.date}`)
      } catch {
        toast.error(`Không thể thêm lần mua ${lens.naming.noun}. Vui lòng thử lại.`)
      }
    },
    [lens, persist]
  )

  const updatePurchase = useCallback(
    (id: number, purchase: Omit<P, "id">) => {
      const current = getStoredFinance()
      // Số còn lại = số đã mua − đã tặng − đã bán: hạ số đã mua xuống dưới phần đã lấy ra thì số còn lại âm.
      const { gifted, sold } = takenOutOf(lens, current, id)
      const takenOut = formatTakenOut(lens.naming, gifted, sold)
      if (takenOut && lens.quantityOf(lens.withId(purchase, id)) < gifted + sold) {
        toast.error(`Lần mua này ${takenOut} — không sửa số lượng xuống thấp hơn.`)
        return
      }
      // Không tặng/bán được trước khi mua: ngày mua không được dời qua lần tặng hay bán sớm nhất của lần mua này.
      const earliest = earliestTakeoutDate([...lens.gifts(current), ...lens.sales(current)], id)
      if (earliest && parsePurchaseDate(purchase.date) > parsePurchaseDate(earliest)) {
        toast.error(`Ngày mua không được sau lần tặng hoặc bán sớm nhất (${earliest}).`)
        return
      }
      try {
        persist(
          lens.withPurchases(
            current,
            lens.purchases(current).map((p) => (p.id === id ? lens.withId(purchase, id) : p))
          )
        )
        toast.success(`Đã cập nhật giao dịch ${lens.naming.noun} ngày ${purchase.date}`)
      } catch {
        toast.error(`Không thể cập nhật giao dịch ${lens.naming.noun}. Vui lòng thử lại.`)
      }
    },
    [lens, persist]
  )

  const removePurchase = useCallback(
    (id: number) => {
      const current = getStoredFinance()
      // Lần tặng trỏ tới lần mua theo id, mà id cấp bằng nextId (lớn nhất + 1): xoá lần mua cuối rồi mua
      // lần mới thì lần mới lấy lại đúng id đó, và lần tặng cũ gắn nhầm vào nó. Phải huỷ các lần tặng trước.
      if (lens.gifts(current).some((gift) => gift.purchaseId === id)) {
        toast.error("Không thể xoá lần mua này vì đã có lần tặng lấy từ đây. Huỷ các lần tặng trước.")
        return
      }
      if (lens.sales(current).some((sale) => sale.purchaseId === id)) {
        toast.error("Không thể xoá lần mua này vì đã có lần bán lấy từ đây. Huỷ các lần bán trước.")
        return
      }
      const purchases = lens.purchases(current)
      const date = purchases.find((purchase) => purchase.id === id)?.date
      try {
        persist(
          lens.withPurchases(
            current,
            purchases.filter((purchase) => purchase.id !== id)
          )
        )
        toast.success(
          date ? `Đã xoá giao dịch ${lens.naming.noun} ngày ${date}` : `Đã xoá giao dịch ${lens.naming.noun}`
        )
      } catch {
        toast.error(`Không thể xoá giao dịch ${lens.naming.noun}. Vui lòng thử lại.`)
      }
    },
    [lens, persist]
  )

  // Trả true khi đã ghi — modal Tặng chỉ đóng khi true. Mọi nhánh lỗi đã tự báo toast.
  const addGift = useCallback(
    (purchaseId: number, input: MetalGiftInput): boolean => {
      const current = getStoredFinance()
      const purchase = lens.purchases(current).find((p) => p.id === purchaseId)
      if (!purchase) {
        toast.error("Không tìm thấy lần mua này nữa.")
        return false
      }
      const gifts = lens.gifts(current)
      const { gifted, sold } = takenOutOf(lens, current, purchaseId)
      const error = takeoutQuantityError(input.qty, lens.quantityOf(purchase) - gifted - sold, lens.naming, "tặng")
      if (error) {
        toast.error(error)
        return false
      }
      try {
        const gift = giftRecord({ id: nextId(gifts), purchaseId, store: purchase.store, buy: purchase.buy }, input)
        persist(lens.withGifts(current, [gift, ...gifts]))
        toast.success(`Đã ghi lần tặng ${lens.naming.formatQuantity(input.qty)} ${lens.naming.noun} ngày ${input.date}`)
        return true
      } catch {
        toast.error(`Không thể ghi lần tặng ${lens.naming.noun}. Vui lòng thử lại.`)
        return false
      }
    },
    [lens, persist]
  )

  // Sửa ngày/số lượng/ghi chú; giữ nguyên lần mua và bản chụp cửa hàng + giá mua. Giới hạn số lượng là phần
  // còn lại của lần mua (sau mọi lần tặng và bán) cộng lại chính số của lần tặng này.
  const updateGift = useCallback(
    (id: number, input: MetalGiftInput): boolean => {
      const current = getStoredFinance()
      const gifts = lens.gifts(current)
      const gift = gifts.find((g) => g.id === id)
      if (!gift) {
        toast.error("Không tìm thấy lần tặng này nữa.")
        return false
      }
      const purchase = lens.purchases(current).find((p) => p.id === gift.purchaseId)
      // Lần mua đã mất (chỉ có từ file sửa tay) thì không cho tặng thêm — chỉ giữ hoặc giảm số đã tặng.
      const { gifted, sold } = takenOutOf(lens, current, gift.purchaseId)
      const available = purchase ? lens.quantityOf(purchase) - gifted - sold + gift.qty : gift.qty
      const error = takeoutQuantityError(input.qty, available, lens.naming, "tặng")
      if (error) {
        toast.error(error)
        return false
      }
      try {
        persist(
          lens.withGifts(
            current,
            gifts.map((g) => (g.id === id ? giftRecord(g, input) : g))
          )
        )
        toast.success(`Đã cập nhật lần tặng ${lens.naming.noun} ngày ${input.date}`)
        return true
      } catch {
        toast.error(`Không thể cập nhật lần tặng ${lens.naming.noun}. Vui lòng thử lại.`)
        return false
      }
    },
    [lens, persist]
  )

  // Huỷ = xoá bản ghi tặng: số còn lại của lần mua tính lại từ các lần tặng còn lại, nên số lượng tự về.
  const removeGift = useCallback(
    (id: number) => {
      const current = getStoredFinance()
      const gifts = lens.gifts(current)
      const date = gifts.find((gift) => gift.id === id)?.date
      try {
        persist(
          lens.withGifts(
            current,
            gifts.filter((gift) => gift.id !== id)
          )
        )
        toast.success(date ? `Đã huỷ lần tặng ${lens.naming.noun} ngày ${date}` : `Đã huỷ lần tặng ${lens.naming.noun}`)
      } catch {
        toast.error(`Không thể huỷ lần tặng ${lens.naming.noun}. Vui lòng thử lại.`)
      }
    },
    [lens, persist]
  )

  // Trả true khi đã ghi — modal Bán chỉ đóng khi true. Tiền nhận cộng vào sổ trong CÙNG 1 lần ghi với lần bán:
  // không bao giờ có sổ đã cộng tiền mà lần bán chưa ghi, hay ngược lại.
  const addSale = useCallback(
    (purchaseId: number, input: MetalSaleInput): boolean => {
      const current = getStoredFinance()
      const purchase = lens.purchases(current).find((p) => p.id === purchaseId)
      if (!purchase) {
        toast.error("Không tìm thấy lần mua này nữa.")
        return false
      }
      const { gifted, sold } = takenOutOf(lens, current, purchaseId)
      const left = lens.quantityOf(purchase) - gifted - sold
      const error = takeoutQuantityError(input.qty, left, lens.naming, "bán") ?? receivedError(input.received)
      if (error) {
        toast.error(error)
        return false
      }
      const fund = current.savings.find((f) => f.id === input.fundId)
      if (!fund) {
        toast.error("Không tìm thấy sổ đã chọn — có thể sổ vừa bị xoá. Vui lòng chọn lại.")
        return false
      }
      try {
        const sales = lens.sales(current)
        const sale = saleRecord(
          { id: nextId(sales), purchaseId, store: purchase.store, buy: purchase.buy, fundName: fund.name },
          input
        )
        persist(lens.withSales(withFundDelta(current, fund.id, input.received), [sale, ...sales]))
        toast.success(
          `Đã ghi lần bán ${lens.naming.formatQuantity(input.qty)} ${lens.naming.noun} ngày ${input.date} vào sổ "${fund.name}"`
        )
        return true
      } catch {
        toast.error(`Không thể ghi lần bán ${lens.naming.noun}. Vui lòng thử lại.`)
        return false
      }
    },
    [lens, persist]
  )

  // Huỷ = xoá bản ghi bán (số còn lại của lần mua tự về) và rút lại đúng số đã nhận khỏi sổ đã nhận, trong
  // cùng 1 lần ghi. Sổ đã xoá hoặc không còn đủ tiền thì không huỷ (saleUndoBlockedReason):
  // rút từ 1 sổ khác hay để sổ âm đều làm sai số dư.
  const removeSale = useCallback(
    (id: number) => {
      const current = getStoredFinance()
      const sales = lens.sales(current)
      const sale = sales.find((s) => s.id === id)
      if (!sale) {
        toast.error("Không tìm thấy lần bán này nữa.")
        return
      }
      const blocked = saleUndoBlockedReason(sale, current.savings)
      if (blocked) {
        toast.error(blocked)
        return
      }
      try {
        persist(
          lens.withSales(
            withFundDelta(current, sale.fundId, -sale.received),
            sales.filter((s) => s.id !== id)
          )
        )
        toast.success(`Đã huỷ lần bán ${lens.naming.noun} ngày ${sale.date}`)
      } catch {
        toast.error(`Không thể huỷ lần bán ${lens.naming.noun}. Vui lòng thử lại.`)
      }
    },
    [lens, persist]
  )

  return {
    addStore,
    setStorePrice,
    updateStore,
    removeStore,
    addPurchase,
    updatePurchase,
    removePurchase,
    addGift,
    updateGift,
    removeGift,
    addSale,
    removeSale,
  }
}

function useFinance() {
  const [state, setState] = useState<FinanceState>(DEFAULT_FINANCE_STATE)
  const [hydrated, setHydrated] = useState(false)
  const { hidden } = useMoneyVisibility()

  useEffect(() => {
    // localStorage không có lúc SSR, chỉ đọc được thật sau khi mount trên client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(getStoredFinance())
    setHydrated(true)
  }, [])

  // Tab khác, 1 lần tải xuống/nhập file vừa xong, hay applySavingsFundDelta (tất toán ngân sách)
  // ghi finance-data → đọc lại để màn hình không hiện số dư cũ.
  const reload = useCallback(() => setState(getStoredFinance()), [])
  useStorageSync(FINANCE_STORAGE_KEY, reload)

  const persist = useCallback((next: FinanceState) => {
    setStoredFinance(next)
    setState(next)
  }, [])

  // Mọi thao tác ghi bên dưới dựng từ getStoredFinance() đọc TƯƠI ngay lúc gọi (đúng cách
  // applySavingsFundDelta vẫn làm), không từ `state` trong closure: giữa 2 lần render, 1 tab khác
  // hay 1 lần tất toán ngân sách có thể vừa ghi finance-data — dựng từ bản cũ sẽ ghi đè mất nó.

  const addSavingsFund = useCallback(
    (fund: SavingsFundInput) => {
      const current = getStoredFinance()
      // Tên quỹ không được trùng: nút chọn quỹ và lịch sử chỉ hiện tên — 2 quỹ cùng tên thì không phân biệt được.
      if (current.savings.some((f) => f.name === fund.name)) {
        toast.error(`Đã có quỹ tiết kiệm tên "${fund.name}". Vui lòng chọn tên khác.`)
        return
      }
      try {
        // Quỹ mới luôn nhận 1 id mới — không bao giờ là id của 1 quỹ đã xoá, nên lịch sử (lần tất toán, lần bán, mục
        // tiêu mua xe) của 1 quỹ cũ trùng tên không bao giờ bám vào nó.
        const added: SavingsFund = { ...fund, id: newEntityId() }
        // Số tiền ban đầu khác 0 thành dòng "Mở quỹ" của lịch sử quỹ — cùng 1 lần ghi với quỹ.
        persist({
          ...current,
          savings: [...current.savings, added],
          fundMoves: fund.amount
            ? [...current.fundMoves, newFundMove(added.id, "open", fund.amount)]
            : current.fundMoves,
        })
        toast.success(`Đã thêm quỹ tiết kiệm "${fund.name}"`)
      } catch {
        toast.error(`Không thể thêm quỹ tiết kiệm "${fund.name}". Vui lòng thử lại.`)
      }
    },
    [persist]
  )

  // `amountEdited` false: người dùng không sửa ô "Số tiền hiện có" của "Sửa quỹ" — giữ số dư đọc tươi, vì trong
  // lúc hộp mở có thể đã có tiền bán vàng/bạc hay tất toán ghi vào quỹ (tab khác), số chép lúc mở đã cũ (như
  // `balanceEdited` của updateCard).
  const updateSavingsFund = useCallback(
    (id: EntityId, fund: SavingsFundInput, amountEdited = true) => {
      const current = getStoredFinance()
      const original = current.savings.find((f) => f.id === id)
      if (!original) {
        // Quỹ vừa bị xoá ở tab khác trong lúc hộp "Sửa quỹ" mở: không ghi gì, không báo "Đã cập nhật". Quỹ chỉ bị
        // đổi tên ở tab khác thì vẫn là quỹ này (cùng id).
        toast.error("Không tìm thấy quỹ này nữa — có thể quỹ vừa bị xoá ở nơi khác.")
        return
      }
      if (current.savings.some((f) => f.id !== id && f.name === fund.name)) {
        toast.error(`Đã có quỹ tiết kiệm tên "${fund.name}". Vui lòng chọn tên khác.`)
        return
      }
      // Số dư sửa tay thành dòng "Sửa số dư" của lịch sử quỹ: phần chênh so với số dư đang lưu (đọc tươi — có thể vừa
      // có tiền bán vàng/tất toán vào quỹ ở tab khác), để lịch sử vẫn cộng lại đúng số dư mới.
      const amount = amountEdited ? fund.amount : original.amount
      const edited = amount - original.amount
      try {
        // Giữ id của quỹ: lần tất toán, lần bán và mục tiêu mua xe trỏ quỹ bằng id nên vẫn khớp sau khi đổi tên —
        // đổi tên chỉ ghi đúng 1 key này (xem resolveFundRef).
        persist({
          ...current,
          savings: current.savings.map((f) => (f.id === id ? { ...fund, id, amount } : f)),
          fundMoves: edited ? [...current.fundMoves, newFundMove(id, "edit", edited)] : current.fundMoves,
        })
      } catch {
        toast.error(`Không thể cập nhật quỹ tiết kiệm "${fund.name}". Vui lòng thử lại.`)
        return
      }
      toast.success(`Đã cập nhật quỹ tiết kiệm "${fund.name}"`)
    },
    [persist]
  )

  // "Điều chỉnh số dư" chỉ gửi phần chênh (nạp/rút bao nhiêu), không gửi số dư mới tính từ bản chụp lúc mở hộp:
  // cộng/trừ trên bản đọc tươi để không xoá mất tiền bán vàng/bạc hay tất toán vừa ghi vào quỹ ở tab khác, và giữ
  // nguyên mục tiêu/ghi chú vừa sửa ở nơi khác. Rút quá số dư thì từ chối, không âm thầm kẹp về 0. Mỗi lần thành 1 dòng
  // "Nạp thêm"/"Rút ra" (kèm `note` nếu có) của lịch sử quỹ, ghi cùng lần với số dư.
  const adjustSavingsFund = useCallback(
    (id: EntityId, direction: "deposit" | "withdraw", amount: number, note?: string): boolean => {
      // Tên quỹ chỉ để báo — đọc tươi như applySavingsFundDelta (quỹ có thể vừa đổi tên hay bị xoá ở tab khác).
      const name = getStoredFinance().savings.find((f) => f.id === id)?.name
      if (name === undefined) {
        toast.error("Không tìm thấy quỹ này nữa — có thể quỹ vừa bị xoá ở nơi khác.")
        return false
      }
      let result: ReturnType<typeof applySavingsFundDelta>
      try {
        result = applySavingsFundDelta(id, direction, amount, { note })
      } catch {
        toast.error(`Không thể cập nhật quỹ tiết kiệm "${name}". Vui lòng thử lại.`)
        return false
      }
      if (!result.ok) {
        toast.error(
          result.reason === "fund-not-found"
            ? "Không tìm thấy quỹ này nữa — có thể quỹ vừa bị xoá ở nơi khác."
            : result.reason === "invalid-amount"
              ? "Số tiền điều chỉnh phải lớn hơn 0."
              : `Quỹ "${name}" không đủ số dư để rút ${formatMoney(amount, hidden)}.`
        )
        return false
      }
      toast.success(`Đã cập nhật quỹ tiết kiệm "${name}"`)
      return true
    },
    [hidden]
  )

  const removeSavingsFund = useCallback(
    (id: EntityId) => {
      const current = getStoredFinance()
      const name = current.savings.find((f) => f.id === id)?.name
      if (name === undefined) {
        toast.error("Không tìm thấy quỹ này nữa — có thể quỹ vừa bị xoá ở nơi khác.")
        return
      }
      try {
        // Lần tất toán, lần bán và mục tiêu mua xe trỏ quỹ bằng id nên tự thành "(đã xoá)" / "chưa gắn" lúc hiển thị —
        // không ghi sang key khác; quỹ tạo sau trùng tên có id mới, không bao giờ nhận lịch sử cũ. Các dòng nạp/rút tự
        // ghi của quỹ chỉ hiện trong quỹ đó nên xoá theo, cùng 1 lần ghi.
        persist({
          ...current,
          savings: current.savings.filter((f) => f.id !== id),
          fundMoves: current.fundMoves.filter((move) => move.fundId !== id),
        })
        toast.success(`Đã xoá quỹ tiết kiệm "${name}"`)
      } catch {
        toast.error(`Không thể xoá quỹ tiết kiệm "${name}". Vui lòng thử lại.`)
      }
    },
    [persist]
  )

  const addCard = useCallback(
    (card: CreditCardInput) => {
      const current = getStoredFinance()
      // Thẻ định danh bằng id; tên vẫn phải khác nhau để người dùng phân biệt được thẻ ở danh sách, ô chọn thẻ và CSV.
      if (current.cards.some((c) => c.name === card.name)) {
        toast.error(`Đã có thẻ tín dụng tên "${card.name}". Vui lòng chọn tên khác.`)
        return
      }
      try {
        // Thẻ mới luôn nhận 1 id mới — khoản chi của 1 thẻ cũ đã xoá (dù trùng tên) không bao giờ bám vào nó.
        const added: CreditCard = { ...card, id: newEntityId() }
        persist({ ...current, cards: [...current.cards, added] })
        toast.success(`Đã thêm thẻ tín dụng "${card.name}"`)
      } catch {
        toast.error(`Không thể thêm thẻ tín dụng "${card.name}". Vui lòng thử lại.`)
      }
    },
    [persist]
  )

  // Trừ nợ qua applyCardBalanceDelta (đọc tươi): trả quá dư nợ thì từ chối, không âm thầm kẹp về 0 (số đã trả thật
  // không khớp số ghi); dư nợ âm từ file nhập giữ nguyên; thẻ vừa bị xoá ở tab khác thì báo, không báo thành công giả.
  const payCard = useCallback(
    (id: EntityId, amount: number): boolean => {
      if (!Number.isFinite(amount) || amount <= 0) {
        toast.error("Số tiền trả phải lớn hơn 0.")
        return false
      }
      // Tên thẻ chỉ để báo — đọc tươi (thẻ có thể vừa đổi tên hay bị xoá ở tab khác trong lúc hộp mở).
      const name = getStoredFinance().cards.find((c) => c.id === id)?.name
      if (name === undefined) {
        toast.error(CARD_GONE_MESSAGE)
        return false
      }
      let result: ApplyCardBalanceDeltaResult
      try {
        result = applyCardBalanceDelta(id, -amount)
      } catch {
        toast.error("Không thể ghi nhận thanh toán. Vui lòng thử lại.")
        return false
      }
      if (!result.ok) {
        toast.error(
          result.reason === "insufficient-debt"
            ? `Thẻ "${name}" chỉ còn nợ ${formatMoney(result.balance, hidden)}.`
            : result.reason === "card-not-found"
              ? CARD_GONE_MESSAGE
              : "Số tiền trả phải lớn hơn 0."
        )
        return false
      }
      toast.success(`Đã ghi nhận thanh toán cho thẻ "${name}"`)
      return true
    },
    [hidden]
  )

  // `balanceEdited` false: người dùng không sửa ô Dư nợ của "Sửa thẻ" — giữ dư nợ đọc tươi, vì trong
  // lúc hộp mở có thể đã có khoản quẹt/trả ghi vào thẻ (tab khác), số chép lúc mở hộp đã cũ.
  const updateCard = useCallback(
    (id: EntityId, card: CreditCardInput, balanceEdited = true) => {
      const current = getStoredFinance()
      const original = current.cards.find((c) => c.id === id)
      if (!original) {
        // Thẻ vừa bị xoá ở tab khác trong lúc hộp "Sửa thẻ" mở: không ghi gì. Thẻ chỉ bị đổi tên ở tab khác thì vẫn
        // là thẻ này (cùng id).
        toast.error(CARD_GONE_MESSAGE)
        return
      }
      if (current.cards.some((c) => c.id !== id && c.name === card.name)) {
        toast.error(`Đã có thẻ tín dụng tên "${card.name}". Vui lòng chọn tên khác.`)
        return
      }
      const saved: CreditCard = { ...card, id, balance: balanceEdited ? card.balance : original.balance }
      try {
        persist({ ...current, cards: current.cards.map((c) => (c.id === id ? saved : c)) })
      } catch {
        toast.error(`Không thể cập nhật thẻ tín dụng "${card.name}". Vui lòng thử lại.`)
        return
      }
      // Khoản chi gắn thẻ trỏ id thẻ (không đổi khi đổi tên) — không có gì phải ghi sang budget-data.
      toast.success(`Đã cập nhật thẻ tín dụng "${card.name}"`)
    },
    [persist]
  )

  const removeCard = useCallback(
    (id: EntityId) => {
      const current = getStoredFinance()
      const name = current.cards.find((c) => c.id === id)?.name
      if (name === undefined) {
        toast.error(CARD_GONE_MESSAGE)
        return
      }
      try {
        // Chỉ ghi finance-data: khoản chi gắn thẻ này giữ id của thẻ đã xoá — lúc hiện thành "Thẻ đã xoá", sửa/xoá
        // không đụng nợ thẻ nào, và 1 thẻ mới cùng tên (id khác) không bị các khoản cũ đụng vào nợ.
        persist({ ...current, cards: current.cards.filter((c) => c.id !== id) })
      } catch {
        toast.error(`Không thể xoá thẻ tín dụng "${name}". Vui lòng thử lại.`)
        return
      }
      toast.success(`Đã xoá thẻ tín dụng "${name}"`)
    },
    [persist]
  )

  const goldActions = useMetalActions(GOLD_LENS, persist)
  const silverActions = useMetalActions(SILVER_LENS, persist)

  const addInvest = useCallback(
    (invest: Omit<Investment, "id">) => {
      const current = getStoredFinance()
      try {
        persist({ ...current, invests: [...current.invests, { ...invest, id: nextId(current.invests) }] })
        toast.success(`Đã thêm khoản đầu tư "${invest.name}"`)
      } catch {
        toast.error("Không thể thêm khoản đầu tư. Vui lòng thử lại.")
      }
    },
    [persist]
  )

  const updateInvest = useCallback(
    (id: number, invest: Omit<Investment, "id">) => {
      const current = getStoredFinance()
      try {
        persist({
          ...current,
          invests: current.invests.map((i) => (i.id === id ? { ...invest, id } : i)),
        })
        toast.success(`Đã cập nhật khoản đầu tư "${invest.name}"`)
      } catch {
        toast.error("Không thể cập nhật khoản đầu tư. Vui lòng thử lại.")
      }
    },
    [persist]
  )

  const removeInvest = useCallback(
    (id: number) => {
      const current = getStoredFinance()
      const name = current.invests.find((i) => i.id === id)?.name
      try {
        persist({ ...current, invests: current.invests.filter((i) => i.id !== id) })
        toast.success(name ? `Đã xoá khoản đầu tư "${name}"` : "Đã xoá khoản đầu tư")
      } catch {
        toast.error("Không thể xoá khoản đầu tư. Vui lòng thử lại.")
      }
    },
    [persist]
  )

  return {
    savings: state.savings,
    fundMoves: state.fundMoves,
    cards: state.cards,
    gold: state.gold,
    goldStores: state.goldStores,
    goldGifts: state.goldGifts,
    goldSales: state.goldSales,
    silver: state.silver,
    silverStores: state.silverStores,
    silverGifts: state.silverGifts,
    silverSales: state.silverSales,
    invests: state.invests,
    hydrated,
    addSavingsFund,
    updateSavingsFund,
    adjustSavingsFund,
    removeSavingsFund,
    addCard,
    updateCard,
    removeCard,
    payCard,
    addGoldStore: goldActions.addStore,
    updateGoldStore: goldActions.updateStore,
    removeGoldStore: goldActions.removeStore,
    setGoldStorePrice: goldActions.setStorePrice,
    addGold: goldActions.addPurchase,
    updateGold: goldActions.updatePurchase,
    removeGold: goldActions.removePurchase,
    addGoldGift: goldActions.addGift,
    updateGoldGift: goldActions.updateGift,
    removeGoldGift: goldActions.removeGift,
    addGoldSale: goldActions.addSale,
    removeGoldSale: goldActions.removeSale,
    addSilverStore: silverActions.addStore,
    updateSilverStore: silverActions.updateStore,
    removeSilverStore: silverActions.removeStore,
    setSilverStorePrice: silverActions.setStorePrice,
    addSilver: silverActions.addPurchase,
    updateSilver: silverActions.updatePurchase,
    removeSilver: silverActions.removePurchase,
    addSilverGift: silverActions.addGift,
    updateSilverGift: silverActions.updateGift,
    removeSilverGift: silverActions.removeGift,
    addSilverSale: silverActions.addSale,
    removeSilverSale: silverActions.removeSale,
    addInvest,
    updateInvest,
    removeInvest,
    replaceFinance: persist,
  }
}

export { useFinance }
