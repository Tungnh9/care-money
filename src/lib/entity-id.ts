// Định danh của 1 quỹ tiết kiệm, 1 thẻ tín dụng hay 1 cửa hàng vàng/bạc. Bản ghi khác (lần tất toán, lần bán vàng/bạc,
// khoản chi gắn thẻ, mục tiêu mua xe) trỏ tới mục đó bằng id này chứ không bằng tên: đổi tên chỉ ghi lại đúng 1 mục, xoá
// rồi tạo 1 mục mới trùng tên thì mục mới có id khác — không bao giờ nhận lại lịch sử của mục đã xoá.
type EntityId = string

const LEGACY_ID_PREFIX = "legacy:"

// id cho 1 mục mới tạo — ngẫu nhiên, không bao giờ dùng lại. Không dùng nextId (id lớn nhất + 1): xoá mục có id lớn nhất
// rồi tạo mục mới thì mục mới lấy lại đúng id đó và nhận luôn lịch sử của mục đã xoá. crypto.randomUUID chỉ có trong
// "secure context" (https, localhost) — mở app qua IP mạng nội bộ (http://192.168…) thì dựng từ crypto.getRandomValues.
function newEntityId(): EntityId {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

// id của 1 mục lưu trước khi có id, dựng từ TÊN của nó. Mọi chỗ còn trỏ theo tên (lần tất toán, khoản chi gắn thẻ, liên
// kết mục tiêu mua xe, bản sao lưu cũ) đổi sang đúng id này ngay lúc đọc — mỗi key tự đổi, không cần ghi gì thêm.
function legacyEntityId(name: string): EntityId {
  return `${LEGACY_ID_PREFIX}${name}`
}

// Gắn id cho các mục vừa đọc (localStorage hay bản sao): mục đã có id giữ nguyên, mục lưu trước khi có id nhận id dựng
// từ tên (gọi SAU dedupeNames nên tên đã khác nhau). 1 id lỡ trùng (file sửa tay) thì mục sau nhận "<id>~2", "<id>~3"…
// — sửa/xoá theo id không bao giờ đụng 2 mục cùng lúc.
function withEntityIds<T extends { name: string; id?: EntityId }>(items: T[]): (T & { id: EntityId })[] {
  const seen = new Set<EntityId>()
  return items.map((item) => {
    const base = item.id ?? legacyEntityId(item.name)
    let id = base
    for (let n = 2; seen.has(id); n++) id = `${base}~${n}`
    seen.add(id)
    return { ...item, id }
  })
}

export { legacyEntityId, newEntityId, withEntityIds, type EntityId }
