import type { MetalPricePoint } from "@/lib/finance/types"

// Giá theo ngày của cửa hàng vàng/bạc (MetalStore.history): mỗi cửa hàng giữ tối đa 1 điểm mỗi ngày — giá gõ cuối cùng
// trong ngày đó. Dùng chung cho đọc/ghi (finance-storage, use-finance) và biểu đồ "Giá theo ngày" ở tab Tích lũy.

function compareDays(a: MetalPricePoint, b: MetalPricePoint): number {
  return a.day < b.day ? -1 : a.day > b.day ? 1 : 0
}

// Điểm giá đã lọc từng phần tử (localStorage hay bản sao) → xếp ngày tăng dần, mỗi ngày 1 điểm: file sửa tay lỡ trùng
// ngày thì giữ điểm đứng sau (như lần gõ sau ghi đè lần gõ trước). Không còn điểm nào → undefined: cửa hàng không có
// key `history`, y như dữ liệu lưu trước khi có lịch sử giá.
function normalizePriceHistory(points: MetalPricePoint[]): MetalPricePoint[] | undefined {
  const byDay = new Map<string, MetalPricePoint>()
  for (const point of points) byDay.set(point.day, point)
  return byDay.size ? [...byDay.values()].sort(compareDays) : undefined
}

export { normalizePriceHistory }
