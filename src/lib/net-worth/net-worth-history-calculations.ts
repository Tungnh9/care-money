import { dayKey } from "@/lib/date"
import type { NetWorthSnapshot } from "@/lib/net-worth/net-worth-history-storage"

// Lịch sử xếp theo ngày tăng dần, mỗi ngày 1 điểm — biểu đồ và dự báo (forecastSavingsGoal) coi điểm đầu là cũ
// nhất, điểm cuối là mới nhất. Không mặc định "ngày mới luôn đứng cuối": bản sao nạp từ máy có đồng hồ chạy nhanh
// có thể đã có điểm của ngày SAU hôm nay — nối hôm nay vào sau nó là lệch thứ tự, và lần gọi sau trong ngày không
// còn thấy điểm hôm nay ở cuối nên lại nối thêm 1 điểm trùng ngày.
function appendSnapshot(history: NetWorthSnapshot[], snapshot: NetWorthSnapshot): NetWorthSnapshot[] {
  const index = history.findIndex((entry) => entry.date === snapshot.date)
  if (index === -1) {
    const later = history.findIndex((entry) => entry.date > snapshot.date)
    if (later === -1) return [...history, snapshot]
    return [...history.slice(0, later), snapshot, ...history.slice(later)]
  }
  // Đã có bản ghi cho ngày này — nhưng bản ghi đó có thể đến từ 1 lần gọi CÒN CHƯA có dữ liệu
  // thật (vd. component gọi recordSnapshot ngay trong effect đầu tiên, trước khi 1 hook khác
  // như useFinance kịp hydrate xong). Ghi đè bằng giá trị MỚI NHẤT nếu khác, thay vì giữ mãi
  // giá trị cũ (có thể là 0) suốt cả ngày — coi lần gọi sau trong cùng ngày là bản cập nhật, không
  // phải bản ghi trùng.
  const existing = history[index]
  if (existing.net === snapshot.net && existing.savingsTotal === snapshot.savingsTotal) return history
  return history.map((entry, i) => (i === index ? snapshot : entry))
}

// Điểm vẽ biểu đồ "Tài sản ròng theo thời gian" (trang Tài chính): các ngày trong `months` tháng gần nhất tính tới
// `today`, kể cả đúng ngày đầu khoảng (null = mọi ngày). Bỏ:
// - ngày SAU hôm nay — chỉ có từ bản sao của 1 máy có đồng hồ chạy nhanh, không phải số liệu thật;
// - các ngày 0 ở ĐẦU lịch sử (net và savingsTotal cùng 0) — ghi lúc mở app lần đầu (hay ngay sau "Xoá toàn bộ dữ
//   liệu"), trước khi người dùng kịp nhập quỹ/thẻ/vàng. Giữ thì đường vẽ mở đầu bằng 1 cú nhảy từ 0 lên số sẵn có,
//   đúng lỗi forecastSavingsGoal đã gặp. Ngày 0 nằm SAU 1 ngày có số là số thật, giữ.
// Lịch sử đã xếp theo ngày tăng dần (parseNetWorthHistory, appendSnapshot) nên kết quả cũng vậy.
function netWorthChartPoints(history: NetWorthSnapshot[], months: number | null, today: string): NetWorthSnapshot[] {
  const upToToday = history.filter((entry) => entry.date <= today)
  const firstWithFigures = upToToday.findIndex((entry) => entry.net !== 0 || entry.savingsTotal !== 0)
  if (firstWithFigures === -1) return []
  const points = upToToday.slice(firstWithFigures)
  if (months === null) return points
  const [y, m, d] = today.split("-").map(Number)
  // Lùi đúng `months` tháng lịch; ngày không có ở tháng đích (31 lùi về tháng 30 ngày) thì Date tự sang đầu tháng sau.
  const from = dayKey(new Date(y, m - 1 - months, d))
  return points.filter((entry) => entry.date >= from)
}

interface NetWorthChange {
  // Ngày đầu tiên của các điểm đang vẽ — mốc để so.
  since: string
  // Tài sản ròng ngày cuối − ngày đầu; dương là tăng.
  delta: number
}

// Tài sản ròng đổi bao nhiêu qua các điểm đang vẽ (ngày cuối so với ngày đầu). Dưới 2 ngày thì không có gì để so.
function netWorthChange(points: NetWorthSnapshot[]): NetWorthChange | null {
  if (points.length < 2) return null
  return { since: points[0].date, delta: points[points.length - 1].net - points[0].net }
}

export { appendSnapshot, netWorthChartPoints, netWorthChange, type NetWorthChange }
