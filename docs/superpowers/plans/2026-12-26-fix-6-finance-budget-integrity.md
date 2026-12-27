# Sửa lỗi sai/mất dữ liệu Tài chính – Chi tiêu Implementation Plan

> **Cho agent thực thi:** làm lần lượt từng task theo thứ tự, mỗi step là 1 checkbox (`- [ ]`); có skill superpowers:subagent-driven-development hay superpowers:executing-plans thì dùng.

**Nhánh:** `fix/finance-budget-integrity` (Plan 6 — cuối chuỗi, ưu tiên thấp nhất; chủ repo có thể bỏ cả plan)

**Goal:** Không còn thao tác nào ở trang Chi tiêu / Tài chính ghi đè, xoá nhầm hay âm thầm làm tròn dữ liệu: sửa/xoá khoản chi đã đổi ở tab khác bị từ chối; "Đã lưu" lương chỉ hiện khi lưu thật; quỹ không bao giờ nhận `NaN`/số âm; trả thẻ và trừ quỹ quá số dư bị từ chối thay vì kẹp về 0; đổi tên cửa hàng không ghi đè giá; sửa quỹ đã xoá ở tab khác không báo thành công giả, lỗi giữa chừng được hoàn tác; lịch sử tất toán của quỹ đã xoá không bị gán cho quỹ mới trùng tên.

**Architecture:** Giữ nguyên kiến trúc localStorage + hook. Mọi lần ghi dựng từ bản đọc tươi `getStored*()`; thao tác "cộng/trừ" đi qua `applySavingsFundDelta` / `applyCardBalanceDelta` (đọc tươi, từ chối thay vì kẹp). Hook sở hữu toast và trả `boolean`; form/hộp chỉ đóng khi `true`. Nhận diện "khoản chi người dùng đã mở" bằng cả nội dung (`sameExpense`), không chỉ id. Lịch sử tất toán dùng cờ `fundRemoved` giống `MetalSale.fundRemoved`.

**Tech Stack:** Next.js 16.3 (App Router), React 19.2, TypeScript strict, zod 4, sonner, Vitest + React Testing Library (jsdom).

**Spec:** Không có spec riêng — nguồn là các phát hiện của lần đọc toàn bộ source ngày 2026-12-26, liệt kê ở `## Phạm vi`.

---

## Global Constraints

- Tách nhánh `fix/finance-budget-integrity` từ `developer` **sau khi Plan 5 (`fix/sync-races`) đã merge**. Không commit thẳng lên `developer`/`main`. Không push trừ khi chủ repo yêu cầu.
- Mỗi task đúng 1 commit (`fix:` / `test:` / `refactor:` theo CLAUDE.md §5), kèm dòng attribution mà phiên thực thi yêu cầu. Trước mỗi commit: tự đọc lại `git diff`, chạy `npx prettier --write <các file vừa sửa>` (Husky pre-commit chạy lint + kiểm định dạng và sẽ chặn commit nếu sai).
- Không thêm dependency.
- Quy tắc hook CLAUDE.md §3: mọi lần ghi dựng từ bản đọc tươi `getStored*()` (không từ `state` trong closure), ghi qua `setStored*()` (đã gọi `notifyDataChanged()`), mảng parse theo phần tử bằng `safeArray`, `reload` chỉ đọc. Cộng thêm quy ước Plan 3 (`fix/storage-write-guards`, Task 9) đưa vào §3: ghi storage trước rồi mới đổi state; mọi lần ghi trong plan này đều qua `persist`/`setStored*`/`apply*Delta` nên giữ đúng thứ tự đó — đọc lại §3 sau khi Plan 3 merge.
- Hợp đồng ghi: hook sở hữu toast; hàm nào plan này đổi đều trả `boolean`, form/hộp chỉ đóng khi `true`. Ngoại lệ có chủ ý: `updateSavingsFund` vẫn trả `void` (hộp "Sửa quỹ" đóng như cũ — đổi hành vi đóng hộp nằm ngoài phạm vi sai/mất dữ liệu).
- Test nằm trong `__tests__/` mirror cây thư mục, theo mẫu test bên cạnh: `vi.mock("sonner", …)`, `renderHook` + `waitFor(() => expect(result.current.hydrated).toBe(true))`, "tab khác ghi" = `window.localStorage.setItem(KEY, …)` (không bắn sự kiện — khoảng hở trước khi hook kịp đọc lại) hoặc `setStoredX(...)` trong `act`, lỗi bộ nhớ = `vi.spyOn(Storage.prototype, "setItem")`.
- Chạy từng file test bằng `npx vitest run <path>`. Toàn bộ suite, `npm run lint`, `npm run format:check`, `npx tsc --noEmit` chỉ chạy ở task Checkpoint.
- Task xanh là commit ngay, làm tiếp task sau, không dừng giữa plan. Việc cần chủ repo bấm tay gom vào "Kiểm tra tay"; chỉ merge sau khi chủ repo kiểm tra và duyệt.
- **Mọi chỗ sửa được neo bằng đoạn code hiện có trích nguyên văn, không bao giờ theo số dòng.** Plan 1–5 merge trước nên đọc lại cả file trước mỗi task; đoạn trích nào không còn khớp nguyên văn thì dừng task đó và báo lại, không đoán.
- File trong working tree là CRLF (Windows `core.autocrlf`). Lệnh `sed` nào neo cuối dòng phải dùng `\r?$` như trong plan.

## Quyết định cần duyệt

### Q1 — Sửa/xoá 1 khoản chi đã đổi ở tab khác (fb#1)

- **A. So nội dung lúc mở với bản đang lưu (optimistic check).** Hộp sửa / hộp xác nhận xoá gửi lên đúng khoản chi người dùng đã mở; hook tra theo id rồi so cả nội dung (`sameExpense`). Không còn → toast "Không tìm thấy khoản chi này nữa."; khác → toast "Khoản chi này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất."; không ghi gì, nợ thẻ không đổi. Người dùng thấy: thỉnh thoảng phải đóng hộp và mở lại. Không đổi schema, không đụng dữ liệu cũ.
- **B. Id không bao giờ dùng lại.** Thêm bộ đếm id vào `budget-data` (schema, parse, nhập file, sao lưu) + vẫn phải thêm kiểm tra "còn tồn tại". Không chặn được trường hợp tab khác *sửa* khoản chi (ghi đè mất bản sửa), và đụng phần nhập/sao lưu mà Plan 5 vừa sửa.
- **Khuyên dùng: A** — chặn được cả 3 trường hợp (đã xoá, id bị dùng lại, ghi đè bản sửa) bằng 1 thay đổi nhỏ, không migration.
- Nếu chọn B: bỏ Task 1, báo lại để viết plan riêng (bộ đếm `nextExpenseId` trong `BudgetState` + `parseBudgetState` + `data-transfer.ts`); kiểm tra tồn tại vẫn cần như phần `findOpenedExpense` của Task 1 nhưng so theo id.

### Q2 — Lịch sử tất toán của quỹ đã xoá khi có quỹ mới trùng tên (fb#3)

- **A. Cờ `Settlement.fundRemoved`, gắn lúc 1 tên quỹ "quay lại".** Thêm quỹ mới hoặc đổi tên quỹ thành 1 tên mà lịch sử tất toán còn mang → các lần tất toán đó được gắn cờ, "Chốt sổ" vẫn ghi "(đã xoá)", và đổi tên quỹ mới sau này không kéo theo lịch sử cũ. Dữ liệu cũ: mọi lần xoá + tạo lại *đã xảy ra trước bản sửa* không thể biết được nên vẫn gắn vào quỹ mới; lần xoá trước bản sửa nhưng tạo lại *sau* bản sửa thì được gắn cờ đúng.
- **B. Như A, nhưng gắn cờ ngay lúc xoá quỹ.** Kết quả người dùng thấy giống A; thêm 1 lần ghi `budget-data` trong `removeSavingsFund` cần đảo lại khi lỗi (thêm code hoàn tác).
- **C. Giữ nguyên.** Lịch sử của quỹ đã xoá hiện như của quỹ mới trùng tên, và đổi tên quỹ mới kéo luôn lịch sử cũ.
- **Khuyên dùng: A** — cùng kết quả với B mà không cần thêm đường hoàn tác; theo đúng mẫu `markFundRemoved` của lần bán vàng/bạc.
- Nếu chọn B: làm Task 8 như viết, rồi thêm vào `removeSavingsFund` 1 lời gọi `markFundRemovedInSettlements(name)` sau khi ghi finance thành công; lỗi thì ghi lại quỹ vừa xoá từ bản đọc tươi (như `restoreCards`) và toast lỗi xoá quỹ hiện có. Nếu chọn C: bỏ Task 8.

### Q3 — Số tiền lớn hơn số dư/dư nợ (fb#4, fb#5)

- **A. Từ chối, không kẹp.** "Ghi một lần trả" lớn hơn dư nợ → toast `Thẻ "<tên>" chỉ còn nợ <số>.`, hộp giữ nguyên để sửa số. "Trừ tiền" lớn hơn số dư quỹ → ô số tiền báo đỏ "Quỹ chỉ còn <số>", nút Xác nhận tắt; nếu số dư vừa giảm ở tab khác thì hook từ chối với toast `Quỹ "<tên>" không đủ số dư để rút <số>.` (đúng câu của tất toán). Dư nợ âm (từ file nhập) được giữ nguyên, không bị nâng lên 0.
- **B. Kẹp về số dư đọc tươi + toast nói rõ phần bị bỏ.** Không chặn người dùng, nhưng số đã ghi khác số người dùng gõ.
- **Khuyên dùng: A** — cùng quy tắc "từ chối, không kẹp" mà `applyCardBalanceDelta` / `applySavingsFundDelta` đã dùng cho khoản chi gắn thẻ và tất toán; không có số nào bị âm thầm đổi.
- Nếu chọn B: Task 4 và Task 5 vẫn đi qua `applyCardBalanceDelta` / `applySavingsFundDelta`, nhưng khi nhận `insufficient-debt` / `insufficient-balance` thì gọi lại với đúng số dư còn lại và toast "Đã ghi <số thật> (chỉ còn <số> ₫)"; bỏ phần `overdrawn` trong hộp điều chỉnh; test đổi kỳ vọng tương ứng.

### Q4 — Tên cửa hàng vàng/bạc trùng nhau và id trùng trong file nhập (fb#7)

- **A. Bỏ qua.** Không có đường nào trong app tạo ra trùng (thêm/sửa cửa hàng đều chặn trùng tên, id do `nextId` cấp); chỉ file sửa tay mới có.
- **B. `dedupeNames` cho `goldStores`/`silverStores` trong `parseFinanceState`.** Không khử trùng id (không có cách an toàn nối lại lần tặng/bán về đúng lần mua).
- **Khuyên dùng: A** — rủi ro thực tế gần 0, mỗi lần parse thêm việc cho mọi người dùng.
- Nếu chọn B: thêm 1 task trước Checkpoint: trong `src/lib/finance/finance-storage.ts` đổi `goldStores: safeArray(metalStoreSchema, migrated.goldStores),` → `goldStores: dedupeNames(safeArray(metalStoreSchema, migrated.goldStores)),` và `silverStores: safeArray(metalStoreSchema, parsed.silverStores),` → `silverStores: dedupeNames(safeArray(metalStoreSchema, parsed.silverStores)),`; test trong `src/lib/__tests__/finance/finance-storage.test.ts`: lưu 2 cửa hàng cùng tên, `getStoredFinance().goldStores` chỉ còn cái đầu.

### Q5 — `dayKey`/`month` không hợp lệ trong `budget-data` (fb#9)

- **A. Giữ nguyên.** Bỏ phần tử khi đọc sẽ xoá vĩnh viễn cả bản ghi gần đúng (vd. `"2026-11-5"` vẫn được tính vào tháng 11) ở lần ghi kế tiếp; triệu chứng duy nhất là khoảng năm của lịch (giao diện), không sai số tiền.
- **B. Bỏ phần tử sai định dạng khi đọc** (`refine` bằng `isMonthKey` và `isDayKey` — cả 2 đã nằm ở `@/lib/date` sau Plan 1).
- **Khuyên dùng: A** — B có thể làm mất dữ liệu thật để sửa 1 lỗi hiển thị.
- Nếu chọn B: thêm 1 task trước Checkpoint: import `isDayKey`, `isMonthKey` từ `@/lib/date` (Plan 1 Task 5 đã dời `isDayKey` sang đó), thêm `.refine(isDayKey)` cho `expenseSchema.dayKey` và `.refine(isMonthKey)` cho `monthlySalarySchema.month` / `settlementSchema.month` trong `src/lib/budget/budget-storage.ts`; test: 1 phần tử sai định dạng bị bỏ, phần tử khác giữ nguyên.

## Phạm vi

| Phát hiện | Mô tả (file) | Task |
| --- | --- | --- |
| fb#1 | Sửa/xoá khoản chi theo id: khoản đã xoá ở tab khác vẫn báo thành công; id bị dùng lại (`nextId` = max+1) làm hộp đang mở ghi đè/xoá nhầm khoản khác và đổi nợ thẻ qua liên kết của nó; bản sửa ở tab khác bị ghi đè (`src/lib/budget/use-budget.ts` `updateExpense` ~:193–227, `removeExpense`; `src/features/budget/components/expense-list-card.tsx` `deletingId`) | Task 1 (Q1) |
| fb#8 | "Đã lưu" hiện cả khi lưu lương lỗi (`src/features/budget/components/salary-card.tsx` `handleSave`; `setSalary` trả `void`) | Task 2 |
| fb#6 | `applySavingsFundDelta` không chặn `NaN`/`Infinity`/≤ 0: `NaN` ghi thành `amount: null`, lần đọc sau bỏ cả quỹ; số âm "nạp" thành rút không qua kiểm tra số dư (`src/lib/finance/finance-storage.ts`) | Task 3 |
| fb#5 | `payCard` không kiểm tra thẻ còn tồn tại (báo thành công giả), trả quá dư nợ bị bỏ phần dư, dư nợ âm bị nâng lên 0 (`src/lib/finance/use-finance.ts` ~:636–652) | Task 4 (Q3) |
| fb#4a | "Điều chỉnh số dư" ghi số dư tuyệt đối tính lúc render, kẹp về 0, kèm mục tiêu/ghi chú bản chụp (`adjust-savings-fund-modal.tsx` `previewAmount` → `savings-tab.tsx` → `updateSavingsFund`) | Task 5 (Q3) |
| fb#4b | Đổi tên cửa hàng ghi luôn `price` bản chụp (`edit-metal-store-modal.tsx` → `useMetalActions.updateStore`), không kiểm tra cửa hàng còn tồn tại | Task 6 |
| fb#2 | `updateSavingsFund` không kiểm tra quỹ còn tồn tại (báo thành công, đổi tên lịch sử của quỹ đã xoá); chuỗi ghi chéo key (mục tiêu mua xe, `renameFundInSettlements`) không hoàn tác khi lỗi (`src/lib/finance/use-finance.ts` `updateSavingsFund`) | Task 7 |
| fb#3 | Tất toán tham chiếu quỹ theo tên: xoá quỹ → tạo lại/đổi tên trùng tên làm lịch sử gán nhầm (`budget-calculations.ts` ~:110 `settlementsMadeInMonth`, `budget-storage.ts` ~:84–90 `renameFundInSettlements`, `use-finance.ts` ~:582–584) | Task 8 (Q2) |
| fb#7 | `parseFinanceState` không khử trùng tên cửa hàng / id (chỉ qua file nhập/sửa tay) | Không làm (Q4-A) |
| fb#9 | `budget-storage.ts` nhận mọi chuỗi cho `dayKey`/`month` | Không làm (Q5-A) |

## Thay đổi ảnh hưởng tới các phần sau

- `useBudget().updateExpense(opened: Expense, input)` và `removeExpense(opened: Expense)` nhận cả khoản chi đã mở thay vì id. `EditExpenseModal.onSave(expense, input)` và `ExpenseListCard.onRemove(expense)` đổi theo. Ai gọi 2 hàm này sau plan phải truyền khoản chi lấy từ danh sách đang hiển thị.
- `useBudget().setSalary` và `useFinance().payCard` trả `boolean`. `SalaryCard.onSave`, `PayCreditCardModal.onPay`, `CreditCardsTab.onPayCard` trả `boolean`.
- `useFinance()` có thêm `adjustSavingsFund(name, "deposit" | "withdraw", amount): boolean`; `SavingsTab` có prop bắt buộc mới `onAdjustSavingsFund`; `AdjustSavingsFundModal.onConfirm(direction, amount): boolean`.
- `applySavingsFundDelta` có thêm lý do từ chối `"invalid-amount"`.
- `useFinance()` gọi `useMoneyVisibility()` (đã có context mặc định, không cần provider).
- `Settlement` có trường tuỳ chọn mới `fundRemoved?: boolean` — đi qua `parseBudgetState`, xuất/nhập file và đồng bộ cloud (Plan 5) như mọi trường khác; bản sao cũ không có trường này vẫn đọc được. `budget-storage.ts` export thêm `markFundRemovedInSettlements`. Plan 5 yêu cầu dữ liệu người dùng nhập mới phải thêm vào `isSnapshotEmpty`: `fundRemoved` chỉ là cờ trên 1 lần tất toán đã có, mà `isSnapshotEmpty` đã coi `budget.settlements.length > 0` là không rỗng — không cần sửa `data-transfer.ts`.
- `useMetalActions.updateStore` bỏ qua `price` của tham số (giá chỉ đổi qua `setStorePrice`).

## Cấu trúc file

```
src/lib/budget/
├── budget-calculations.ts      # Task 1 (sameExpense), Task 8 (fundDeleted đọc cờ)
├── budget-storage.ts           # Task 8 (schema fundRemoved, markFundRemovedInSettlements, renameFundInSettlements)
├── types.ts                    # Task 8 (Settlement.fundRemoved)
└── use-budget.ts               # Task 1, Task 2, Task 3
src/lib/finance/
├── finance-storage.ts          # Task 3
└── use-finance.ts              # Task 4, 5, 6, 7, 8
src/features/budget/components/
├── edit-expense-modal.tsx      # Task 1
├── expense-list-card.tsx       # Task 1
└── salary-card.tsx             # Task 2
src/features/finance/components/
├── adjust-savings-fund-modal.tsx  # Task 5
├── credit-cards-tab.tsx        # Task 4
├── finance-view.tsx            # Task 5
├── pay-credit-card-modal.tsx   # Task 4
└── savings-tab.tsx             # Task 5
README.md                       # Task 8
Test:
src/lib/__tests__/budget/{budget-calculations,budget-storage,use-budget}.test.ts
src/lib/__tests__/finance/{finance-storage,use-finance}.test.ts
src/features/budget/__tests__/components/{budget-view,edit-expense-modal,expense-list-card,salary-card}.test.tsx
src/features/finance/__tests__/components/{adjust-savings-fund-modal,credit-cards-tab,pay-credit-card-modal,savings-tab}.test.tsx
```

---

### Task 1: Từ chối sửa/xoá khoản chi đã đổi kể từ lúc mở hộp (fb#1)

**Files:**
- Modify: `src/lib/budget/budget-calculations.ts`
- Modify: `src/lib/budget/use-budget.ts`
- Modify: `src/features/budget/components/edit-expense-modal.tsx`
- Modify: `src/features/budget/components/expense-list-card.tsx`
- Test: `src/lib/__tests__/budget/budget-calculations.test.ts`, `src/lib/__tests__/budget/use-budget.test.ts`, `src/lib/__tests__/finance/use-finance.test.ts`, `src/features/budget/__tests__/components/expense-list-card.test.tsx`, `src/features/budget/__tests__/components/edit-expense-modal.test.tsx`

**Interfaces:**
```ts
function sameExpense(a: Expense, b: Expense): boolean // budget-calculations.ts
updateExpense: (opened: Expense, input: UpdateExpenseInput) => boolean
removeExpense: (opened: Expense) => boolean
EditExpenseModalProps["onSave"]: (expense: Expense, input: { amount: number; tag: TagSnapshot | null; note?: string }) => boolean
ExpenseListCardProps["onRemove"]: (expense: Expense) => void
```

- [ ] **Step 1: Viết test thất bại**

(a) `src/lib/__tests__/budget/budget-calculations.test.ts` — thêm `sameExpense` vào import:

```ts
  exceedsBudgetAmountLimit,
  MAX_BUDGET_AMOUNT,
} from "@/lib/budget/budget-calculations"
```
→
```ts
  exceedsBudgetAmountLimit,
  MAX_BUDGET_AMOUNT,
  sameExpense,
} from "@/lib/budget/budget-calculations"
```

Thêm vào cuối file:

```ts
describe("sameExpense", () => {
  const opened = expense({
    id: 2,
    dayKey: "2026-09-10",
    amount: 50_000,
    note: "Ăn trưa",
    tag: TAG_SHOPPING,
    card: { kind: "swipe", cardName: "Visa" },
  })

  it("matches a copy of the same expense", () => {
    const copy: Expense = { ...opened, tag: { ...TAG_SHOPPING }, card: { kind: "swipe", cardName: "Visa" } }

    expect(sameExpense(opened, copy)).toBe(true)
  })

  it("tells apart an expense that reused the id or was edited elsewhere", () => {
    expect(sameExpense(opened, { ...opened, id: 3 })).toBe(false)
    expect(sameExpense(opened, { ...opened, dayKey: "2026-09-11" })).toBe(false)
    expect(sameExpense(opened, { ...opened, amount: 55_000 })).toBe(false)
    expect(sameExpense(opened, { ...opened, note: undefined })).toBe(false)
    expect(sameExpense(opened, { ...opened, tag: TAG_RENT })).toBe(false)
    expect(sameExpense(opened, { ...opened, tag: null })).toBe(false)
    expect(sameExpense(opened, { ...opened, card: undefined })).toBe(false)
    expect(sameExpense(opened, { ...opened, card: { kind: "payment", cardName: "Visa" } })).toBe(false)
    expect(sameExpense(opened, { ...opened, card: { kind: "swipe", cardName: "Master" } })).toBe(false)
  })
})
```

(b) `src/lib/__tests__/budget/use-budget.test.ts` — thêm vào cuối file:

```ts
describe("useBudget — sửa/xoá khoản chi đã đổi ở nơi khác", () => {
  const VISA = { name: "Visa", balance: 2_500_000, min: 0, limit: 50_000_000, due: "15" }
  const OLDER: Expense = { id: 1, dayKey: "2026-11-02", amount: 30_000, tag: null }
  const LUNCH: Expense = { id: 2, dayKey: "2026-11-03", amount: 50_000, tag: null, note: "Ăn trưa" }
  // Tab khác xoá LUNCH rồi quẹt thẻ 1 khoản mới: nextId = id lớn nhất + 1 nên khoản mới lấy lại id 2.
  const REUSED: Expense = {
    id: 2,
    dayKey: "2026-11-04",
    amount: 400_000,
    tag: null,
    card: { kind: "swipe", cardName: "Visa" },
  }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderBudget() {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  // Tab khác ghi budget-data trong lúc hộp sửa / hộp xác nhận xoá ở tab này vẫn mở trên LUNCH.
  function writeFromOtherTab(expenses: Expense[]) {
    act(() => setStoredBudget({ ...getStoredBudget(), expenses }))
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [VISA] })
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, expenses: [LUNCH, OLDER] })
  })

  it("refuses to delete when the id now belongs to another expense, leaving it and the card debt alone", async () => {
    const result = await renderBudget()
    writeFromOtherTab([REUSED, OLDER])

    expect(run(() => result.current.removeExpense(LUNCH))).toBe(false)

    expect(getStoredBudget().expenses).toEqual([REUSED, OLDER])
    expect(getStoredFinance().cards[0].balance).toBe(2_500_000)
    expect(toast.error).toHaveBeenCalledWith("Khoản chi này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("refuses to save an edit over another expense that reused the id, leaving the card debt alone", async () => {
    const result = await renderBudget()
    writeFromOtherTab([REUSED, OLDER])

    const ok = run(() => result.current.updateExpense(LUNCH, { amount: 60_000, note: "Ăn trưa", tag: null }))

    expect(ok).toBe(false)
    expect(getStoredBudget().expenses).toEqual([REUSED, OLDER])
    expect(getStoredFinance().cards[0].balance).toBe(2_500_000)
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("says the expense is gone instead of reporting success when it was deleted elsewhere", async () => {
    const result = await renderBudget()
    writeFromOtherTab([OLDER])

    expect(run(() => result.current.updateExpense(LUNCH, { amount: 60_000, tag: null }))).toBe(false)
    expect(run(() => result.current.removeExpense(LUNCH))).toBe(false)

    expect(getStoredBudget().expenses).toEqual([OLDER])
    expect(toast.error).toHaveBeenCalledTimes(2)
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy khoản chi này nữa.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("does not overwrite an edit saved elsewhere while the edit box was open", async () => {
    const result = await renderBudget()
    writeFromOtherTab([{ ...LUNCH, amount: 55_000 }, OLDER])

    const ok = run(() => result.current.updateExpense(LUNCH, { amount: 60_000, note: "Ăn trưa", tag: null }))

    expect(ok).toBe(false)
    expect(getStoredBudget().expenses).toEqual([{ ...LUNCH, amount: 55_000 }, OLDER])
  })

  it("still edits and deletes an expense nobody else touched", async () => {
    const result = await renderBudget()

    const ok = run(() => result.current.updateExpense(LUNCH, { amount: 60_000, note: "Ăn trưa", tag: null }))
    expect(ok).toBe(true)
    const edited = { ...LUNCH, amount: 60_000 }
    expect(getStoredBudget().expenses).toEqual([edited, OLDER])

    expect(run(() => result.current.removeExpense(edited))).toBe(true)
    expect(getStoredBudget().expenses).toEqual([OLDER])
    expect(toast.error).not.toHaveBeenCalled()
  })
})
```

(c) `src/features/budget/__tests__/components/expense-list-card.test.tsx` — trong test `"asks for confirmation, naming the tag, amount and day, before removing an expense"`:

```tsx
    expect(onRemove).toHaveBeenCalledWith(2)
```
→
```tsx
    expect(onRemove).toHaveBeenCalledWith(EXPENSES[0])
```

Thêm ngay sau test `"keeps the expense when the confirmation is cancelled"` (neo: kết thúc của test đó):

```tsx
    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Không gắn thẻ" }))
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Huỷ" }))

    expect(onRemove).not.toHaveBeenCalled()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })
```
→
```tsx
    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Không gắn thẻ" }))
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Huỷ" }))

    expect(onRemove).not.toHaveBeenCalled()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("closes the confirmation when the expense changed elsewhere, even if its id came back", async () => {
    const onRemove = vi.fn()
    const { rerender } = render(<ExpenseListCard expenses={EXPENSES} onRemove={onRemove} onEdit={vi.fn()} />)
    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Mua sắm" }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()

    // Tab khác xoá khoản 50.000 ₫ rồi ghi 1 khoản mới lấy lại id 2.
    const reused: Expense = { id: 2, dayKey: "2026-09-02", amount: 900_000, tag: null, note: "Khoản khác" }
    rerender(<ExpenseListCard expenses={[reused, EXPENSES[1]]} onRemove={onRemove} onEdit={vi.fn()} />)

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(onRemove).not.toHaveBeenCalled()
  })
```

(d) `src/features/budget/__tests__/components/edit-expense-modal.test.tsx` — hộp gửi cả khoản chi đã mở. Chạy:

```bash
sed -i -E 's/toHaveBeenCalledWith\(1, \{/toHaveBeenCalledWith(EXPENSE, {/; s/toHaveBeenCalledWith\(3, \{/toHaveBeenCalledWith(COFFEE_EXPENSE, {/; s/toHaveBeenCalledWith\(10, \{/toHaveBeenCalledWith(SWIPE, {/' src/features/budget/__tests__/components/edit-expense-modal.test.tsx
grep -nE "toHaveBeenCalledWith\((1|3|10), " src/features/budget/__tests__/components/edit-expense-modal.test.tsx
```
Expected: `grep` không in gì; 5 dòng đã đổi (2 × `EXPENSE`, 2 × `COFFEE_EXPENSE`, 1 × `SWIPE` — đúng fixture mà từng test render).

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/budget-calculations.test.ts src/lib/__tests__/budget/use-budget.test.ts src/features/budget/__tests__/components/expense-list-card.test.tsx src/features/budget/__tests__/components/edit-expense-modal.test.tsx`
Expected: FAIL — `sameExpense is not a function`; các test mới của `useBudget` nhận `true` thay vì `false` (hàm cũ coi tham số là id, không tìm thấy gì nên vẫn ghi và báo "Đã xoá khoản chi"/"Đã cập nhật khoản chi"); `onRemove` nhận `2` thay vì khoản chi; hộp xác nhận vẫn mở trên khoản chi mới mang id 2; `onSave` nhận `1`/`3`/`10`.

- [ ] **Step 3: Sửa code**

(a) `src/lib/budget/budget-calculations.ts` — thêm hàm ngay trước khai báo `SettlementListItem`:

```ts
type SettlementListItem = Settlement & { dayKey: string; fundDeleted: boolean }
```
→
```ts
// Khoản chi người dùng đã mở (hộp sửa, hộp xác nhận xoá) có còn y nguyên như bản đang lưu không. So từng trường:
// cùng id mà khác nội dung là khoản khác (id được dùng lại sau khi xoá khoản có id lớn nhất) hoặc đã bị sửa ở nơi khác.
function sameExpense(a: Expense, b: Expense): boolean {
  return (
    a.id === b.id &&
    a.dayKey === b.dayKey &&
    a.amount === b.amount &&
    a.note === b.note &&
    a.tag?.label === b.tag?.label &&
    a.tag?.emoji === b.tag?.emoji &&
    a.tag?.tint === b.tag?.tint &&
    a.card?.kind === b.card?.kind &&
    a.card?.cardName === b.card?.cardName
  )
}

type SettlementListItem = Settlement & { dayKey: string; fundDeleted: boolean }
```

Export:

```ts
export {
  countedAmount,
```
→
```ts
export {
  countedAmount,
  sameExpense,
```

(b) `src/lib/budget/use-budget.ts` — import:

```ts
import { cardDebtDelta } from "@/lib/budget/card-link"
```
→
```ts
import { cardDebtDelta } from "@/lib/budget/card-link"
import { sameExpense } from "@/lib/budget/budget-calculations"
```

Thêm hàm cấp module ngay sau `UpdateExpenseInput`:

```ts
interface UpdateExpenseInput {
  amount: number
  note?: string
  tag: Expense["tag"]
}
```
→
```ts
interface UpdateExpenseInput {
  amount: number
  note?: string
  tag: Expense["tag"]
}

// Hộp sửa / hộp xác nhận xoá mở trên 1 bản chụp khoản chi; trong lúc mở, tab khác có thể đã xoá khoản đó (rồi 1
// khoản mới lấy lại đúng id — nextId = id lớn nhất + 1) hoặc sửa nó. Tra theo id rồi so cả nội dung: lệch là từ
// chối, không ghi đè/xoá nhầm (và không đổi nợ thẻ qua liên kết của) 1 khoản người dùng chưa từng thấy.
function findOpenedExpense(expenses: Expense[], opened: Expense): Expense | null {
  const original = expenses.find((e) => e.id === opened.id)
  if (!original) {
    toast.error("Không tìm thấy khoản chi này nữa.")
    return null
  }
  if (!sameExpense(original, opened)) {
    toast.error("Khoản chi này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    return null
  }
  return original
}
```

`updateExpense`:

```ts
    (id: number, input: UpdateExpenseInput): boolean => {
      const current = getStoredBudget()
      const original = current.expenses.find((e) => e.id === id)
      const step = syncCardDebt(original?.card, original ? input.amount - original.amount : 0)
```
→
```ts
    (opened: Expense, input: UpdateExpenseInput): boolean => {
      const current = getStoredBudget()
      const original = findOpenedExpense(current.expenses, opened)
      if (!original) return false
      const step = syncCardDebt(original.card, input.amount - original.amount)
```

```ts
        { ...current, expenses: current.expenses.map((e) => (e.id === id ? edited(e) : e)) },
```
→
```ts
        { ...current, expenses: current.expenses.map((e) => (e.id === original.id ? edited(e) : e)) },
```

`removeExpense`:

```ts
    (id: number): boolean => {
      const current = getStoredBudget()
      const original = current.expenses.find((e) => e.id === id)
      const amount = original?.amount ?? 0
      const step = syncCardDebt(original?.card, -amount)
```
→
```ts
    (opened: Expense): boolean => {
      const current = getStoredBudget()
      const original = findOpenedExpense(current.expenses, opened)
      if (!original) return false
      const amount = original.amount
      const step = syncCardDebt(original.card, -amount)
```

```ts
        { ...current, expenses: current.expenses.filter((e) => e.id !== id) },
```
→
```ts
        { ...current, expenses: current.expenses.filter((e) => e.id !== original.id) },
```

(c) `src/features/budget/components/edit-expense-modal.tsx`:

```ts
  onSave: (id: number, input: { amount: number; tag: TagSnapshot | null; note?: string }) => boolean
```
→
```ts
  // Gửi đúng khoản chi lúc mở hộp (không chỉ id): hook so với bản đang lưu, lệch thì từ chối.
  onSave: (expense: Expense, input: { amount: number; tag: TagSnapshot | null; note?: string }) => boolean
```

```ts
    const saved = onSave(currentExpense.id, {
```
→
```ts
    const saved = onSave(currentExpense, {
```

(d) `src/features/budget/components/expense-list-card.tsx` — import:

```ts
import {
  groupExpensesByDay,
  UNTAGGED_EMOJI,
```
→
```ts
import {
  groupExpensesByDay,
  sameExpense,
  UNTAGGED_EMOJI,
```

Props:

```ts
  onRemove: (id: number) => void
```
→
```ts
  // Nhận đúng khoản chi đang hiện trong hộp xác nhận — hook so với bản đang lưu trước khi xoá.
  onRemove: (expense: Expense) => void
```

State:

```ts
  // Như mọi nút xoá ở trang Tài chính: thùng rác chỉ mở hộp xác nhận. Tra lại theo id trên danh
  // sách hiện tại — khoản chi đã biến mất (vd. tab khác vừa xoá) thì hộp tự đóng.
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const deleting = expenses.find((e) => e.id === deletingId) ?? null
```
→
```ts
  // Như mọi nút xoá ở trang Tài chính: thùng rác chỉ mở hộp xác nhận. Giữ bản chụp khoản chi lúc bấm; khoản đó
  // không còn y nguyên trên danh sách hiện tại (tab khác vừa xoá, sửa, hay 1 khoản mới lấy lại id) thì hộp tự đóng.
  const [deletingSnapshot, setDeletingSnapshot] = useState<Expense | null>(null)
  const deleting = deletingSnapshot && expenses.some((e) => sameExpense(e, deletingSnapshot)) ? deletingSnapshot : null
```

```tsx
                              onClick={() => setDeletingId(e.id)}
```
→
```tsx
                              onClick={() => setDeletingSnapshot(e)}
```

```tsx
        onOpenChange={(open) => !open && setDeletingId(null)}
```
→
```tsx
        onOpenChange={(open) => !open && setDeletingSnapshot(null)}
```

```tsx
          if (deleting) onRemove(deleting.id)
```
→
```tsx
          if (deleting) onRemove(deleting)
```

`budget-view.tsx` không đổi: `onRemove={removeExpense}` và `onSave={updateExpense}` khớp kiểu mới; `editingExpense` là bản chụp lúc bấm Sửa.

(e) Test cũ gọi theo id — thêm helper ngay sau `vi.mock` ở **cả hai** file `src/lib/__tests__/budget/use-budget.test.ts` và `src/lib/__tests__/finance/use-finance.test.ts`:

`use-budget.test.ts`:
```ts
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("useBudget", () => {
```
→
```ts
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

// Hộp sửa / hộp xác nhận xoá luôn mở trên bản khoản chi đang lưu — test lấy đúng bản đó như UI.
function openedExpense(id: number): Expense {
  const expense = getStoredBudget().expenses.find((e) => e.id === id)
  if (!expense) throw new Error(`Không có khoản chi id ${id}`)
  return expense
}

describe("useBudget", () => {
```

`use-finance.test.ts` (đã import `getStoredBudget` và `type Expense`):
```ts
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

describe("useFinance", () => {
```
→
```ts
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

// Hộp xác nhận xoá luôn mở trên bản khoản chi đang lưu — test lấy đúng bản đó như UI.
function openedExpense(id: number): Expense {
  const expense = getStoredBudget().expenses.find((e) => e.id === id)
  if (!expense) throw new Error(`Không có khoản chi id ${id}`)
  return expense
}

describe("useFinance", () => {
```

Rồi đổi mọi lời gọi cũ theo id (31 chỗ ở `use-budget.test.ts`, 2 chỗ ở `use-finance.test.ts`; regex chỉ nhận đúng các tên biến id đang dùng nên không đụng test mới ở Step 1):

```bash
sed -i -E 's/\.(updateExpense|removeExpense)\((removeId|editId|id|swipeId|paymentId|first|second|[0-9]+)([,)])/.\1(openedExpense(\2)\3/g' src/lib/__tests__/budget/use-budget.test.ts src/lib/__tests__/finance/use-finance.test.ts
grep -nE "(updateExpense|removeExpense)\((removeId|editId|id|swipeId|paymentId|first|second|[0-9]+)[,)]" src/lib/__tests__/budget/use-budget.test.ts src/lib/__tests__/finance/use-finance.test.ts
grep -c "Expense(openedExpense(" src/lib/__tests__/budget/use-budget.test.ts src/lib/__tests__/finance/use-finance.test.ts
npx prettier --write src/lib/__tests__/budget/use-budget.test.ts src/lib/__tests__/finance/use-finance.test.ts
```
Expected: `grep -nE` không in gì; `grep -c` in `…use-budget.test.ts:31` và `…use-finance.test.ts:2`. Mọi id được đổi đều còn tồn tại lúc gọi (đã rà: kể cả test "puts the debt back when an edit or a delete cannot be saved" — chỉ phép ghi bị hỏng, phép đọc của `openedExpense` vẫn chạy).

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget src/lib/__tests__/finance/use-finance.test.ts src/features/budget`
Expected: PASS. Test cũ khẳng định hành vi cũ và đã đổi ở trên: `"asks for confirmation, naming the tag, amount and day, before removing an expense"` (`onRemove(2)`), 5 assertion `onSave` của `edit-expense-modal.test.tsx`, và mọi lời gọi `updateExpense`/`removeExpense` theo id.

Rà nơi gọi: `grep -rn "updateExpense\|removeExpense\|onRemove=\|onSave={updateExpense}" src --include=*.tsx --include=*.ts | grep -v __tests__` — chỉ còn `use-budget.ts`, `budget-view.tsx`, `expense-list-card.tsx`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/budget-calculations.ts src/lib/budget/use-budget.ts src/features/budget/components/edit-expense-modal.tsx src/features/budget/components/expense-list-card.tsx src/lib/__tests__/budget/budget-calculations.test.ts src/lib/__tests__/budget/use-budget.test.ts src/lib/__tests__/finance/use-finance.test.ts src/features/budget/__tests__/components/expense-list-card.test.tsx src/features/budget/__tests__/components/edit-expense-modal.test.tsx
git commit -m "fix: refuse editing or deleting an expense that changed since it was opened"
```

---

### Task 2: "Đã lưu" lương chỉ hiện khi lưu thật (fb#8)

**Files:**
- Modify: `src/lib/budget/use-budget.ts`
- Modify: `src/features/budget/components/salary-card.tsx`
- Test: `src/lib/__tests__/budget/use-budget.test.ts`, `src/features/budget/__tests__/components/salary-card.test.tsx`

**Interfaces:**
```ts
setSalary: (month: string, amount: number) => boolean
SalaryCardProps["onSave"]: (month: string, amount: number) => boolean
```

- [ ] **Step 1: Viết test thất bại**

`src/lib/__tests__/budget/use-budget.test.ts` — thêm ngay sau test `"names the month in words in the salary toast"`:

```ts
    act(() => result.current.setSalary("2026-09", 20_000_000))

    expect(toast.success).toHaveBeenCalledWith("Đã lưu lương tháng 9, 2026")
  })
```
→
```ts
    act(() => result.current.setSalary("2026-09", 20_000_000))

    expect(toast.success).toHaveBeenCalledWith("Đã lưu lương tháng 9, 2026")
  })

  it("setSalary returns true once saved, and false while keeping the old salary when storage is full", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    let saved: boolean | undefined
    act(() => {
      saved = result.current.setSalary("2026-09", 20_000_000)
    })
    expect(saved).toBe(true)

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })
    act(() => {
      saved = result.current.setSalary("2026-09", 25_000_000)
    })
    spy.mockRestore()

    expect(saved).toBe(false)
    expect(getStoredBudget().salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
    expect(toast.error).toHaveBeenCalledWith("Không thể lưu lương. Vui lòng thử lại.")
  })
```

`src/features/budget/__tests__/components/salary-card.test.tsx` — thêm ngay sau test `"lets the user save 0 đ for a month that has no salary yet"`:

```tsx
    expect(onSave).toHaveBeenCalledWith("2026-09", 0)
  })
```
→
```tsx
    expect(onSave).toHaveBeenCalledWith("2026-09", 0)
  })

  it("shows Đã lưu only once the salary was really saved", () => {
    const onSave = vi.fn(() => false)
    render(<SalaryCard month="2026-09" salary={0} recorded={false} onSave={onSave} />)

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "20000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith("2026-09", 20_000_000)
    expect(screen.queryByText("Đã lưu")).not.toBeInTheDocument()

    onSave.mockReturnValue(true)
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(screen.getByText("Đã lưu")).toBeInTheDocument()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/use-budget.test.ts src/features/budget/__tests__/components/salary-card.test.tsx`
Expected: FAIL — `setSalary` trả `undefined` (không phải `true`/`false`); "Đã lưu" hiện ngay sau lần lưu bị từ chối.

- [ ] **Step 3: Sửa code**

`src/lib/budget/use-budget.ts`:

```ts
  const setSalary = useCallback(
    (month: string, amount: number) => {
      const current = getStoredBudget()
      try {
        const exists = current.salaries.some((s) => s.month === month)
        persist({
          ...current,
          salaries: exists
            ? current.salaries.map((s) => (s.month === month ? { ...s, amount } : s))
            : [...current.salaries, { month, amount }],
        })
        toast.success(`Đã lưu lương ${formatMonthKey(month).toLowerCase()}`)
      } catch {
        toast.error("Không thể lưu lương. Vui lòng thử lại.")
      }
    },
    [persist]
  )
```
→
```ts
  const setSalary = useCallback(
    (month: string, amount: number): boolean => {
      const current = getStoredBudget()
      try {
        const exists = current.salaries.some((s) => s.month === month)
        persist({
          ...current,
          salaries: exists
            ? current.salaries.map((s) => (s.month === month ? { ...s, amount } : s))
            : [...current.salaries, { month, amount }],
        })
        toast.success(`Đã lưu lương ${formatMonthKey(month).toLowerCase()}`)
        return true
      } catch {
        toast.error("Không thể lưu lương. Vui lòng thử lại.")
        return false
      }
    },
    [persist]
  )
```

`src/features/budget/components/salary-card.tsx`:

```ts
  onSave: (month: string, amount: number) => void
```
→
```ts
  // true khi đã lưu thật — chỉ khi đó mới hiện "Đã lưu".
  onSave: (month: string, amount: number) => boolean
```

```ts
  function handleSave() {
    onSave(month, Number(amount) || 0)
    setSaved(true)
  }
```
→
```ts
  function handleSave() {
    if (onSave(month, Number(amount) || 0)) setSaved(true)
  }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget/use-budget.test.ts src/features/budget/__tests__/components/salary-card.test.tsx src/features/budget/__tests__/components/budget-view.test.tsx`
Expected: PASS. Không test cũ nào khẳng định "Đã lưu" hiện sau lần lưu lỗi; các test `SalaryCard` cũ truyền `vi.fn()` (trả `undefined`) vẫn qua vì không kiểm "Đã lưu".

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/use-budget.ts src/features/budget/components/salary-card.tsx src/lib/__tests__/budget/use-budget.test.ts src/features/budget/__tests__/components/salary-card.test.tsx
git commit -m "fix: show Đã lưu on the salary card only after the salary is saved"
```

---

### Task 3: `applySavingsFundDelta` từ chối số tiền không phải số dương (fb#6)

**Files:**
- Modify: `src/lib/finance/finance-storage.ts`
- Modify: `src/lib/budget/use-budget.ts`
- Test: `src/lib/__tests__/finance/finance-storage.test.ts`, `src/lib/__tests__/budget/use-budget.test.ts`

**Interfaces:**
```ts
type ApplySavingsFundDeltaResult =
  | { ok: true; before: number; after: number }
  | { ok: false; reason: "fund-not-found" | "insufficient-balance" | "invalid-amount" }
```

- [ ] **Step 1: Viết test thất bại**

`src/lib/__tests__/finance/finance-storage.test.ts` — thêm vào cuối `describe("applySavingsFundDelta")`, ngay sau test `"always reads the current stored value, not a stale one"`:

```ts
    const result = applySavingsFundDelta("Quỹ A", "deposit", 1_000)

    expect(result).toEqual({ ok: true, before: 9_000, after: 10_000 })
  })
})
```
→
```ts
    const result = applySavingsFundDelta("Quỹ A", "deposit", 1_000)

    expect(result).toEqual({ ok: true, before: 9_000, after: 10_000 })
  })

  it("refuses an amount that is not a positive number and leaves storage untouched", () => {
    const before = window.localStorage.getItem(FINANCE_STORAGE_KEY)

    for (const amount of [NaN, Infinity, 0, -5_000]) {
      expect(applySavingsFundDelta("Quỹ A", "deposit", amount)).toEqual({ ok: false, reason: "invalid-amount" })
      expect(applySavingsFundDelta("Quỹ A", "withdraw", amount)).toEqual({ ok: false, reason: "invalid-amount" })
    }

    expect(window.localStorage.getItem(FINANCE_STORAGE_KEY)).toBe(before)
    expect(getStoredFinance().savings[0].amount).toBe(100_000)
  })
})
```

`src/lib/__tests__/budget/use-budget.test.ts` — thêm vào cuối file:

```ts
describe("useBudget — số tiền tất toán không hợp lệ", () => {
  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [{ name: "Quỹ A", amount: 100_000, target: 0 }] })
  })

  it("refuses NaN without touching the fund or writing a settlement", async () => {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))

    let ok: boolean | undefined
    act(() => {
      ok = result.current.confirmSettlement("2026-09", "Quỹ A", "deposit", NaN)
    })

    expect(ok).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Số tiền tất toán không hợp lệ.")
    expect(getStoredFinance().savings).toEqual([{ name: "Quỹ A", amount: 100_000, target: 0 }])
    expect(getStoredBudget().settlements).toEqual([])
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/finance/finance-storage.test.ts src/lib/__tests__/budget/use-budget.test.ts`
Expected: FAIL — `applySavingsFundDelta` trả `ok: true` (nạp `NaN` → quỹ bị bỏ khi đọc lại; rút `-5_000` thành nạp 5.000); `confirmSettlement` trả `true` và quỹ "Quỹ A" biến mất khỏi `savings`.

- [ ] **Step 3: Sửa code**

`src/lib/finance/finance-storage.ts`:

```ts
type ApplySavingsFundDeltaResult =
  { ok: true; before: number; after: number } | { ok: false; reason: "fund-not-found" | "insufficient-balance" }
```
→
```ts
type ApplySavingsFundDeltaResult =
  | { ok: true; before: number; after: number }
  | { ok: false; reason: "fund-not-found" | "insufficient-balance" | "invalid-amount" }
```

```ts
): ApplySavingsFundDeltaResult {
  const current = getStoredFinance()
  const fund = current.savings.find((f) => f.name === name)
```
→
```ts
): ApplySavingsFundDeltaResult {
  // NaN/Infinity ghi vào JSON thành null — lần đọc sau savingsFundSchema bỏ luôn cả quỹ; số âm thì "nạp" thành rút
  // mà không qua kiểm tra số dư (như applyCardBalanceDelta).
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: "invalid-amount" }
  const current = getStoredFinance()
  const fund = current.savings.find((f) => f.name === name)
```

`src/lib/budget/use-budget.ts` — trong `confirmSettlement`:

```ts
      if (!result.ok) {
        toast.error(
          result.reason === "fund-not-found"
            ? `Không tìm thấy quỹ "${fundName}".`
            : `Quỹ "${fundName}" không đủ số dư để rút ${formatMoney(amount, hidden)}.`
        )
        return false
      }
```
→
```ts
      if (!result.ok) {
        toast.error(
          result.reason === "fund-not-found"
            ? `Không tìm thấy quỹ "${fundName}".`
            : result.reason === "invalid-amount"
              ? "Số tiền tất toán không hợp lệ."
              : `Quỹ "${fundName}" không đủ số dư để rút ${formatMoney(amount, hidden)}.`
        )
        return false
      }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/finance/finance-storage.test.ts src/lib/__tests__/budget/use-budget.test.ts src/features/budget/__tests__/components/budget-view.test.tsx`
Expected: PASS. Không test cũ nào khẳng định hành vi nhận `NaN`/số âm.

- [ ] **Step 5: Commit**

```bash
git add src/lib/finance/finance-storage.ts src/lib/budget/use-budget.ts src/lib/__tests__/finance/finance-storage.test.ts src/lib/__tests__/budget/use-budget.test.ts
git commit -m "fix: refuse a savings fund change that is not a positive number"
```

---

### Task 4: Trả thẻ quá dư nợ bị từ chối thay vì kẹp về 0 (fb#5)

**Files:**
- Modify: `src/lib/finance/use-finance.ts`
- Modify: `src/features/finance/components/pay-credit-card-modal.tsx`
- Modify: `src/features/finance/components/credit-cards-tab.tsx`
- Test: `src/lib/__tests__/finance/use-finance.test.ts`, `src/features/finance/__tests__/components/pay-credit-card-modal.test.tsx`, `src/features/finance/__tests__/components/credit-cards-tab.test.tsx`

**Interfaces:**
```ts
payCard: (name: string, amount: number) => boolean
PayCreditCardModalProps["onPay"]: (name: string, amount: number) => boolean
CreditCardsTabProps["onPayCard"]: (name: string, amount: number) => boolean
```

- [ ] **Step 1: Viết test thất bại**

`src/lib/__tests__/finance/use-finance.test.ts` — thay test cũ khẳng định kẹp về 0:

```ts
  it("payCard reduces the matching card's balance and never goes below zero", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" })
    })
    act(() => {
      result.current.payCard("Thẻ A", 500_000)
    })
    expect(result.current.cards[0].balance).toBe(1_500_000)

    act(() => {
      result.current.payCard("Thẻ A", 10_000_000)
    })
    expect(result.current.cards[0].balance).toBe(0)
  })
```
→
```ts
  it("payCard lowers the debt and refuses a payment larger than the debt instead of dropping the rest", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.cards).toEqual([]))

    act(() => {
      result.current.addCard({ name: "Thẻ A", balance: 2_000_000, min: 200_000, limit: 10_000_000, due: "15" })
    })
    let paid: boolean | undefined
    act(() => {
      paid = result.current.payCard("Thẻ A", 500_000)
    })
    expect(paid).toBe(true)
    expect(result.current.cards[0].balance).toBe(1_500_000)

    act(() => {
      paid = result.current.payCard("Thẻ A", 10_000_000)
    })
    expect(paid).toBe(false)
    expect(result.current.cards[0].balance).toBe(1_500_000)
    expect(toast.error).toHaveBeenCalledWith('Thẻ "Thẻ A" chỉ còn nợ 1.500.000 ₫.')
  })
```

Thêm vào cuối file:

```ts
describe("useFinance — trả nợ thẻ", () => {
  const VISA = { name: "Visa", balance: 2_000_000, min: 0, limit: 50_000_000, due: "15" }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [VISA] })
  })

  it("refuses to pay a card deleted in another tab instead of reporting success", async () => {
    const result = await renderFinance()
    // Tab khác vừa xoá thẻ: ghi thẳng, chưa bắn sự kiện — hộp "Ghi một lần trả" ở tab này vẫn mở.
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ ...getStoredFinance(), cards: [] }))

    expect(run(() => result.current.payCard("Visa", 500_000))).toBe(false)

    expect(getStoredFinance().cards).toEqual([])
    expect(toast.error).toHaveBeenCalledWith('Không tìm thấy thẻ "Visa".')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("keeps a negative imported debt instead of raising it to 0", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, cards: [{ ...VISA, balance: -300_000 }] })
    const result = await renderFinance()

    expect(run(() => result.current.payCard("Visa", 100_000))).toBe(false)

    expect(getStoredFinance().cards[0].balance).toBe(-300_000)
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Thẻ "Visa" chỉ còn nợ'))
  })

  it("refuses a payment that is not a positive number", async () => {
    const result = await renderFinance()

    expect(run(() => result.current.payCard("Visa", 0))).toBe(false)
    expect(run(() => result.current.payCard("Visa", NaN))).toBe(false)

    expect(getStoredFinance().cards[0].balance).toBe(2_000_000)
    expect(toast.error).toHaveBeenCalledWith("Số tiền trả phải lớn hơn 0.")
    expect(toast.success).not.toHaveBeenCalled()
  })
})
```

`src/features/finance/__tests__/components/pay-credit-card-modal.test.tsx` — test đóng hộp giờ cần `onPay` trả `true`:

```tsx
  it("records the payment and closes on Lưu", () => {
    const onPay = vi.fn()
```
→
```tsx
  it("records the payment and closes on Lưu", () => {
    const onPay = vi.fn(() => true)
```

Thêm test mới ngay trước test `"closes without recording a payment on Huỷ"`:

```tsx
  it("closes without recording a payment on Huỷ", () => {
```
→
```tsx
  it("stays open with the amount kept when the payment is refused", () => {
    const onOpenChange = vi.fn()
    render(<PayCreditCardModal card={CARD} onOpenChange={onOpenChange} onPay={vi.fn(() => false)} />)

    fireEvent.change(screen.getByLabelText("Số tiền trả", { exact: false }), { target: { value: "9000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Số tiền trả", { exact: false })).toHaveValue("9.000.000")
  })

  it("closes without recording a payment on Huỷ", () => {
```

`src/features/finance/__tests__/components/credit-cards-tab.test.tsx` — thêm test mới ngay trước test `"closes the payment form without calling onPayCard when Huỷ is clicked"`:

```tsx
  it("closes the payment form without calling onPayCard when Huỷ is clicked", () => {
```
→
```tsx
  it("keeps the payment form open when the payment is refused", () => {
    render(
      <CreditCardsTab
        cards={[CARD]}
        onAddCard={vi.fn()}
        onPayCard={vi.fn(() => false)}
        onUpdateCard={vi.fn()}
        onRemoveCard={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Ghi một lần trả" }))
    fireEvent.change(screen.getByLabelText("Số tiền trả", { exact: false }), { target: { value: "9000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(screen.getByLabelText("Số tiền trả", { exact: false })).toBeInTheDocument()
  })

  it("closes the payment form without calling onPayCard when Huỷ is clicked", () => {
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/finance/use-finance.test.ts src/features/finance/__tests__/components/pay-credit-card-modal.test.tsx src/features/finance/__tests__/components/credit-cards-tab.test.tsx`
Expected: FAIL — `payCard` trả `undefined`, trả 10.000.000 kẹp nợ về 0, thẻ đã xoá vẫn báo "Đã ghi nhận thanh toán", nợ âm bị nâng lên 0, `NaN` làm mất cả thẻ; hộp/ form trả nợ đóng dù `onPay` trả `false`.

- [ ] **Step 3: Sửa code**

`src/lib/finance/use-finance.ts` — import:

```ts
import {
  DEFAULT_FINANCE_STATE,
  FINANCE_STORAGE_KEY,
  getStoredFinance,
  setStoredFinance,
  type FinanceState,
} from "@/lib/finance/finance-storage"
```
→
```ts
import {
  applyCardBalanceDelta,
  DEFAULT_FINANCE_STATE,
  FINANCE_STORAGE_KEY,
  getStoredFinance,
  setStoredFinance,
  type ApplyCardBalanceDeltaResult,
  type FinanceState,
} from "@/lib/finance/finance-storage"
```

```ts
import { toast } from "sonner"
import { getCarGoalFundName, setCarGoalFundName } from "@/lib/goals/car-goal-storage"
```
→
```ts
import { toast } from "sonner"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import { getCarGoalFundName, setCarGoalFundName } from "@/lib/goals/car-goal-storage"
```

```ts
function useFinance() {
  const [state, setState] = useState<FinanceState>(DEFAULT_FINANCE_STATE)
  const [hydrated, setHydrated] = useState(false)
```
→
```ts
function useFinance() {
  const [state, setState] = useState<FinanceState>(DEFAULT_FINANCE_STATE)
  const [hydrated, setHydrated] = useState(false)
  const { hidden } = useMoneyVisibility()
```

```ts
  const payCard = useCallback(
    (name: string, amount: number) => {
      const current = getStoredFinance()
      try {
        persist({
          ...current,
          cards: current.cards.map((card) =>
            card.name === name ? { ...card, balance: Math.max(card.balance - amount, 0) } : card
          ),
        })
        toast.success(`Đã ghi nhận thanh toán cho thẻ "${name}"`)
      } catch {
        toast.error("Không thể ghi nhận thanh toán. Vui lòng thử lại.")
      }
    },
    [persist]
  )
```
→
```ts
  // Trừ nợ qua applyCardBalanceDelta (đọc tươi): trả quá dư nợ thì từ chối, không âm thầm kẹp về 0 (số đã trả thật
  // không khớp số ghi); dư nợ âm từ file nhập giữ nguyên; thẻ vừa bị xoá ở tab khác thì báo, không báo thành công giả.
  const payCard = useCallback(
    (name: string, amount: number): boolean => {
      if (!Number.isFinite(amount) || amount <= 0) {
        toast.error("Số tiền trả phải lớn hơn 0.")
        return false
      }
      let result: ApplyCardBalanceDeltaResult
      try {
        result = applyCardBalanceDelta(name, -amount)
      } catch {
        toast.error("Không thể ghi nhận thanh toán. Vui lòng thử lại.")
        return false
      }
      if (!result.ok) {
        toast.error(
          result.reason === "insufficient-debt"
            ? `Thẻ "${name}" chỉ còn nợ ${formatMoney(result.balance, hidden)}.`
            : result.reason === "card-not-found"
              ? `Không tìm thấy thẻ "${name}".`
              : "Số tiền trả phải lớn hơn 0."
        )
        return false
      }
      toast.success(`Đã ghi nhận thanh toán cho thẻ "${name}"`)
      return true
    },
    [hidden]
  )
```

(`applyCardBalanceDelta` ghi qua `setStoredFinance` → `notifyDataChanged()` → `reload` cập nhật state ngay trong tab này, nên không cần `persist`.)

`src/features/finance/components/pay-credit-card-modal.tsx`:

```ts
  onPay: (name: string, amount: number) => void
```
→
```ts
  // true khi đã ghi — hộp chỉ đóng khi đó; bị từ chối (vd. trả quá dư nợ) thì giữ số vừa gõ để sửa.
  onPay: (name: string, amount: number) => boolean
```

```ts
  function handlePay() {
    onPay(currentName, Number(amount) || 0)
    onOpenChange(false)
  }
```
→
```ts
  function handlePay() {
    if (onPay(currentName, Number(amount) || 0)) onOpenChange(false)
  }
```

`src/features/finance/components/credit-cards-tab.tsx`:

```ts
  onPayCard: (name: string, amount: number) => void
```
→
```ts
  onPayCard: (name: string, amount: number) => boolean
```

```tsx
        onPay={(name, amount) => {
          onPayCard(name, amount)
          setPayCard("")
        }}
```
→
```tsx
        onPay={(name, amount) => {
          const paid = onPayCard(name, amount)
          if (paid) setPayCard("")
          return paid
        }}
```

`finance-view.tsx` không đổi (`onPayCard={payCard}` khớp kiểu mới).

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/finance/use-finance.test.ts src/features/finance`
Expected: PASS. Test cũ khẳng định hành vi cũ, đã thay/sửa ở trên: `"payCard reduces the matching card's balance and never goes below zero"`, `"records the payment and closes on Lưu"`. Các test `payCard` khác (`"payCard shows a success toast when the write succeeds"`, `"payCard shows an error toast and does not update state when storage write fails"` — lần `setItem` đầu tiên vẫn là lần ghi finance-data) giữ nguyên và vẫn qua.

- [ ] **Step 5: Commit**

```bash
git add src/lib/finance/use-finance.ts src/features/finance/components/pay-credit-card-modal.tsx src/features/finance/components/credit-cards-tab.tsx src/lib/__tests__/finance/use-finance.test.ts src/features/finance/__tests__/components/pay-credit-card-modal.test.tsx src/features/finance/__tests__/components/credit-cards-tab.test.tsx
git commit -m "fix: refuse a card payment larger than the debt instead of clamping it to zero"
```

---

### Task 5: "Điều chỉnh số dư" cộng/trừ trên số dư đọc tươi, không kẹp về 0 (fb#4a)

**Files:**
- Modify: `src/lib/finance/use-finance.ts`
- Modify: `src/features/finance/components/adjust-savings-fund-modal.tsx`
- Modify: `src/features/finance/components/savings-tab.tsx`
- Modify: `src/features/finance/components/finance-view.tsx`
- Test: `src/lib/__tests__/finance/use-finance.test.ts`, `src/features/finance/__tests__/components/adjust-savings-fund-modal.test.tsx`, `src/features/finance/__tests__/components/savings-tab.test.tsx`

**Interfaces:**
```ts
adjustSavingsFund: (name: string, direction: "deposit" | "withdraw", amount: number) => boolean
AdjustSavingsFundModalProps["onConfirm"]: (direction: "deposit" | "withdraw", amount: number) => boolean
SavingsTabProps["onAdjustSavingsFund"]: (name: string, direction: "deposit" | "withdraw", amount: number) => boolean
```

- [ ] **Step 1: Viết test thất bại**

(a) `src/lib/__tests__/finance/use-finance.test.ts` — thêm vào cuối file:

```ts
describe("useFinance — điều chỉnh số dư quỹ", () => {
  const FUND = { name: "Quỹ A", amount: 1_000_000, target: 5_000_000, note: "Cũ" }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [FUND] })
  })

  it("adds to the balance it reads now, keeping a deposit and a note saved elsewhere meanwhile", async () => {
    const result = await renderFinance()
    // Tab khác vừa bán vàng vào quỹ và sửa ghi chú: ghi thẳng, chưa bắn sự kiện — hộp "Điều chỉnh" ở tab này đã mở.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...getStoredFinance(), savings: [{ ...FUND, amount: 1_300_000, note: "Mới" }] })
    )

    expect(run(() => result.current.adjustSavingsFund("Quỹ A", "deposit", 200_000))).toBe(true)

    expect(getStoredFinance().savings).toEqual([{ ...FUND, amount: 1_500_000, note: "Mới" }])
    expect(toast.success).toHaveBeenCalledWith('Đã cập nhật quỹ tiết kiệm "Quỹ A"')
  })

  it("refuses to take out more than the fund holds instead of emptying it", async () => {
    const result = await renderFinance()

    expect(run(() => result.current.adjustSavingsFund("Quỹ A", "withdraw", 1_500_000))).toBe(false)

    expect(getStoredFinance().savings).toEqual([FUND])
    expect(toast.error).toHaveBeenCalledWith('Quỹ "Quỹ A" không đủ số dư để rút 1.500.000 ₫.')
  })

  it("refuses a fund deleted in another tab", async () => {
    const result = await renderFinance()
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ ...getStoredFinance(), savings: [] }))

    expect(run(() => result.current.adjustSavingsFund("Quỹ A", "deposit", 200_000))).toBe(false)

    expect(getStoredFinance().savings).toEqual([])
    expect(toast.error).toHaveBeenCalledWith('Không tìm thấy quỹ "Quỹ A".')
  })
})
```

(b) `src/features/finance/__tests__/components/adjust-savings-fund-modal.test.tsx` — thay 3 test kiểu cũ (gửi số dư mới, kẹp về 0):

```tsx
  it("confirms in add mode with the fund's amount increased by the entered delta", () => {
    const onConfirm = vi.fn()
    const onOpenChange = vi.fn()
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={onOpenChange} onConfirm={onConfirm} />)

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "1000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onConfirm).toHaveBeenCalledWith({ ...FUND, amount: 6_000_000 })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("confirms in subtract mode with the fund's amount decreased by the entered delta", () => {
    const onConfirm = vi.fn()
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByRole("button", { name: "Trừ tiền" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "2000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onConfirm).toHaveBeenCalledWith({ ...FUND, amount: 3_000_000 })
  })

  it("clamps the subtract result at 0 instead of going negative", () => {
    const onConfirm = vi.fn()
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByRole("button", { name: "Trừ tiền" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "9000000" } })

    expect(screen.getByText(formatMoney(0))).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onConfirm).toHaveBeenCalledWith({ ...FUND, amount: 0 })
  })
```
→
```tsx
  it("confirms a deposit of the entered amount and closes once it is saved", () => {
    const onConfirm = vi.fn(() => true)
    const onOpenChange = vi.fn()
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={onOpenChange} onConfirm={onConfirm} />)

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "1000000" } })
    expect(screen.getByText(formatMoney(6_000_000))).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onConfirm).toHaveBeenCalledWith("deposit", 1_000_000)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("confirms a withdrawal of the entered amount", () => {
    const onConfirm = vi.fn(() => true)
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByRole("button", { name: "Trừ tiền" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "2000000" } })
    expect(screen.getByText(formatMoney(3_000_000))).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onConfirm).toHaveBeenCalledWith("withdraw", 2_000_000)
  })

  it("blocks taking out more than the fund holds instead of clamping to 0", () => {
    const onConfirm = vi.fn(() => true)
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={vi.fn()} onConfirm={onConfirm} />)

    fireEvent.click(screen.getByRole("button", { name: "Trừ tiền" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "9000000" } })

    expect(screen.getByText(`Quỹ chỉ còn ${formatMoney(5_000_000)}`)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Xác nhận" })).toBeDisabled()
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it("stays open when the change is refused", () => {
    const onOpenChange = vi.fn()
    render(<AdjustSavingsFundModal open fund={FUND} onOpenChange={onOpenChange} onConfirm={vi.fn(() => false)} />)

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "1000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onOpenChange).not.toHaveBeenCalled()
  })
```

(c) `src/features/finance/__tests__/components/savings-tab.test.tsx` — trước hết thêm prop mới vào mọi lần render `SavingsTab` (15 lần render nhiều dòng + 1 lần render 1 dòng):

```bash
sed -i -E 's/^( +)onUpdateSavingsFund=\{([^}]*)\}(\r?)$/&\n\1onAdjustSavingsFund={vi.fn()}\3/' src/features/finance/__tests__/components/savings-tab.test.tsx
```

Lần render 1 dòng trong test `"renders the empty-state message when there are no funds"`:

```tsx
      <SavingsTab savings={[]} onAddSavingsFund={vi.fn()} onUpdateSavingsFund={vi.fn()} onRemoveSavingsFund={vi.fn()} />
```
→
```tsx
      <SavingsTab
        savings={[]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={vi.fn()}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
```

Kiểm: `grep -c "onAdjustSavingsFund=" src/features/finance/__tests__/components/savings-tab.test.tsx` bằng `grep -c "<SavingsTab" …` (16).

Rồi thay test điều chỉnh (đoạn trích là trạng thái **sau** lệnh `sed`):

```tsx
  it("confirming the quick adjust modal reports the fund's name and updated amount", () => {
    const onUpdateSavingsFund = vi.fn()
    render(
      <SavingsTab
        savings={[{ name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 }]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={onUpdateSavingsFund}
        onAdjustSavingsFund={vi.fn()}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Điều chỉnh số dư Quỹ khẩn cấp" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "1000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onUpdateSavingsFund).toHaveBeenCalledWith("Quỹ khẩn cấp", {
      name: "Quỹ khẩn cấp",
      amount: 6_000_000,
      target: 20_000_000,
    })
    expect(screen.queryByText(/Điều chỉnh số tiền quỹ/)).not.toBeInTheDocument()
  })
```
→
```tsx
  it("confirming the quick adjust modal reports the fund's name, direction and amount, not a new balance", () => {
    const onUpdateSavingsFund = vi.fn()
    const onAdjustSavingsFund = vi.fn(() => true)
    render(
      <SavingsTab
        savings={[{ name: "Quỹ khẩn cấp", amount: 5_000_000, target: 20_000_000 }]}
        onAddSavingsFund={vi.fn()}
        onUpdateSavingsFund={onUpdateSavingsFund}
        onAdjustSavingsFund={onAdjustSavingsFund}
        onRemoveSavingsFund={vi.fn()}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Điều chỉnh số dư Quỹ khẩn cấp" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "1000000" } })
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }))

    expect(onAdjustSavingsFund).toHaveBeenCalledWith("Quỹ khẩn cấp", "deposit", 1_000_000)
    expect(onUpdateSavingsFund).not.toHaveBeenCalled()
    expect(screen.queryByText(/Điều chỉnh số tiền quỹ/)).not.toBeInTheDocument()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/finance/use-finance.test.ts src/features/finance/__tests__/components/adjust-savings-fund-modal.test.tsx src/features/finance/__tests__/components/savings-tab.test.tsx`
Expected: FAIL — `result.current.adjustSavingsFund is not a function`; `onConfirm` nhận object quỹ thay vì `("deposit", 1_000_000)`; không có "Quỹ chỉ còn …", nút Xác nhận không tắt khi trừ quá số dư; hộp đóng dù `onConfirm` trả `false`; `onAdjustSavingsFund` không được gọi.

- [ ] **Step 3: Sửa code**

(a) `src/lib/finance/use-finance.ts` — import (sau Task 4):

```ts
import {
  applyCardBalanceDelta,
  DEFAULT_FINANCE_STATE,
```
→
```ts
import {
  applyCardBalanceDelta,
  applySavingsFundDelta,
  DEFAULT_FINANCE_STATE,
```

Thêm hàm mới ngay trước `removeSavingsFund` — neo bằng dòng mở đầu của nó (đọc lại để chắc chỉ có 1 chỗ):

```ts
  const removeSavingsFund = useCallback(
```
→
```ts
  // "Điều chỉnh số dư" chỉ gửi phần chênh (nạp/rút bao nhiêu), không gửi số dư mới tính từ bản chụp lúc mở hộp:
  // cộng/trừ trên bản đọc tươi để không xoá mất tiền bán vàng/bạc hay tất toán vừa ghi vào quỹ ở tab khác, và giữ
  // nguyên mục tiêu/ghi chú vừa sửa ở nơi khác. Rút quá số dư thì từ chối, không âm thầm kẹp về 0.
  const adjustSavingsFund = useCallback(
    (name: string, direction: "deposit" | "withdraw", amount: number): boolean => {
      let result: ReturnType<typeof applySavingsFundDelta>
      try {
        result = applySavingsFundDelta(name, direction, amount)
      } catch {
        toast.error(`Không thể cập nhật quỹ tiết kiệm "${name}". Vui lòng thử lại.`)
        return false
      }
      if (!result.ok) {
        toast.error(
          result.reason === "fund-not-found"
            ? `Không tìm thấy quỹ "${name}".`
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
```

Return:

```ts
    updateSavingsFund,
    removeSavingsFund,
    addCard,
```
→
```ts
    updateSavingsFund,
    adjustSavingsFund,
    removeSavingsFund,
    addCard,
```

(b) `src/features/finance/components/adjust-savings-fund-modal.tsx`:

```ts
  onConfirm: (updatedFund: SavingsFund) => void
```
→
```ts
  // Gửi phần chênh (nạp/rút bao nhiêu), không gửi số dư mới: hook cộng/trừ trên bản đọc tươi. true = đã lưu.
  onConfirm: (direction: "deposit" | "withdraw", amount: number) => boolean
```

```ts
  const delta = Number(amount) || 0
  const previewAmount = direction === "add" ? fund.amount + delta : Math.max(fund.amount - delta, 0)

  function handleConfirm() {
    if (!fund) return
    onConfirm({ ...fund, amount: previewAmount })
    onOpenChange(false)
  }
```
→
```ts
  const delta = Number(amount) || 0
  // Không kẹp về 0: trừ quá số dư thì tắt nút Xác nhận và nói rõ quỹ còn bao nhiêu.
  const overdrawn = direction === "subtract" && delta > fund.amount
  const previewAmount = direction === "add" ? fund.amount + delta : fund.amount - delta

  function handleConfirm() {
    if (!fund) return
    if (onConfirm(direction === "add" ? "deposit" : "withdraw", delta)) onOpenChange(false)
  }
```

```tsx
        placeholder="0"
        autoFocus
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
```
→
```tsx
        placeholder="0"
        autoFocus
        invalid={overdrawn}
        hint={overdrawn ? `Quỹ chỉ còn ${formatMoney(fund.amount, hidden)}` : undefined}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
```

```tsx
        <Button variant="primary" size="sm" type="button" disabled={!delta} onClick={handleConfirm}>
```
→
```tsx
        <Button variant="primary" size="sm" type="button" disabled={!delta || overdrawn} onClick={handleConfirm}>
```

`import type { SavingsFund }` vẫn dùng cho prop `fund` — giữ nguyên.

(c) `src/features/finance/components/savings-tab.tsx`:

```ts
  onUpdateSavingsFund: (originalName: string, fund: SavingsFund, amountEdited?: boolean) => void
  onRemoveSavingsFund: (name: string) => void
}
```
→
```ts
  onUpdateSavingsFund: (originalName: string, fund: SavingsFund, amountEdited?: boolean) => void
  // "Điều chỉnh số dư": nạp/rút 1 khoản trên số dư đang lưu. true = đã lưu (hộp chỉ đóng khi đó).
  onAdjustSavingsFund: (name: string, direction: "deposit" | "withdraw", amount: number) => boolean
  onRemoveSavingsFund: (name: string) => void
}
```

```ts
  onUpdateSavingsFund,
  onRemoveSavingsFund,
}: SavingsTabProps) {
```
→
```ts
  onUpdateSavingsFund,
  onAdjustSavingsFund,
  onRemoveSavingsFund,
}: SavingsTabProps) {
```

```tsx
        onConfirm={(updated) => onUpdateSavingsFund(updated.name, updated)}
```
→
```tsx
        onConfirm={(direction, amount) =>
          adjustingName ? onAdjustSavingsFund(adjustingName, direction, amount) : false
        }
```

(d) `src/features/finance/components/finance-view.tsx`:

```ts
    addSavingsFund,
    updateSavingsFund,
    removeSavingsFund,
```
→
```ts
    addSavingsFund,
    updateSavingsFund,
    adjustSavingsFund,
    removeSavingsFund,
```

```tsx
            onUpdateSavingsFund={updateSavingsFund}
            onRemoveSavingsFund={removeSavingsFund}
```
→
```tsx
            onUpdateSavingsFund={updateSavingsFund}
            onAdjustSavingsFund={adjustSavingsFund}
            onRemoveSavingsFund={removeSavingsFund}
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/finance/use-finance.test.ts src/features/finance`
Expected: PASS. Test cũ khẳng định hành vi cũ, đã thay ở trên: `"confirms in add mode with the fund's amount increased by the entered delta"`, `"confirms in subtract mode with the fund's amount decreased by the entered delta"`, `"clamps the subtract result at 0 instead of going negative"`, `"confirming the quick adjust modal reports the fund's name and updated amount"`. Test `"opening the adjust modal for a different fund does not carry over previously entered amount/direction"` giữ nguyên.

Rà nơi render `SavingsTab`: `grep -rn "<SavingsTab" src --include=*.tsx | grep -v __tests__` — chỉ `finance-view.tsx`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/finance/use-finance.ts src/features/finance/components/adjust-savings-fund-modal.tsx src/features/finance/components/savings-tab.tsx src/features/finance/components/finance-view.tsx src/lib/__tests__/finance/use-finance.test.ts src/features/finance/__tests__/components/adjust-savings-fund-modal.test.tsx src/features/finance/__tests__/components/savings-tab.test.tsx
git commit -m "fix: adjust a savings fund by the entered amount on the stored balance and refuse overdrawing"
```

---

### Task 6: Đổi tên cửa hàng vàng/bạc giữ giá đang lưu (fb#4b)

**Files:**
- Modify: `src/lib/finance/use-finance.ts`
- Test: `src/lib/__tests__/finance/use-finance.test.ts`

Hộp "Sửa cửa hàng" chỉ sửa tên; giá đổi qua `setStorePrice` (ô giá trên thẻ cửa hàng). Chỉ sửa hook: chữ ký giữ nguyên, `price` của tham số bị bỏ qua. `edit-metal-store-modal.test.tsx` và `metal-stores-card.test.tsx` không đổi (chúng chỉ kiểm cái hộp gửi lên).

- [ ] **Step 1: Viết test thất bại**

`src/lib/__tests__/finance/use-finance.test.ts` — sửa kỳ vọng của test đổi tên:

```ts
  it("updateGoldStore renames a store, keyed by its original name", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.updateGoldStore("SJC", { name: "SJC 9999", price: "940.000" })
    })

    expect(result.current.goldStores).toEqual([{ name: "SJC 9999", price: "940.000" }])
  })
```
→
```ts
  it("updateGoldStore renames a store, keyed by its original name, keeping its stored price", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.updateGoldStore("SJC", { name: "SJC 9999", price: "940.000" })
    })

    expect(result.current.goldStores).toEqual([{ name: "SJC 9999", price: "935.000" }])
  })
```

Thay test đổi giá qua `updateGoldStore` và thêm 2 test ngay sau nó:

```ts
  it("updateGoldStore allows keeping the same name while only changing the price", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.updateGoldStore("SJC", { name: "SJC", price: "950.000" })
    })

    expect(result.current.goldStores).toEqual([{ name: "SJC", price: "950.000" }])
  })
```
→
```ts
  it("updateGoldStore leaves the price to setGoldStorePrice, even when the name stays the same", async () => {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toEqual([]))

    act(() => {
      result.current.addGoldStore({ name: "SJC", price: "935.000" })
    })
    act(() => {
      result.current.updateGoldStore("SJC", { name: "SJC", price: "950.000" })
    })

    expect(result.current.goldStores).toEqual([{ name: "SJC", price: "935.000" }])
  })

  it("updateGoldStore keeps a price typed in another tab while the rename box was open", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [{ name: "SJC", price: "935.000" }] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))
    // Tab khác vừa gõ giá mới: ghi thẳng, chưa bắn sự kiện.
    window.localStorage.setItem(
      FINANCE_STORAGE_KEY,
      JSON.stringify({ ...getStoredFinance(), goldStores: [{ name: "SJC", price: "960.000" }] })
    )

    act(() => {
      result.current.updateGoldStore("SJC", { name: "SJC 9999", price: "935.000" })
    })

    expect(getStoredFinance().goldStores).toEqual([{ name: "SJC 9999", price: "960.000" }])
  })

  it("updateGoldStore says the store is gone when another tab deleted it", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, goldStores: [{ name: "SJC", price: "935.000" }] })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.goldStores).toHaveLength(1))
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ ...getStoredFinance(), goldStores: [] }))

    act(() => {
      result.current.updateGoldStore("SJC", { name: "SJC 9999", price: "935.000" })
    })

    expect(getStoredFinance().goldStores).toEqual([])
    expect(toast.error).toHaveBeenCalledWith('Không tìm thấy cửa hàng "SJC".')
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/finance/use-finance.test.ts`
Expected: FAIL — giá thành `"940.000"`/`"950.000"`/`"935.000"` (giá bản chụp ghi đè giá đang lưu); cửa hàng đã xoá vẫn báo "Đã cập nhật cửa hàng".

- [ ] **Step 3: Sửa code**

`src/lib/finance/use-finance.ts` — trong `useMetalActions`, `updateStore`:

```ts
      const current = getStoredFinance()
      const stores = lens.stores(current)
      if (store.name !== originalName && stores.some((s) => s.name === store.name)) {
```
→
```ts
      const current = getStoredFinance()
      const stores = lens.stores(current)
      if (!stores.some((s) => s.name === originalName)) {
        // Cửa hàng vừa bị xoá/đổi tên ở tab khác trong lúc hộp "Sửa" mở: không có gì để sửa.
        toast.error(`Không tìm thấy cửa hàng "${originalName}".`)
        return
      }
      if (store.name !== originalName && stores.some((s) => s.name === store.name)) {
```

```ts
              stores.map((s) => (s.name === originalName ? store : s))
```
→
```ts
              // Hộp "Sửa" chỉ đổi tên; giá lấy bản đang lưu, không lấy bản chép lúc mở hộp — giá vừa gõ ở tab
              // khác không bị ghi đè bằng giá cũ. Giá chỉ đổi qua setStorePrice.
              stores.map((s) => (s.name === originalName ? { ...s, name: store.name } : s))
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/finance/use-finance.test.ts src/features/finance`
Expected: PASS. Test cũ khẳng định hành vi cũ, đã sửa ở trên: `"updateGoldStore renames a store, keyed by its original name"`, `"updateGoldStore allows keeping the same name while only changing the price"`. Các test đổi tên khác truyền đúng giá đang lưu nên vẫn qua.

- [ ] **Step 5: Commit**

```bash
git add src/lib/finance/use-finance.ts src/lib/__tests__/finance/use-finance.test.ts
git commit -m "fix: keep the stored metal price when renaming a store"
```

---

### Task 7: Sửa quỹ — kiểm tra còn tồn tại và hoàn tác khi lịch sử không đổi tên theo được (fb#2)

**Files:**
- Modify: `src/lib/finance/use-finance.ts`
- Test: `src/lib/__tests__/finance/use-finance.test.ts`

Thứ tự ghi mới: finance-data → lịch sử tất toán (`renameFundInSettlements`; lỗi thì `restoreFund` trả quỹ về tên cũ) → liên kết mục tiêu mua xe (lỗi thì giữ phần đã đổi, toast bảo chọn lại quỹ). Trước đây: finance → mục tiêu → lịch sử, và lỗi ở bước sau để lại tên lệch giữa các key.

- [ ] **Step 1: Viết test thất bại**

`src/lib/__tests__/finance/use-finance.test.ts` — thêm `CAR_GOAL_FUND_KEY` vào import:

```ts
import { getCarGoalFundName, setCarGoalFundName } from "@/lib/goals/car-goal-storage"
```
→
```ts
import { CAR_GOAL_FUND_KEY, getCarGoalFundName, setCarGoalFundName } from "@/lib/goals/car-goal-storage"
```

Thêm vào cuối file:

```ts
describe("useFinance — sửa quỹ đã đổi ở nơi khác", () => {
  const FUND = { name: "Quỹ A", amount: 1_000_000, target: 5_000_000 }
  const SETTLED = {
    id: 1,
    month: "2026-09",
    at: "2026-09-30T14:00:00.000Z",
    direction: "deposit" as const,
    amount: 200_000,
    fundName: "Quỹ A",
    fundAmountBefore: 800_000,
    fundAmountAfter: 1_000_000,
  }
  const SALE = {
    id: 1,
    purchaseId: 1,
    date: "10/09/2026",
    qty: 1,
    store: "SJC",
    buy: 900_000,
    received: 950_000,
    fundName: "Quỹ A",
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  function breakWritesOf(key: string) {
    const realSetItem = Storage.prototype.setItem
    return vi.spyOn(Storage.prototype, "setItem").mockImplementation((k: string, value: string) => {
      if (k === key) throw new Error("QuotaExceededError")
      realSetItem.call(window.localStorage, k, value)
    })
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [FUND], goldSales: [SALE] })
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, settlements: [SETTLED] })
  })

  it("refuses to edit a fund deleted in another tab and leaves its settlement history alone", async () => {
    const result = await renderFinance()
    // Tab khác vừa xoá quỹ: ghi thẳng, chưa bắn sự kiện — hộp "Sửa quỹ" ở tab này vẫn mở.
    window.localStorage.setItem(FINANCE_STORAGE_KEY, JSON.stringify({ ...getStoredFinance(), savings: [] }))

    act(() => {
      result.current.updateSavingsFund("Quỹ A", { ...FUND, name: "Quỹ B" })
    })

    expect(getStoredFinance().savings).toEqual([])
    expect(getStoredBudget().settlements[0].fundName).toBe("Quỹ A")
    expect(toast.error).toHaveBeenCalledWith('Không tìm thấy quỹ "Quỹ A".')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("puts the fund, its sales and the car goal back when the settlement history cannot follow a rename", async () => {
    setCarGoalFundName("Quỹ A")
    const result = await renderFinance()

    const spy = breakWritesOf(BUDGET_STORAGE_KEY)
    act(() => {
      result.current.updateSavingsFund("Quỹ A", { ...FUND, name: "Quỹ B" })
    })
    spy.mockRestore()

    expect(getStoredFinance().savings).toEqual([FUND])
    expect(getStoredFinance().goldSales[0].fundName).toBe("Quỹ A")
    expect(getCarGoalFundName()).toBe("Quỹ A")
    expect(getStoredBudget().settlements[0].fundName).toBe("Quỹ A")
    expect(toast.error).toHaveBeenCalledWith('Không thể cập nhật quỹ tiết kiệm "Quỹ B". Vui lòng thử lại.')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("keeps the rename but says to pick the fund again when the car goal link cannot follow", async () => {
    setCarGoalFundName("Quỹ A")
    const result = await renderFinance()

    const spy = breakWritesOf(CAR_GOAL_FUND_KEY)
    act(() => {
      result.current.updateSavingsFund("Quỹ A", { ...FUND, name: "Quỹ B" })
    })
    spy.mockRestore()

    expect(getStoredFinance().savings.map((f) => f.name)).toEqual(["Quỹ B"])
    expect(getStoredBudget().settlements[0].fundName).toBe("Quỹ B")
    expect(toast.error).toHaveBeenCalledWith(
      'Đã đổi tên quỹ thành "Quỹ B" nhưng không cập nhật được mục tiêu mua xe. Chọn lại quỹ ở trang Mục tiêu.'
    )
    expect(toast.success).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/finance/use-finance.test.ts`
Expected: FAIL — quỹ đã xoá vẫn báo "Đã cập nhật quỹ tiết kiệm" và lịch sử bị đổi thành "Quỹ B"; khi ghi budget-data lỗi, quỹ vẫn mang tên "Quỹ B" và mục tiêu mua xe đã trỏ "Quỹ B"; khi ghi mục tiêu lỗi, lịch sử vẫn mang tên "Quỹ A" và toast là "Không thể cập nhật quỹ tiết kiệm…".

- [ ] **Step 3: Sửa code**

`src/lib/finance/use-finance.ts` — thay toàn bộ `updateSavingsFund` (kèm comment ngay trên nó), thêm `restoreFund` trước nó (phải khai báo trước vì nằm trong mảng deps của `updateSavingsFund`):

```ts
  // `amountEdited` false: người dùng không sửa ô "Số tiền hiện có" của "Sửa quỹ" — giữ số dư đọc tươi, vì trong
  // lúc hộp mở có thể đã có tiền bán vàng/bạc hay tất toán ghi vào quỹ (tab khác), số chép lúc mở đã cũ (như
  // `balanceEdited` của updateCard).
  const updateSavingsFund = useCallback(
    (originalName: string, fund: SavingsFund, amountEdited = true) => {
      const current = getStoredFinance()
      if (fund.name !== originalName && current.savings.some((f) => f.name === fund.name)) {
        toast.error(`Đã có quỹ tiết kiệm tên "${fund.name}". Vui lòng chọn tên khác.`)
        return
      }
      try {
        const next = {
          ...current,
          savings: current.savings.map((f) =>
            f.name === originalName ? { ...fund, amount: amountEdited ? fund.amount : f.amount } : f
          ),
        }
        // Lần bán trỏ sổ nhận tiền theo tên — đổi tên thì đổi theo trong cùng lần ghi, nếu không lúc huỷ sẽ
        // không tìm thấy sổ. Lần bán còn trỏ tên mới (mồ côi, như ở addSavingsFund) được gắn cờ trước.
        persist(
          fund.name !== originalName
            ? updateSalesOfFund(updateSalesOfFund(next, fund.name, markFundRemoved), originalName, (sale) => ({
                ...sale,
                fundName: fund.name,
              }))
            : next
        )
        // Mục tiêu "mua xe" link theo tên quỹ (không có id) — đổi tên quỹ đang link
        // thì phải đổi luôn tên lưu ở car-goal-storage, nếu không link sẽ bị mồ côi.
        if (fund.name !== originalName && getCarGoalFundName() === originalName) {
          setCarGoalFundName(fund.name)
        } else if (fund.name !== originalName && getCarGoalFundName() === fund.name) {
          // Tên mới đang bị 1 liên kết mồ côi (quỹ đã xoá từ trước) trỏ tới — gỡ, không để quỹ vừa
          // đổi tên âm thầm bị gắn vào mục tiêu.
          setCarGoalFundName(null)
        }
        // Lịch sử tất toán ngân sách cũng tham chiếu quỹ theo tên — cascade tương tự
        // để lịch sử vẫn hiển thị đúng tên hiện tại của quỹ.
        if (fund.name !== originalName) {
          renameFundInSettlements(originalName, fund.name)
        }
        toast.success(`Đã cập nhật quỹ tiết kiệm "${fund.name}"`)
      } catch {
        toast.error(`Không thể cập nhật quỹ tiết kiệm "${fund.name}". Vui lòng thử lại.`)
      }
    },
    [persist]
  )
```
→
```ts
  // Đảo lần đổi tên quỹ khi lịch sử tất toán không đổi tên theo được (như restoreCards của thẻ): đọc tươi, đặt lại
  // quỹ gốc vào chỗ quỹ mang tên mới và trả các lần bán (chưa gắn cờ) về tên cũ. Lần bán mồ côi đã gắn cờ ở lần
  // đổi tên giữ nguyên cờ — chúng vốn của 1 quỹ đã xoá.
  const restoreFund = useCallback(
    (original: SavingsFund, renamedTo: string) => {
      try {
        const fresh = getStoredFinance()
        persist(
          updateSalesOfFund(
            { ...fresh, savings: fresh.savings.map((f) => (f.name === renamedTo ? original : f)) },
            renamedTo,
            (sale) => ({ ...sale, fundName: original.name })
          )
        )
      } catch {
        // không còn gì để đảo thêm
      }
    },
    [persist]
  )

  // `amountEdited` false: người dùng không sửa ô "Số tiền hiện có" của "Sửa quỹ" — giữ số dư đọc tươi, vì trong
  // lúc hộp mở có thể đã có tiền bán vàng/bạc hay tất toán ghi vào quỹ (tab khác), số chép lúc mở đã cũ (như
  // `balanceEdited` của updateCard).
  const updateSavingsFund = useCallback(
    (originalName: string, fund: SavingsFund, amountEdited = true) => {
      const current = getStoredFinance()
      const original = current.savings.find((f) => f.name === originalName)
      if (!original) {
        // Quỹ vừa bị xoá (hay đổi tên) ở tab khác trong lúc hộp "Sửa quỹ" mở: không ghi gì, không báo "Đã cập
        // nhật", và không đổi tên lịch sử tất toán của 1 quỹ đã xoá.
        toast.error(`Không tìm thấy quỹ "${originalName}".`)
        return
      }
      if (fund.name !== originalName && current.savings.some((f) => f.name === fund.name)) {
        toast.error(`Đã có quỹ tiết kiệm tên "${fund.name}". Vui lòng chọn tên khác.`)
        return
      }
      const renamed = fund.name !== originalName
      try {
        const next = {
          ...current,
          savings: current.savings.map((f) =>
            f.name === originalName ? { ...fund, amount: amountEdited ? fund.amount : f.amount } : f
          ),
        }
        // Lần bán trỏ sổ nhận tiền theo tên — đổi tên thì đổi theo trong cùng lần ghi, nếu không lúc huỷ sẽ
        // không tìm thấy sổ. Lần bán còn trỏ tên mới (mồ côi, như ở addSavingsFund) được gắn cờ trước.
        persist(
          renamed
            ? updateSalesOfFund(updateSalesOfFund(next, fund.name, markFundRemoved), originalName, (sale) => ({
                ...sale,
                fundName: fund.name,
              }))
            : next
        )
      } catch {
        toast.error(`Không thể cập nhật quỹ tiết kiệm "${fund.name}". Vui lòng thử lại.`)
        return
      }
      if (renamed) {
        // Lịch sử tất toán ngân sách tham chiếu quỹ theo tên — đổi theo; không ghi được thì trả quỹ về tên cũ
        // (như restoreCards), không để lịch sử của 1 quỹ còn sống hiện "(đã xoá)".
        try {
          renameFundInSettlements(originalName, fund.name)
        } catch {
          restoreFund(original, fund.name)
          toast.error(`Không thể cập nhật quỹ tiết kiệm "${fund.name}". Vui lòng thử lại.`)
          return
        }
        // Mục tiêu "mua xe" link theo tên quỹ (không có id) — đổi theo; tên mới đang bị 1 liên kết mồ côi (quỹ
        // đã xoá từ trước) trỏ tới thì gỡ, không để quỹ vừa đổi tên âm thầm bị gắn vào mục tiêu.
        try {
          const carGoalFund = getCarGoalFundName()
          if (carGoalFund === originalName) setCarGoalFundName(fund.name)
          else if (carGoalFund === fund.name) setCarGoalFundName(null)
        } catch {
          toast.error(
            `Đã đổi tên quỹ thành "${fund.name}" nhưng không cập nhật được mục tiêu mua xe. Chọn lại quỹ ở trang Mục tiêu.`
          )
          return
        }
      }
      toast.success(`Đã cập nhật quỹ tiết kiệm "${fund.name}"`)
    },
    [persist, restoreFund]
  )
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/finance/use-finance.test.ts src/features/finance src/features/goals`
Expected: PASS. Các test cũ của `updateSavingsFund` (đổi tên cascade sang mục tiêu mua xe, lần bán, lịch sử tất toán; `"Sửa quỹ giữ số dư vừa đổi ở nơi khác"`; lỗi ghi lần đầu qua `mockImplementationOnce`; đếm 1 lần ghi finance-data khi đổi tên) vẫn qua — thứ tự ghi đổi nhưng số lần ghi finance-data khi thành công vẫn là 1.

- [ ] **Step 5: Commit**

```bash
git add src/lib/finance/use-finance.ts src/lib/__tests__/finance/use-finance.test.ts
git commit -m "fix: refuse editing a deleted savings fund and undo a rename the settlement history cannot follow"
```

---

### Task 8: Lịch sử tất toán của quỹ đã xoá không bị gán cho quỹ mới trùng tên (fb#3, Q2-A)

**Files:**
- Modify: `src/lib/budget/types.ts`
- Modify: `src/lib/budget/budget-storage.ts`
- Modify: `src/lib/budget/budget-calculations.ts`
- Modify: `src/lib/finance/use-finance.ts`
- Modify: `README.md`
- Test: `src/lib/__tests__/budget/budget-storage.test.ts`, `src/lib/__tests__/budget/budget-calculations.test.ts`, `src/lib/__tests__/finance/use-finance.test.ts`, `src/features/budget/__tests__/components/budget-view.test.tsx`

**Interfaces:**
```ts
interface Settlement { /* …như cũ… */ fundRemoved?: boolean }
function markFundRemovedInSettlements(name: string): void // budget-storage.ts, chỉ ghi khi có lần cần gắn cờ
```

- [ ] **Step 1: Viết test thất bại**

(a) `src/lib/__tests__/budget/budget-storage.test.ts` — import:

```ts
import { describe, it, expect, beforeEach } from "vitest"
```
→
```ts
import { describe, it, expect, beforeEach, vi } from "vitest"
```

```ts
  renameFundInSettlements,
  renameCardInExpenses,
  detachCardFromExpenses,
} from "@/lib/budget/budget-storage"
import type { Expense } from "@/lib/budget/types"
```
→
```ts
  renameFundInSettlements,
  renameCardInExpenses,
  detachCardFromExpenses,
  markFundRemovedInSettlements,
} from "@/lib/budget/budget-storage"
import type { Expense, Settlement } from "@/lib/budget/types"
```

Thêm vào cuối file:

```ts
describe("settlements of a fund whose name comes back", () => {
  const settled = (overrides: Partial<Settlement>): Settlement => ({
    id: 1,
    month: "2026-09",
    at: "2026-09-30T00:00:00.000Z",
    direction: "deposit",
    amount: 100_000,
    fundName: "Quỹ A",
    fundAmountBefore: 0,
    fundAmountAfter: 100_000,
    ...overrides,
  })

  beforeEach(() => {
    window.localStorage.clear()
  })

  it("markFundRemovedInSettlements flags only the settlements carrying that name", () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      settlements: [settled({ id: 1 }), settled({ id: 2, fundName: "Quỹ B" })],
    })

    markFundRemovedInSettlements("Quỹ A")

    expect(getStoredBudget().settlements).toEqual([
      settled({ id: 1, fundRemoved: true }),
      settled({ id: 2, fundName: "Quỹ B" }),
    ])
  })

  it("markFundRemovedInSettlements writes nothing when no settlement needs the flag", () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, settlements: [settled({ fundName: "Quỹ B" })] })
    const spy = vi.spyOn(Storage.prototype, "setItem")

    markFundRemovedInSettlements("Quỹ A")

    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it("renameFundInSettlements flags the settlements of a deleted fund that had the new name", () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      settlements: [settled({ id: 1, fundName: "Quỹ B" }), settled({ id: 2, fundName: "Quỹ A" })],
    })

    renameFundInSettlements("Quỹ A", "Quỹ B")

    expect(getStoredBudget().settlements).toEqual([
      settled({ id: 1, fundName: "Quỹ B", fundRemoved: true }),
      settled({ id: 2, fundName: "Quỹ B" }),
    ])
  })

  it("renameFundInSettlements leaves flagged settlements on their old name", () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, settlements: [settled({ fundRemoved: true })] })

    renameFundInSettlements("Quỹ A", "Quỹ C")

    expect(getStoredBudget().settlements).toEqual([settled({ fundRemoved: true })])
  })

  it("keeps the flag through a reload and ignores a flag that is not a boolean", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        settlements: [settled({ id: 1, fundRemoved: true }), { ...settled({ id: 2 }), fundRemoved: "yes" }],
      })
    )

    expect(getStoredBudget().settlements).toEqual([settled({ id: 1, fundRemoved: true }), settled({ id: 2 })])
  })
})
```

(b) `src/lib/__tests__/budget/budget-calculations.test.ts` — trong `describe("settlementsMadeInMonth")`, ngay sau test `"flags a settlement whose fund is no longer among the savings funds"`:

```ts
    expect(settlementsMadeInMonth([made], "2026-09", ["Quỹ B"])[0].fundDeleted).toBe(true)
    expect(settlementsMadeInMonth([made], "2026-09", ["Quỹ A"])[0].fundDeleted).toBe(false)
  })
```
→
```ts
    expect(settlementsMadeInMonth([made], "2026-09", ["Quỹ B"])[0].fundDeleted).toBe(true)
    expect(settlementsMadeInMonth([made], "2026-09", ["Quỹ A"])[0].fundDeleted).toBe(false)
  })

  it("keeps a settlement flagged as from a deleted fund marked, even when a fund with that name exists again", () => {
    const made = settlement({ fundName: "Quỹ A", fundRemoved: true, at: new Date(2026, 8, 10, 9).toISOString() })

    expect(settlementsMadeInMonth([made], "2026-09", ["Quỹ A"])[0].fundDeleted).toBe(true)
  })
```

(c) `src/lib/__tests__/finance/use-finance.test.ts` — test `"updateSavingsFund cascades a rename into historical budget settlements"` đang tạo quỹ bằng `addSavingsFund` *sau khi* đã có lần tất toán mang tên đó, tức đúng tình huống "quỹ mới trùng tên quỹ đã xoá" mà task này gắn cờ. Cho quỹ có sẵn từ trước:

```ts
          fundName: "Quỹ dự phòng",
          fundAmountBefore: 0,
          fundAmountAfter: 50_000,
        },
      ],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toEqual([]))

    act(() => {
      result.current.addSavingsFund({ name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 })
    })
```
→
```ts
          fundName: "Quỹ dự phòng",
          fundAmountBefore: 0,
          fundAmountAfter: 50_000,
        },
      ],
    })
    // Quỹ có sẵn từ trước — thêm mới 1 quỹ mang tên này lúc này sẽ gắn cờ lần tất toán cũ là của quỹ đã xoá.
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [{ name: "Quỹ dự phòng", amount: 5_000_000, target: 20_000_000 }],
    })
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.savings).toHaveLength(1))
```

Thêm vào cuối file:

```ts
describe("useFinance — lịch sử tất toán của quỹ đã xoá", () => {
  const SETTLED = {
    id: 1,
    month: "2026-09",
    at: "2026-09-30T14:00:00.000Z",
    direction: "deposit" as const,
    amount: 200_000,
    fundName: "Quỹ A",
    fundAmountBefore: 800_000,
    fundAmountAfter: 1_000_000,
  }

  async function renderFinance() {
    const { result } = renderHook(() => useFinance())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredFinance({
      ...DEFAULT_FINANCE_STATE,
      savings: [
        { name: "Quỹ A", amount: 1_000_000, target: 0 },
        { name: "Quỹ B", amount: 0, target: 0 },
      ],
    })
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, settlements: [SETTLED] })
  })

  it("marks the settlements of a deleted fund when a new fund takes its name", async () => {
    const result = await renderFinance()

    act(() => result.current.removeSavingsFund("Quỹ A"))
    act(() => result.current.addSavingsFund({ name: "Quỹ A", amount: 0, target: 1_000_000 }))

    expect(getStoredBudget().settlements[0]).toMatchObject({ fundName: "Quỹ A", fundRemoved: true })
  })

  it("marks them when another fund is renamed to that name, without moving them to the renamed fund", async () => {
    const result = await renderFinance()

    act(() => result.current.removeSavingsFund("Quỹ A"))
    act(() => result.current.updateSavingsFund("Quỹ B", { name: "Quỹ A", amount: 0, target: 0 }))

    expect(getStoredBudget().settlements[0]).toMatchObject({ fundName: "Quỹ A", fundRemoved: true })
  })

  it("leaves the old settlements on the old name when the new fund is renamed later", async () => {
    const result = await renderFinance()

    act(() => result.current.removeSavingsFund("Quỹ A"))
    act(() => result.current.addSavingsFund({ name: "Quỹ A", amount: 0, target: 1_000_000 }))
    act(() => result.current.updateSavingsFund("Quỹ A", { name: "Quỹ C", amount: 0, target: 1_000_000 }))

    expect(getStoredBudget().settlements[0]).toMatchObject({ fundName: "Quỹ A", fundRemoved: true })
  })

  it("does not add the fund when the old settlements cannot be marked", async () => {
    const result = await renderFinance()
    act(() => result.current.removeSavingsFund("Quỹ A"))

    const realSetItem = Storage.prototype.setItem
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation((key: string, value: string) => {
      if (key === BUDGET_STORAGE_KEY) throw new Error("QuotaExceededError")
      realSetItem.call(window.localStorage, key, value)
    })
    act(() => result.current.addSavingsFund({ name: "Quỹ A", amount: 0, target: 1_000_000 }))
    spy.mockRestore()

    expect(getStoredFinance().savings.map((f) => f.name)).toEqual(["Quỹ B"])
    expect(toast.error).toHaveBeenCalledWith('Không thể thêm quỹ tiết kiệm "Quỹ A". Vui lòng thử lại.')
  })
})
```

(d) `src/features/budget/__tests__/components/budget-view.test.tsx` — ngay sau test `"marks the fund of a settlement as deleted when it is no longer among the savings funds"`:

```tsx
    expect(await screen.findByText("Nạp vào sổ Quỹ cũ (đã xoá) · 10/09")).toBeInTheDocument()
  })
```
→
```tsx
    expect(await screen.findByText("Nạp vào sổ Quỹ cũ (đã xoá) · 10/09")).toBeInTheDocument()
  })

  it("keeps marking a settlement of a deleted fund as deleted after a new fund took its name", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [{ name: "Quỹ cũ", amount: 0, target: 500_000 }] })
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      settlements: [settlement({ fundName: "Quỹ cũ", fundRemoved: true, at: new Date(2026, 8, 10, 9).toISOString() })],
    })

    render(<BudgetView />)

    expect(await screen.findByText("Nạp vào sổ Quỹ cũ (đã xoá) · 10/09")).toBeInTheDocument()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/budget-storage.test.ts src/lib/__tests__/budget/budget-calculations.test.ts src/lib/__tests__/finance/use-finance.test.ts src/features/budget/__tests__/components/budget-view.test.tsx`
Expected: FAIL — `markFundRemovedInSettlements is not a function`; `fundRemoved` bị schema bỏ khi đọc; đổi tên quỹ kéo theo lịch sử của quỹ đã xoá; "Chốt sổ" hiện "Nạp vào sổ Quỹ cũ · 10/09" (không có "(đã xoá)"); thêm quỹ vẫn thành công khi không gắn cờ được.

- [ ] **Step 3: Sửa code**

(a) `src/lib/budget/types.ts`:

```ts
  fundName: string
  fundAmountBefore: number
  fundAmountAfter: number
}
```
→
```ts
  fundName: string
  fundAmountBefore: number
  fundAmountAfter: number
  // true: quỹ của lần tất toán đã bị xoá và sau đó có quỹ khác mang lại đúng tên này — lần tất toán không thuộc quỹ
  // mới (như MetalSale.fundRemoved): "Chốt sổ" ghi "(đã xoá)", đổi tên quỹ mới không kéo theo.
  fundRemoved?: boolean
}
```

(b) `src/lib/budget/budget-storage.ts` — schema:

```ts
  fundAmountBefore: z.number(),
  fundAmountAfter: z.number(),
})
```
→
```ts
  fundAmountBefore: z.number(),
  fundAmountAfter: z.number(),
  fundRemoved: z.boolean().optional().catch(undefined),
})
```

`renameFundInSettlements` (thay cả comment) và hàm mới:

```ts
// Settlement chỉ là lịch sử đã đóng băng (fundAmountBefore/After đã lưu đủ) — đổi tên quỹ
// vẫn cascade để lịch sử hiển thị đúng tên hiện tại, nhưng xoá quỹ thì không cần chặn gì
// (khác removeGoldStore) vì không có tính toán sống nào phụ thuộc quỹ còn tồn tại.
function renameFundInSettlements(oldName: string, newName: string) {
  const state = getStoredBudget()
  setStoredBudget({
    ...state,
    settlements: state.settlements.map((s) => (s.fundName === oldName ? { ...s, fundName: newName } : s)),
  })
}
```
→
```ts
// Settlement chỉ là lịch sử đã đóng băng (fundAmountBefore/After đã lưu đủ) — đổi tên quỹ
// vẫn cascade để lịch sử hiển thị đúng tên hiện tại, nhưng xoá quỹ thì không cần chặn gì
// (khác removeGoldStore) vì không có tính toán sống nào phụ thuộc quỹ còn tồn tại. Lần tất toán đã gắn cờ
// `fundRemoved` là của 1 quỹ đã xoá — giữ nguyên tên; lần còn mang sẵn tên mới là của 1 quỹ đã xoá trùng tên —
// gắn cờ trước khi quỹ đổi tên chiếm tên đó.
function renameFundInSettlements(oldName: string, newName: string) {
  const state = getStoredBudget()
  setStoredBudget({
    ...state,
    settlements: state.settlements.map((s) => {
      if (s.fundRemoved) return s
      if (s.fundName === newName) return { ...s, fundRemoved: true }
      return s.fundName === oldName ? { ...s, fundName: newName } : s
    }),
  })
}

// 1 quỹ mới sắp mang tên `name`: lần tất toán còn mang tên này (chưa gắn cờ) là của 1 quỹ đã xoá — gắn cờ để
// "Chốt sổ" vẫn ghi "(đã xoá)" thay vì gán chúng cho quỹ mới. Chỉ ghi khi có lần cần gắn.
function markFundRemovedInSettlements(name: string) {
  const state = getStoredBudget()
  if (!state.settlements.some((s) => s.fundName === name && !s.fundRemoved)) return
  setStoredBudget({
    ...state,
    settlements: state.settlements.map((s) => (s.fundName === name ? { ...s, fundRemoved: true } : s)),
  })
}
```

Export:

```ts
  renameFundInSettlements,
  renameCardInExpenses,
  detachCardFromExpenses,
  type BudgetState,
}
```
→
```ts
  renameFundInSettlements,
  markFundRemovedInSettlements,
  renameCardInExpenses,
  detachCardFromExpenses,
  type BudgetState,
}
```

(c) `src/lib/budget/budget-calculations.ts` — trong `settlementsMadeInMonth`:

```ts
    items.push({ ...s, dayKey: day, fundDeleted: !fundNames.includes(s.fundName) })
```
→
```ts
    items.push({ ...s, dayKey: day, fundDeleted: s.fundRemoved === true || !fundNames.includes(s.fundName) })
```

và comment phía trên hàm:

```ts
// múi giờ lệch UTC), bằng nhau thì id cao trước. `fundDeleted`: sổ của lần chốt không còn trong `fundNames`.
```
→
```ts
// múi giờ lệch UTC), bằng nhau thì id cao trước. `fundDeleted`: sổ của lần chốt đã bị xoá (cờ `fundRemoved`)
// hoặc không còn trong `fundNames`.
```

(d) `src/lib/finance/use-finance.ts` — import:

```ts
import { detachCardFromExpenses, renameCardInExpenses, renameFundInSettlements } from "@/lib/budget/budget-storage"
```
→
```ts
import {
  detachCardFromExpenses,
  markFundRemovedInSettlements,
  renameCardInExpenses,
  renameFundInSettlements,
} from "@/lib/budget/budget-storage"
```

Trong `addSavingsFund`:

```ts
      try {
        // Chưa sổ nào mang tên này nên lần bán còn trỏ đúng tên này (chưa gắn cờ — chỉ có từ file sửa tay) là
```
→
```ts
      try {
        // Chưa quỹ nào mang tên này nên lần tất toán còn mang tên này là của 1 quỹ đã xoá: gắn cờ trước khi thêm quỹ
        // (ghi budget-data trước — cờ đúng kể cả khi bước thêm quỹ sau đó lỗi); gắn cờ lỗi thì chưa thêm quỹ.
        markFundRemovedInSettlements(fund.name)
        // Chưa sổ nào mang tên này nên lần bán còn trỏ đúng tên này (chưa gắn cờ — chỉ có từ file sửa tay) là
```

`updateSavingsFund` không cần sửa thêm: `renameFundInSettlements` (Task 7 đã đặt nó trong try riêng, lỗi thì `restoreFund`) giờ tự gắn cờ lần tất toán mang sẵn tên mới.

(e) `README.md` — dòng `/budget`:

```
các lần tất toán bấm trong tháng hiện ở khối "Chốt sổ" đầu danh sách "Khoản chi tháng này" (không cộng vào số đã chi);
```
→
```
các lần tất toán bấm trong tháng hiện ở khối "Chốt sổ" đầu danh sách "Khoản chi tháng này" (không cộng vào số đã chi; lần tất toán vào/rút từ 1 quỹ đã xoá ghi "(đã xoá)", kể cả khi sau đó có quỹ mới trùng tên);
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget src/lib/__tests__/finance src/features/budget src/features/finance`
Expected: PASS. Test cũ khẳng định hành vi cũ, đã sửa ở trên: `"updateSavingsFund cascades a rename into historical budget settlements"` (tạo quỹ bằng `addSavingsFund` sau lần tất toán). `"rewrites fundName on every settlement across every month that referenced the old name"` và `"leaves settlements referencing a different fund untouched"` giữ nguyên. Test `"addSavingsFund shows an error toast…"` dùng `mockImplementationOnce` vẫn qua vì không có lần tất toán nào cần gắn cờ nên lần `setItem` đầu tiên vẫn là lần ghi finance-data.

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/types.ts src/lib/budget/budget-storage.ts src/lib/budget/budget-calculations.ts src/lib/finance/use-finance.ts README.md src/lib/__tests__/budget/budget-storage.test.ts src/lib/__tests__/budget/budget-calculations.test.ts src/lib/__tests__/finance/use-finance.test.ts src/features/budget/__tests__/components/budget-view.test.tsx
git commit -m "fix: keep settlements of a deleted fund apart from a new fund with the same name"
```

---

### Task 9: Checkpoint

- [ ] **Step 1:** `npx tsc --noEmit` — Expected: không lỗi (test cũng được type-check; mọi `vi.fn()` truyền vào prop trả `boolean` đều hợp lệ vì trả `any`).
- [ ] **Step 2:** `npm run lint` — Expected: sạch.
- [ ] **Step 3:** `npm run format:check` — Expected: sạch (nếu không: `npx prettier --write <file>` rồi commit `chore: format` riêng).
- [ ] **Step 4:** `npm run test` — Expected: toàn bộ suite PASS.
- [ ] **Step 5:** `git diff developer --stat` — rà: chỉ các file ở `## Cấu trúc file`; không có file net-worth, `use-car-goal-fund.ts`, `data-transfer.ts`, `use-data-management.ts`, `/api/sync` (thuộc Plan 3/5).
- [ ] **Step 6:** Báo lại chủ repo: danh sách commit, kết quả 4 lệnh trên, các quyết định đã áp dụng (Q1-A, Q2-A, Q3-A, Q4-A, Q5-A hoặc lựa chọn khác nếu chủ repo đã chọn), và mời làm "Kiểm tra tay". Không merge trước khi chủ repo duyệt.

### Kiểm tra tay

Chạy `npm run dev`, mở `http://localhost:3000`.

1. **Sao lưu trước:** Cài đặt → Xuất file JSON. Giữ file này để khôi phục ở bước cuối.
2. **Id bị dùng lại (2 tab):** Tab A và tab B cùng mở `/budget`. Ghi 2 khoản chi trong tháng; ở tab A bấm thùng rác khoản mới nhất (id lớn nhất) — hộp xác nhận mở, **chưa bấm Xoá**. Ở tab B xoá đúng khoản đó rồi ghi 1 khoản mới gắn thẻ ("Quẹt thẻ" 400.000 ₫ vào 1 thẻ). Quay lại tab A. Kỳ vọng: hộp xác nhận ở tab A tự đóng; không khoản nào bị xoá; dư nợ thẻ ở `/finance` vẫn đã cộng 400.000 ₫.
3. **Sửa khoản chi đã bị sửa (2 tab):** Tab A mở "Sửa" 1 khoản chi; tab B sửa số tiền khoản đó và lưu. Tab A đổi số tiền khác rồi Lưu. Kỳ vọng: toast "Khoản chi này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.", hộp vẫn mở, khoản chi giữ số tab B vừa lưu. Lặp lại nhưng tab B *xoá* khoản đó: kỳ vọng toast "Không tìm thấy khoản chi này nữa.".
4. **Lương khi bộ nhớ đầy:** DevTools → Console:
   ```js
   window.__setItem = Storage.prototype.setItem
   Storage.prototype.setItem = function (key, value) {
     if (key === "budget-data") throw new DOMException("Giả lập bộ nhớ đầy", "QuotaExceededError")
     return window.__setItem.call(this, key, value)
   }
   ```
   Đổi số lương ở thẻ "Lương tháng này", bấm Lưu. Kỳ vọng: toast "Không thể lưu lương. Vui lòng thử lại.", **không** hiện "Đã lưu". Khôi phục: `Storage.prototype.setItem = window.__setItem`, bấm Lưu lại — lần này hiện "Đã lưu".
5. **Trả thẻ quá dư nợ:** `/finance` → Thẻ tín dụng → "Ghi một lần trả" cho 1 thẻ, gõ số lớn hơn dư nợ, Lưu. Kỳ vọng: toast `Thẻ "<tên>" chỉ còn nợ <số> ₫.`, hộp vẫn mở với số vừa gõ, dư nợ không đổi. Sửa số ≤ dư nợ, Lưu: hộp đóng, dư nợ giảm đúng số đó.
6. **Trả thẻ vừa bị xoá (2 tab):** Tab A mở "Ghi một lần trả" của thẻ X; tab B xoá thẻ X. Tab A gõ số, Lưu. Kỳ vọng: toast `Không tìm thấy thẻ "X".`, không báo "Đã ghi nhận thanh toán".
7. **Điều chỉnh số dư quỹ (2 tab):** Tab A mở "Điều chỉnh số dư" của quỹ Q (đang có S). Tab B: bán 1 ít vàng vào quỹ Q (hoặc tất toán vào Q) để số dư tăng thêm T. Tab A: "Cộng tiền" D, Xác nhận. Kỳ vọng: số dư Q = S + T + D (không mất T). Mở lại hộp, "Trừ tiền" một số lớn hơn số dư: ô báo đỏ "Quỹ chỉ còn <số> ₫", nút Xác nhận tắt; số dư không đổi.
8. **Đổi tên cửa hàng giữ giá (2 tab):** Tab A mở "Sửa" 1 cửa hàng vàng; tab B gõ giá mới cho cửa hàng đó. Tab A đổi tên, Lưu. Kỳ vọng: cửa hàng mang tên mới với **giá tab B vừa gõ**.
9. **Sửa quỹ đã bị xoá (2 tab):** Tab A mở "Sửa" quỹ Q; tab B xoá Q. Tab A đổi tên, Lưu. Kỳ vọng: toast `Không tìm thấy quỹ "Q".`; ở `/budget` → "Chốt sổ", lần tất toán cũ của Q vẫn ghi "Q (đã xoá)", không đổi sang tên mới.
10. **Quỹ mới trùng tên quỹ đã xoá:** Có 1 quỹ Q đã từng tất toán trong tháng này. Xoá Q, rồi thêm quỹ mới tên Q. Kỳ vọng: `/budget` → "Chốt sổ" vẫn ghi "… Q (đã xoá) · <ngày>". Đổi tên quỹ mới thành R: lần tất toán cũ vẫn ghi "Q (đã xoá)".
11. **Khôi phục:** Cài đặt → Nhập từ file → chọn file ở bước 1 → Thay dữ liệu. Kiểm số dư quỹ/thẻ, khoản chi, lương về đúng như trước khi kiểm tra.
