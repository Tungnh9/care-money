const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"]

function longDate(d: Date = new Date()): string {
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} tháng ${d.getMonth() + 1}`
}

function dayKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

// Chuỗi ISO (vd. `at` của lần tất toán, lưu theo UTC) → ngày theo giờ máy. Không cắt lấy 10 ký tự đầu của
// chuỗi: đó là ngày UTC, lệch 1 ngày với giờ máy (00:30 ngày 1/10 giờ Việt Nam vẫn là 30/09 theo UTC).
// Chuỗi không đọc được → null.
function dayKeyFromIso(iso: string): string | null {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return dayKey(date)
}

function formatDayKey(key: string): string {
  const [y, m, d] = key.split("-").map(Number)
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()]
  return `${weekday}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`
}

// "2026-09-30" → "30/09": ngày gọn trong 1 tháng đã biết (khối Chốt sổ, khối Quà tặng ở Chi tiêu).
function formatShortDayKey(key: string): string {
  const [, month, day] = key.split("-")
  return `${day}/${month}`
}

function monthKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function monthKeyFromDayKey(key: string): string {
  return key.slice(0, 7)
}

// Key tháng hợp lệ: YYYY-MM, tháng 01–12. Dữ liệu import hay sửa tay có thể mang key sai dạng ("2026-9",
// "2026-13") — key sai dạng so chuỗi không còn là so thời gian, và không đọc ra được tháng nào.
function isMonthKey(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
}

function monthsFrom(startMonth: string, count: number): string[] {
  const [y, m] = startMonth.split("-").map(Number)
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(y, m - 1 + i, 1)
    return monthKey(d)
  })
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number)
  return monthKey(new Date(y, m - 1 + delta, 1))
}

function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number)
  return dayKey(new Date(y, m - 1, d + delta))
}

function formatMonthKey(month: string): string {
  const [y, m] = month.split("-").map(Number)
  return `Tháng ${m}, ${y}`
}

function formatDayKeyWithYear(key: string): string {
  const [y, m, d] = key.split("-").map(Number)
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()]
  return `${weekday}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`
}

// "dd/mm" khi cùng năm với `now`, "dd/mm/yyyy" khi khác năm — năm nay nhìn gọn như cũ, còn 29/09 năm
// ngoái không lẫn với 29/09 năm nay.
function formatShortDate(d: Date, now: Date = new Date()): string {
  const dayMonth = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`
  return d.getFullYear() === now.getFullYear() ? dayMonth : `${dayMonth}/${d.getFullYear()}`
}

function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number)
  // Ngày 0 của tháng sau = ngày cuối tháng này — cách chuẩn để lấy số ngày trong tháng.
  return new Date(y, m, 0).getDate()
}

// dayKey "2026-10-20" → "20/10/2026": đúng dạng người dùng gõ vào ô ngày (ngược lại của parseDayInput).
function formatDayInput(key: string): string {
  const [y, m, d] = key.split("-")
  return `${d}/${m}/${y}`
}

// Ngày người dùng gõ tay (d/m/yyyy, dd-mm-yyyy, dd.mm.yyyy hoặc yyyy-mm-dd) → dayKey, ngày không tồn tại
// (31/04, 29/02 năm thường) hay năm < 1000 → null.
function parseDayInput(text: string): string | null {
  const value = text.trim()
  const dmy = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})$/.exec(value)
  const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value)
  const parts = dmy ? [dmy[1], dmy[3], dmy[4]] : ymd ? [ymd[3], ymd[2], ymd[1]] : null
  if (!parts) return null
  const [day, month, year] = parts.map(Number)
  if (year < 1000) return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return dayKey(date)
}

// Key tháng "2027-06" → "06/2027": đúng dạng người dùng gõ vào ô tháng (ngược lại của parseMonthInput).
function formatMonthInput(month: string): string {
  const [y, m] = month.split("-")
  return `${m}/${y}`
}

// Tháng người dùng gõ tay (m/yyyy, mm-yyyy, mm.yyyy hoặc yyyy-mm) → key tháng "yyyy-mm"; tháng ngoài 1–12, năm < 1000
// hay chữ khác → null. Ô trống do nơi gọi tự xử lý (thường là "không có").
function parseMonthInput(text: string): string | null {
  const value = text.trim()
  const my = /^(\d{1,2})[/.-](\d{4})$/.exec(value)
  const ym = /^(\d{4})-(\d{1,2})$/.exec(value)
  const parts = my ? [my[1], my[2]] : ym ? [ym[2], ym[1]] : null
  if (!parts) return null
  const [month, year] = parts.map(Number)
  if (year < 1000 || month < 1 || month > 12) return null
  return `${year}-${String(month).padStart(2, "0")}`
}

// dayKey hợp lệ: đúng dạng "yyyy-mm-dd" của 1 ngày có thật (parseDayInput đọc ra lại y nguyên chuỗi đó). Dữ liệu được
// xếp và so ngày bằng so chuỗi dayKey — ngày sai dạng sẽ nằm lạc chỗ, và tách ra số thì thành NaN.
function isDayKey(value: string): boolean {
  return parseDayInput(value) === value
}

function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = from.split("-").map(Number)
  const [y2, m2, d2] = to.split("-").map(Number)
  const msPerDay = 24 * 60 * 60 * 1000
  return Math.round((new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / msPerDay)
}

export {
  longDate,
  dayKey,
  dayKeyFromIso,
  daysBetween,
  daysInMonth,
  formatDayKey,
  formatShortDayKey,
  formatDayInput,
  formatDayKeyWithYear,
  formatMonthInput,
  formatMonthKey,
  formatShortDate,
  isDayKey,
  isMonthKey,
  monthKey,
  monthKeyFromDayKey,
  monthsFrom,
  parseDayInput,
  parseMonthInput,
  shiftDay,
  shiftMonth,
}
