// Tải 1 Blob xuống máy với tên `name`: link tạm trỏ tới object URL rồi bấm hộ. Thu hồi URL sau 1 giây chứ không
// ngay sau click — trình duyệt bắt đầu đọc URL bất đồng bộ, thu hồi sớm thì có nơi tải về file rỗng hoặc báo lỗi.
// Dùng chung cho file sao lưu JSON (Cài đặt) và file CSV khoản chi (Chi tiêu).
function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export { downloadBlob }
