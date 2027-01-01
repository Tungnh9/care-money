import type { EntityId } from "@/lib/entity-id"

// `id`: lần tất toán, lần bán vàng/bạc và mục tiêu mua xe trỏ tới quỹ bằng id này (không bằng tên) — đổi tên quỹ
// không phải ghi lại chúng, xoá quỹ rồi tạo quỹ mới trùng tên thì quỹ mới không nhận lịch sử của quỹ đã xoá.
interface SavingsFund {
  id: EntityId
  name: string
  amount: number
  target: number
  note?: string
  // Hạn muốn đạt mục tiêu — key tháng "yyyy-mm" (không bắt buộc). Có hạn và chưa đạt thì dòng quỹ nói mỗi tháng cần
  // gửi thêm bao nhiêu (xem fund-deadline.ts).
  deadline?: string
}

// Nội dung 1 quỹ ở form thêm / hộp sửa — id do hook cấp (thêm) hoặc giữ nguyên (sửa).
type SavingsFundInput = Omit<SavingsFund, "id">

// Lần đổi số dư quỹ do người dùng tự làm: mở quỹ với số tiền ban đầu khác 0, "Điều chỉnh số dư" nạp/rút, hay sửa ô
// "Số tiền hiện có" ở "Sửa quỹ".
type FundMoveKind = "open" | "deposit" | "withdraw" | "edit"

// 1 dòng lịch sử quỹ do người dùng tự ghi. Lần tất toán (budget-data) và lần bán vàng/bạc đã là bản ghi riêng — lịch
// sử gộp chúng vào lúc hiển thị (fund-history.ts), không chép sang đây. `amount` có dấu: dương = tiền vào quỹ, âm = tiền
// ra. `at`: lúc ghi (ISO). Chỉ đọc: không sửa/xoá từng dòng — nhầm thì điều chỉnh thêm 1 lần; xoá quỹ thì các dòng của
// quỹ đó xoá theo trong cùng lần ghi.
interface FundMove {
  id: EntityId
  fundId: EntityId
  at: string
  kind: FundMoveKind
  amount: number
  note?: string
}

// `id`: khoản chi quẹt thẻ / trả nợ thẻ (budget-data) trỏ tới thẻ bằng id này — đổi tên thẻ không phải ghi lại chúng,
// xoá thẻ rồi tạo thẻ mới trùng tên thì thẻ mới không nhận khoản chi của thẻ đã xoá.
interface CreditCard {
  id: EntityId
  name: string
  balance: number
  min: number
  limit: number
  due: string
  color?: string
}

// Nội dung 1 thẻ ở form thêm / hộp sửa — id do hook cấp (thêm) hoặc giữ nguyên (sửa).
type CreditCardInput = Omit<CreditCard, "id">

// Cửa hàng vàng/bạc: giá hôm nay là chuỗi chữ số (ô nhập có nhóm nghìn), tính theo đơn vị của chính
// kim loại đó — vàng theo phân, bạc theo lượng. `id`: đặt giá, đổi tên, xoá tìm cửa hàng bằng id này; lần mua vẫn
// trỏ cửa hàng bằng TÊN (`store`) — đổi tên cửa hàng đổi luôn `store` của các lần mua trong cùng 1 lần ghi.
interface MetalStore {
  id: EntityId
  name: string
  price: string
  // Giá theo ngày (xem MetalPricePoint), xếp ngày tăng dần, mỗi ngày tối đa 1 điểm. Chỉ ghi khi người dùng gõ giá (thêm
  // cửa hàng, ô giá hôm nay) — cửa hàng chưa được gõ giá lần nào từ khi có lịch sử (dữ liệu, bản sao cũ) thì không có
  // key này. Gắn với cửa hàng (id): đổi tên giữ nguyên, xoá cửa hàng thì mất theo.
  history?: MetalPricePoint[]
}

// 1 điểm giá của 1 cửa hàng vàng/bạc: giá gõ CUỐI CÙNG trong ngày `day` (yyyy-mm-dd theo giờ máy), theo đơn vị của
// kim loại đó (vàng theo phân, bạc theo lượng). Lưu bằng số (đồng), không phải chuỗi có nhóm nghìn như `price`.
interface MetalPricePoint {
  day: string
  price: number
}

// Nội dung 1 cửa hàng ở form thêm / hộp sửa — id do hook cấp (thêm) hoặc giữ nguyên (sửa), lịch sử giá do hook ghi.
type MetalStoreInput = Pick<MetalStore, "name" | "price">

// Phần chung của 1 lần mua vàng/bạc. Khối lượng nằm ở field riêng của từng kim loại (`phan`, `luong`)
// để file sao lưu tự nói đơn vị và TypeScript không cho lẫn lần mua bạc vào code vàng. `buy` là giá
// mua mỗi đơn vị; `store` tham chiếu cửa hàng bằng tên.
interface MetalPurchaseBase {
  id: number
  date: string
  buy: number
  store: string
}

type GoldStore = MetalStore

interface GoldPurchase extends MetalPurchaseBase {
  phan: number
}

type SilverStore = MetalStore

// Bạc tính thẳng theo lượng, không có đơn vị quy đổi: `luong` là số lượng nguyên, `buy` là giá mỗi lượng.
interface SilverPurchase extends MetalPurchaseBase {
  luong: number
}

// 1 lần lấy vàng/bạc ra từ 1 lần mua để tặng. `qty` theo đơn vị của kim loại đó (phân/lượng); `date` là
// ngày tặng dạng dd/mm/yyyy như ngày mua. `store` và `buy` chụp lại từ lần mua lúc tặng — sau đó sửa lần
// mua hay đổi tên cửa hàng thì lịch sử vẫn ghi đúng "rút ra sao", và trị giá lần tặng = qty × buy.
interface MetalGift {
  id: number
  purchaseId: number
  date: string
  qty: number
  store: string
  buy: number
  note?: string
}

type MetalGiftInput = Pick<MetalGift, "date" | "qty" | "note">

// 1 lần bán vàng/bạc lấy ra từ 1 lần mua. `store` và `buy` chụp lại từ lần mua lúc bán (lãi/lỗ đã chốt =
// received − qty × buy); `received` là tổng tiền thực nhận, đã cộng vào sổ tiết kiệm `fundId` — theo id nên đổi
// tên sổ không phải ghi lại lần bán, và 1 sổ mới trùng tên sổ đã xoá không bao giờ là sổ đã nhận tiền. null: sổ đã
// bị xoá. `fundName` là tên sổ lúc bán — chỉ để hiện khi sổ đã xoá (xem resolveFundRef).
interface MetalSale {
  id: number
  purchaseId: number
  date: string
  qty: number
  store: string
  buy: number
  received: number
  fundId: EntityId | null
  fundName: string
  note?: string
}

type MetalSaleInput = Pick<MetalSale, "date" | "qty" | "received" | "note"> & { fundId: EntityId }

interface Investment {
  id: number
  name: string
  cost: number
  value: number
}

export type {
  SavingsFund,
  SavingsFundInput,
  FundMove,
  FundMoveKind,
  CreditCard,
  CreditCardInput,
  MetalStore,
  MetalPricePoint,
  MetalStoreInput,
  MetalPurchaseBase,
  GoldStore,
  GoldPurchase,
  SilverStore,
  SilverPurchase,
  MetalGift,
  MetalGiftInput,
  MetalSale,
  MetalSaleInput,
  Investment,
}
