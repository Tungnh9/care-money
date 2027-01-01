import { dayKey } from "@/lib/date"
import type { EntityId } from "@/lib/entity-id"
import { parseMetalPrice } from "@/lib/finance/metal-calculations"
import type { MetalPricePoint, MetalStore } from "@/lib/finance/types"

// Giá theo ngày của cửa hàng vàng/bạc (MetalStore.history): mỗi cửa hàng giữ tối đa 1 điểm mỗi ngày — giá gõ cuối cùng
// trong ngày đó. Dùng chung cho đọc/ghi (finance-storage, use-finance) và biểu đồ "Giá theo ngày" ở tab Tích lũy.

function compareDays(a: MetalPricePoint, b: MetalPricePoint): number {
  return a.day < b.day ? -1 : a.day > b.day ? 1 : 0
}

// Giá gõ ở ô (chuỗi có nhóm nghìn) → số đồng để lưu vào lịch sử. Ô trống, 0, không có chữ số, hay dài tới mức không còn
// là 1 số hữu hạn (ghi vào JSON thành null) → null: hôm nay chưa có giá.
function recordablePrice(price: string): number | null {
  const value = parseMetalPrice(price)
  return Number.isFinite(value) && value > 0 ? value : null
}

// Cửa hàng sau khi người dùng gõ `price` vào ngày `day`: giá hôm nay đổi, và điểm của ngày đó là đúng giá vừa gõ — ô giá
// lưu theo từng phím nên gõ cả ngày chỉ ghi đè điểm của ngày đó, không thêm điểm. Ô bị xoá trống / không còn giá → bỏ
// điểm của ngày đó; các ngày khác giữ nguyên. Không còn điểm nào thì không có key `history`. Không sửa `store` được
// truyền vào.
function withPriceOnDay(store: MetalStore, price: string, day: string): MetalStore {
  const value = recordablePrice(price)
  const before = (store.history ?? []).filter((point) => point.day < day)
  const after = (store.history ?? []).filter((point) => point.day > day)
  const history = value === null ? [...before, ...after] : [...before, { day, price: value }, ...after]
  const next: MetalStore = { ...store, price }
  if (history.length) next.history = history
  else delete next.history
  return next
}

// Điểm giá đã lọc từng phần tử (localStorage hay bản sao) → xếp ngày tăng dần, mỗi ngày 1 điểm: file sửa tay lỡ trùng
// ngày thì giữ điểm đứng sau (như lần gõ sau ghi đè lần gõ trước). Không còn điểm nào → undefined: cửa hàng không có
// key `history`, y như dữ liệu lưu trước khi có lịch sử giá.
function normalizePriceHistory(points: MetalPricePoint[]): MetalPricePoint[] | undefined {
  const byDay = new Map<string, MetalPricePoint>()
  for (const point of points) byDay.set(point.day, point)
  return byDay.size ? [...byDay.values()].sort(compareDays) : undefined
}

// Đường giá của 1 cửa hàng trên biểu đồ "Giá theo ngày".
interface MetalPriceSeries {
  id: EntityId
  name: string
  // Vị trí của cửa hàng trong danh sách cửa hàng (kể cả cửa hàng không có đường) — màu đường đi theo cửa hàng, không đổi
  // khi đổi khoảng thời gian hay khi 1 cửa hàng khác không có đường.
  slot: number
  // Xếp ngày tăng dần, ít nhất 1 điểm.
  points: MetalPricePoint[]
}

// Các đường của biểu đồ "Giá theo ngày": mỗi cửa hàng 1 đường, theo thứ tự cửa hàng, gồm các ngày trong `months` tháng
// gần nhất tính tới `today` (kể cả đúng ngày đầu khoảng; null = mọi ngày). Cửa hàng đang có giá mà hôm nay chưa có điểm
// (chưa gõ giá hôm nay, hay dữ liệu lưu trước khi có lịch sử giá) thì thêm điểm hôm nay = giá đang nhập — CHỈ để vẽ,
// không lưu: đó là giá app đang dùng để định giá hôm nay, và nhờ nó ngay sau khi nâng cấp mỗi cửa hàng có giá đã có 1
// chấm. Bỏ ngày sau hôm nay (chỉ có từ bản sao của 1 máy có đồng hồ chạy nhanh). Cửa hàng không có điểm nào trong
// khoảng thì không có đường.
function metalPriceChartSeries(stores: MetalStore[], months: number | null, today: string): MetalPriceSeries[] {
  const [y, m, d] = today.split("-").map(Number)
  // Lùi đúng `months` tháng lịch; ngày không có ở tháng đích (31 lùi về tháng 30 ngày) thì Date tự sang đầu tháng sau.
  const from = months === null ? null : dayKey(new Date(y, m - 1 - months, d))
  return stores.flatMap((store, slot) => {
    const recorded = (store.history ?? []).filter((point) => point.day <= today)
    const current = recordablePrice(store.price)
    const untilToday =
      current !== null && !recorded.some((point) => point.day === today)
        ? [...recorded, { day: today, price: current }]
        : recorded
    const points = from === null ? untilToday : untilToday.filter((point) => point.day >= from)
    return points.length ? [{ id: store.id, name: store.name, slot, points }] : []
  })
}

export { metalPriceChartSeries, normalizePriceHistory, withPriceOnDay, type MetalPriceSeries }
