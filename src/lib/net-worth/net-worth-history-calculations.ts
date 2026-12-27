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

export { appendSnapshot }
