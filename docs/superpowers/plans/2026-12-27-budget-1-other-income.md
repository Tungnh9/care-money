# Thu nhập ngoài lương (Chi tiêu) Implementation Plan

> **Cho agent thực thi:** làm lần lượt từng task theo thứ tự, mỗi step là 1 checkbox (`- [ ]`); có skill superpowers:subagent-driven-development hay superpowers:executing-plans thì dùng.

**Nhánh:** `feat/budget-other-income` (Plan 7 — đầu chuỗi nâng cấp Chi tiêu; Plan 8 `feat/budget-recurring-expenses` và Plan 9 `feat/budget-expense-filter-csv` viết dựa trên văn bản mà plan này để lại)

**Goal:** Ghi được các khoản thu ngoài lương (thưởng, làm thêm, lãi/cổ tức, được cho/tặng, khác) ở trang Chi tiêu. "Bạn đang dư/thiếu", số tiền tất toán (tháng này và các tháng cũ còn lệch), dòng tóm tắt dưới tiêu đề và thẻ "Chi tiêu tháng này" ở Tổng quan tính trên thu nhập thật = lương + khoản thu khác, thay vì chỉ lương.

**Architecture:** Thêm danh sách `incomes: Income[]` vào `budget-data` (cùng key với lương/khoản chi; parse theo từng phần tử bằng `safeArray`; dữ liệu và bản sao cũ không có `incomes` đọc ra `[]`, không bump `EXPORT_VERSION`). `remainingToSettle`/`unsettledPastMonths` nhận thêm `incomes` và cộng `otherIncomeForMonth` vào lương; tháng vẫn phải có bản ghi lương mới tất toán được và mới vào danh sách tháng cũ còn lệch. `useBudget` thêm `addIncome`/`removeIncome` theo đúng hợp đồng ghi đang có (đọc tươi, ghi storage trước rồi đổi state, hook sở hữu toast và trả `boolean`, xoá thì so cả nội dung bằng `sameIncome`). Giao diện: thẻ mới `IncomeCard` ngay dưới thẻ Lương.

**Tech Stack:** Next.js 16.3 (App Router), React 19.2, TypeScript strict, zod 4, sonner, Vitest + React Testing Library (jsdom).

**Spec:** Không có spec riêng — thiết kế chốt trong buổi lên kế hoạch nâng cấp Chi tiêu ngày 2026-12-27, ghi ở `## Quyết định cần duyệt` (Q1–Q5).

---

## Global Constraints

- Tách nhánh `feat/budget-other-income` từ `developer` (Plan 1–6 sửa lỗi dữ liệu đã merge — đường cơ sở `5628545`). Không commit thẳng lên `developer`/`main`. Không push trừ khi chủ repo yêu cầu.
- Mỗi task đúng 1 commit (`feat:` / `docs:` theo CLAUDE.md §5), kèm dòng attribution mà phiên thực thi yêu cầu. Trước mỗi commit: tự đọc lại `git diff`, chạy `npx prettier --write <các file vừa sửa trong src/>` (Husky pre-commit chạy lint + kiểm định dạng và sẽ chặn commit nếu sai). KHÔNG chạy prettier trên `README.md`/`CLAUDE.md`.
- Không thêm dependency. Không chạy `next dev` trong lúc thực thi (nó ghi lại khối trong `AGENTS.md`) — "Kiểm tra tay" là việc của chủ repo.
- Quy tắc hook CLAUDE.md §3: mọi lần ghi dựng từ bản đọc tươi `getStoredBudget()` (không từ `state` trong closure, kể cả `nextId`), ghi qua `persist`/`setStoredBudget` (đã gọi `notifyDataChanged()`), mảng parse theo phần tử bằng `safeArray`, ghi storage TRƯỚC rồi mới đổi state, `reload` chỉ đọc. Hook sở hữu toast và trả `boolean`; thẻ chỉ xoá ô nhập khi `true`. Hộp xác nhận xoá gửi lên đúng khoản thu người dùng đã mở, hook so cả nội dung (`sameIncome`, mẫu `sameExpense` + `findOpenedExpense`), hộp tự đóng khi bản chụp không còn y nguyên (mẫu `deletingSnapshot` của `expense-list-card.tsx`).
- CLAUDE.md §4: bố cục bên trong Card dùng container query (`@xs:`…), không `sm:`/`md:` bên trong Card; props có `interface` riêng; không `any`. Mọi số tiền hiển thị qua `formatMoney(x, hidden)` / `signedMoney(x, hidden)` với `const { hidden } = useMoneyVisibility()`; ô tiền `<Field numeric group suffix="đ" masked={hidden} …>`, chặn trần bằng `exceedsBudgetAmountLimit` + `BUDGET_AMOUNT_LIMIT_HINT`.
- Test nằm trong `__tests__/` mirror cây thư mục, theo mẫu test bên cạnh: `vi.mock("sonner", …)` (đã có ở `use-budget.test.ts`), `renderHook` + `waitFor(() => expect(result.current.hydrated).toBe(true))`, "tab khác ghi" = `window.localStorage.setItem(KEY, …)` (không bắn sự kiện — khoảng hở trước khi hook kịp đọc lại) hoặc `setStoredBudget(...)` trong `act`, lỗi bộ nhớ = `vi.spyOn(Storage.prototype, "setItem")`.
- Chạy từng file test bằng `npx vitest run <path>`. `npx tsc --noEmit` chạy ở Task 1 (tìm chỗ dựng `BudgetState` thiếu `incomes`) và ở Checkpoint; toàn bộ suite, `npm run lint`, `npm run format:check` chỉ chạy ở task Checkpoint.
- Task xanh là commit ngay, làm tiếp task sau, không dừng giữa plan. Việc cần chủ repo bấm tay gom vào "Kiểm tra tay"; chỉ merge sau khi chủ repo kiểm tra và duyệt.
- **Mọi chỗ sửa được neo bằng đoạn code hiện có trích nguyên văn, không bao giờ theo số dòng.** Đọc lại cả file trước mỗi task; đoạn trích nào không còn khớp nguyên văn thì dừng task đó và báo lại, không đoán.
- Plan 8/9 neo nguyên văn vào văn bản mà plan này tạo ra (kiểu `IncomeSource`/`Income` và dòng export, `BudgetState`/`DEFAULT_BUDGET_STATE`/`incomeSchema`/dòng `incomes:` trong `parseBudgetState`, chữ ký `remainingToSettle`/`unsettledPastMonths`, khối `return` của `useBudget`, dòng `budget.incomes.length === 0 &&`, khối destructure của `BudgetView`, hàng README): chép đúng từng đoạn "mới", không tự đổi tên, thứ tự hay cách xuống dòng ngoài những gì prettier tự làm.
- File trong working tree là CRLF (Windows `core.autocrlf`). Lệnh `sed` duy nhất của plan (Task 2) không neo cuối dòng nên không cần `\r?$`; lệnh `sed`/`grep` nào tự thêm mà neo cuối dòng thì phải dùng `\r?$`.
- Đường cơ sở trên `developer` (`5628545`): `npx tsc --noEmit` sạch, lint sạch, format sạch, 202 file test / 2.684 test xanh. Sau plan: 203 file test / 2.726 test.

## Quyết định cần duyệt

### Q1 — Lưu khoản thu ngoài lương ở đâu

- **A. Danh sách riêng `incomes: Income[]` trong `budget-data`.** Mỗi khoản thu là 1 bản ghi `{ id, dayKey, amount, source, note? }` như khoản chi; lương giữ nguyên `MonthlySalary { month, amount }` và thẻ "Lương tháng này" không đổi. Dữ liệu trên máy và file sao lưu cũ không có `incomes` đọc ra danh sách rỗng — không cần chuyển đổi gì, không bump `EXPORT_VERSION`.
- **B. Lương nhiều dòng.** Đổi `salaries` thành nhiều bản ghi/tháng có loại (lương, thưởng…). Phải chuyển đổi dữ liệu cũ trên máy và mọi file sao lưu/bản đám mây cũ; "tháng đã có lương" (khoá tất toán, danh sách tháng cũ còn lệch, lời nhắc "Chưa nhập lương") phải định nghĩa lại; thẻ "Lương tháng này" (đang là 1 ô sửa được) phải làm lại thành danh sách.
- **Khuyên dùng: A** — không đụng dữ liệu cũ, không đụng thẻ Lương, mọi quy tắc tất toán hiện có giữ nguyên nghĩa.
- Nếu chọn B: bỏ cả plan này, báo lại để viết plan riêng (schema `salaries` mới + bước chuyển đổi trong `parseBudgetState` + `parseImportPayload`, làm lại `SalaryCard`, `hasSalaryRecord`, `unsettledPastMonths`); Plan 8/9 (neo vào văn bản plan này để lại) cũng phải viết lại.

### Q2 — Nguồn của khoản thu

- **A. 5 nguồn cố định** `INCOME_SOURCES` (key → nhãn + emoji): `bonus` Thưởng 🎉, `side-job` Làm thêm 💼, `interest` Lãi/cổ tức 📈, `gift` Được cho/tặng 🎁, `other` Khác 💰 — chọn bằng 1 hàng nút, kèm ô ghi chú tự do tuỳ chọn. Bản ghi lưu key; key lạ (bản sao từ 1 bản app mới hơn có thêm nguồn) đọc thành "Khác" chứ không mất khoản thu (`z.enum([...]).catch("other")`).
- **B. Chữ tự gõ.** Không có hàng nút; mỗi khoản thu 1 ô "Nguồn" tự gõ. Nhãn dễ lệch nhau ("thưởng"/"Thưởng tết"), sau này không gom theo nguồn được.
- **C. Nhãn riêng quản lý ở Cài đặt** (như nhãn chi tiêu). Thêm 1 thẻ ở Cài đặt, 1 mảng mới trong `AppSettings`, bản chụp nhãn trong từng khoản thu (như `TagSnapshot`) — gấp đôi khối lượng plan.
- **Khuyên dùng: A** — đủ cho nhu cầu hiện tại, ghi chú tự do bù phần chi tiết; nâng lên C sau vẫn được (key cũ map sang nhãn mặc định).
- Nếu chọn B: `IncomeSource` thành `string`, bỏ `INCOME_SOURCES` và hàng nút ở Task 4 (thay bằng 1 `Field` "Nguồn"), schema `source: z.string()`, test đổi theo; còn lại giữ nguyên. Nếu chọn C: báo lại để viết plan riêng cho phần Cài đặt trước plan này.

### Q3 — Tháng chỉ có khoản thu khác, chưa nhập lương

- **A. Giữ quy tắc cũ.** Tháng phải có bản ghi lương (kể cả 0 đ) mới tất toán được và mới vào danh sách tháng cũ còn lệch (`unsettledPastMonths` vẫn lấy tháng từ `salaries`); câu nhắc "Chưa nhập lương tháng này…" giữ nguyên. Khoản thu khác chỉ cộng vào số dư/thiếu. Người dùng thấy: ghi thưởng mà chưa nhập lương thì thẻ Tất toán vẫn nhắc nhập lương.
- **B. Khoản thu khác cũng mở khoá tất toán.** Tháng chỉ có thưởng mà chưa nhập lương sẽ hiện "Bạn đang thiếu …" (thưởng − toàn bộ khoản chi) và cho tất toán — dễ rút quỹ cả tháng chi tiêu chỉ vì quên nhập lương, đúng điều lời nhắc hiện tại đang chặn.
- **Khuyên dùng: A.**
- Nếu chọn B: ở Task 2, `unsettledPastMonths` lấy tháng từ `salaries` ∪ tháng của `incomes`; ở Task 5, `settleDisabled = remaining === 0 || (!salaryRecorded && otherIncome === 0)` và `showMissingSalaryHint = hydrated && !salaryRecorded && otherIncome === 0`; đổi kỳ vọng các test "still asks for this month's salary when only other income was recorded", "counts this month's other income in what is left to settle" (tháng 8 chỉ có khoản thu sẽ hiện nút "Tất toán tháng 8, 2026") và "counts other income in an older month's leftover, but never lists a month without a salary record".

### Q4 — Sửa khoản thu

- **A. Chỉ ghi và xoá.** Gõ nhầm thì xoá rồi ghi lại. Mỗi dòng chỉ có nút Xoá (mở hộp xác nhận).
- **B. Thêm hộp sửa** (số tiền, nguồn, ghi chú) như "Sửa khoản chi".
- **Khuyên dùng: A** — khoản thu ít và ít khi sai; bớt 1 hộp thoại, 1 hàm hook và đường so nội dung lúc lưu.
- Nếu chọn B: thêm 1 task sau Task 5: `updateIncome(opened: Income, input: { amount: number; source: IncomeSource; note?: string }): boolean` trong `use-budget.ts` (tra id + `sameIncome` như `removeIncome`, chỉ lấy đúng 3 trường của input, toast "Đã cập nhật khoản thu"), `src/features/budget/components/edit-income-modal.tsx` theo mẫu `EditExpenseModal` (chỉ đóng khi `onSave` trả `true`), nút Sửa (`ActionTooltip label="Sửa"`) trên mỗi dòng của `IncomeCard`, test hook (tab khác sửa/xoá, bộ nhớ đầy) + test modal + test `BudgetView`.

### Q5 — Ngày của khoản thu

- **A. Luôn ghi vào hôm nay** (`dayKey()` truyền từ `BudgetView`, như `addExpense`); tháng của khoản thu = `monthKeyFromDayKey(dayKey)`. Thẻ chỉ liệt kê khoản thu của tháng này.
- **B. Chọn tháng** khi ghi (vd. thưởng tháng 12 nhận vào ngày 2/1). Thêm ô chọn tháng, thẻ phải hiện được khoản của tháng khác, và ghi vào tháng cũ sẽ làm tháng đó hiện lại trong danh sách "còn lệch".
- **Khuyên dùng: A** — như khoản chi; tiền về tháng nào tính vào tháng đó, phần lệch tháng cũ vẫn đi qua tất toán.
- Nếu chọn B: báo lại để thêm task (ô chọn tháng trong `IncomeCard`, `addIncome` nhận `dayKey` tuỳ tháng, danh sách lọc theo tháng đang chọn, test tháng cũ hiện lại trong "còn lệch").

## Phạm vi

| Hạng mục | Mô tả (file) | Task |
| --- | --- | --- |
| Lưu khoản thu | `Income`/`IncomeSource` (`src/lib/budget/types.ts`), `incomes` trong `BudgetState` + `incomeSchema` + `parseBudgetState` (`budget-storage.ts`), `isSnapshotEmpty` (`src/lib/data-transfer.ts`), `useBudget().incomes`, đếm ở "Xoá toàn bộ dữ liệu" (`src/features/settings/components/settings-view.tsx`) | Task 1 (Q1-A, Q2-A) |
| Tính toán | `INCOME_SOURCES`, `otherIncomeForMonth`, `incomeForMonth`, `sameIncome`; `remainingToSettle`/`unsettledPastMonths` tính cả thu khác, tháng vẫn cần bản ghi lương (`budget-calculations.ts`); nơi gọi ở `budget-view.tsx`, `overview-view.tsx` | Task 2 (Q3-A) |
| Ghi/xoá | `addIncome`, `removeIncome` (`use-budget.ts`) | Task 3 (Q4-A, Q5-A) |
| Thẻ "Thu nhập khác tháng này" | `src/features/budget/components/income-card.tsx` (mới) | Task 4 |
| Trang Chi tiêu | thẻ mới dưới thẻ Lương, dòng "Lương/Thu nhập … · đã chi …" (`budget-view.tsx`) | Task 5 |
| Tổng quan | thanh tiến độ, ▲/▼, "trên lương/thu nhập" (`budget-summary-section.tsx`, `overview-view.tsx`) | Task 6 |
| README | hàng `/budget` | Task 7 |
| Không làm | Khoản thu không vào biểu đồ chi tiêu, "Chi theo nhãn", "Tổng hợp chi tiêu tháng", "Xu hướng chi tiêu", insight ở Tổng quan, xuất CSV (Plan 9 chỉ xuất khoản chi); không gắn khoản thu với quỹ hay thẻ (tiền vào quỹ vẫn đi qua tất toán); không sửa khoản thu (Q4-A); không chọn tháng (Q5-A); hộp xác nhận nạp bản sao (`restoreCounts`) không liệt kê khoản thu, như lương và tất toán | — |

## Thay đổi ảnh hưởng tới các phần sau

- `BudgetState` có trường BẮT BUỘC mới `incomes: Income[]`; `DEFAULT_BUDGET_STATE` thêm `incomes: []`. Chỗ nào dựng `BudgetState` phải spread `DEFAULT_BUDGET_STATE`. Khoản thu đi qua xuất/nhập file và đồng bộ cloud như mọi trường khác của `budget-data` (cùng `parseBudgetState`); "Xoá toàn bộ" xoá cả khoản thu (đã có sẵn vì ghi `DEFAULT_BUDGET_STATE`) và nay liệt kê "N khoản thu khác".
- `remainingToSettle(salaries, expenses, settlements, incomes, month)` và `unsettledPastMonths(salaries, expenses, settlements, incomes, currentMonth)` có tham số mới `incomes` ngay trước tham số tháng. Nơi gọi muốn giữ cách tính cũ thì truyền `[]`.
- `budget-calculations.ts` export thêm `INCOME_SOURCES`, `otherIncomeForMonth`, `incomeForMonth`, `sameIncome`.
- `useBudget()` trả thêm `incomes`, `addIncome(input: { dayKey; amount; source; note? }): boolean`, `removeIncome(opened: Income): boolean` (khối `return` ở Task 3 Step 3).
- `BudgetSummarySection` có prop tuỳ chọn mới `otherIncome?: number` (mặc định 0).
- Dòng dùng chung NGOÀI phần hợp đồng mà plan này đổi — plan sau neo vào thì dùng văn bản mới:
  - `src/lib/budget/budget-calculations.ts`: `import type { Expense, Income, MonthlySalary, Settlement } from "@/lib/budget/types"`; khối `INCOME_SOURCES` … `sameIncome` chèn ngay sau `hasSalaryRecord`; export thêm 4 tên ngay sau `  hasSalaryRecord,`; comment của `remainingToSettle` và `unsettledPastMonths`.
  - `src/lib/budget/use-budget.ts`: `import { sameExpense, sameIncome } from "@/lib/budget/budget-calculations"`; `import type { … } from "@/lib/budget/types"` thành nhiều dòng (`ActiveCardLink`, `CardLink`, `Expense`, `Income`, `IncomeSource`, `Settlement`, `SettlementDirection`).
  - `src/features/budget/components/budget-view.tsx`: import `  otherIncomeForMonth,` ngay sau `  hasSalaryRecord,`; `import { IncomeCard } from "./income-card"` ngay sau `import { SalaryCard } from "./salary-card"`; 3 dòng `monthIncomes`/`otherIncome`/`totalIncome` (kèm comment) ngay sau `const salary = salaryForMonth(salaries, currentMonth)`; comment trên `const settleDisabled`.
  - `src/features/settings/components/settings-view.tsx`: `const { salaries, expenses, settlements, incomes, replaceBudget } = useBudget()` và dòng đếm `incomes.length ? …` ngay sau dòng `salaryMonths ? …`.
  - Test: `budget-storage.test.ts` import `type { Expense, Income, Settlement }` + describe cuối file `"incomes"`; `use-budget.test.ts` import `type { ActiveCardLink, CardLink, Expense, Income }` + describe cuối file `"useBudget — khoản thu ngoài lương"`; `budget-calculations.test.ts` import thêm 4 tên ngay sau `  hasSalaryRecord,`, import `type { Expense, Income, MonthlySalary, Settlement }`, mọi lời gọi `remainingToSettle`/`unsettledPastMonths` có thêm `[]` + describe cuối file `"thu nhập ngoài lương"`; `budget-view.test.tsx` describe cuối file `"BudgetView — thu nhập ngoài lương"`.

## Cấu trúc file

```
src/lib/budget/
├── types.ts                    # Task 1 (Income, IncomeSource)
├── budget-storage.ts           # Task 1 (BudgetState.incomes, incomeSchema, parseBudgetState)
├── budget-calculations.ts      # Task 2 (INCOME_SOURCES, otherIncomeForMonth, incomeForMonth, sameIncome, chữ ký mới)
└── use-budget.ts               # Task 1 (trả incomes), Task 3 (addIncome, removeIncome)
src/lib/data-transfer.ts        # Task 1 (isSnapshotEmpty)
src/features/budget/components/
├── income-card.tsx             # Task 4 (mới)
└── budget-view.tsx             # Task 2 (nơi gọi), Task 5 (ghép thẻ, dòng tóm tắt)
src/features/overview/components/
├── budget-summary-section.tsx  # Task 6
└── overview-view.tsx           # Task 2 (nơi gọi), Task 6
src/features/settings/components/settings-view.tsx  # Task 1 (đếm khoản thu khi xoá toàn bộ)
README.md                       # Task 7
Test:
src/lib/__tests__/budget/{budget-storage,budget-calculations,use-budget}.test.ts
src/lib/__tests__/data-transfer.test.ts
src/features/budget/__tests__/components/{income-card,budget-view}.test.tsx
src/features/overview/__tests__/components/{budget-summary-section,overview-view}.test.tsx
src/features/settings/__tests__/components/settings-view.test.tsx
```

---

### Task 1: Lưu khoản thu ngoài lương trong `budget-data`

**Files:**
- Modify: `src/lib/budget/types.ts`
- Modify: `src/lib/budget/budget-storage.ts`
- Modify: `src/lib/data-transfer.ts`
- Modify: `src/lib/budget/use-budget.ts`
- Modify: `src/features/settings/components/settings-view.tsx`
- Test: `src/lib/__tests__/budget/budget-storage.test.ts`, `src/lib/__tests__/data-transfer.test.ts`, `src/lib/__tests__/budget/use-budget.test.ts`, `src/features/settings/__tests__/components/settings-view.test.tsx`, `src/features/overview/__tests__/components/overview-view.test.tsx` (chỉ sửa 1 literal `BudgetState`)

**Interfaces:**
```ts
type IncomeSource = "bonus" | "side-job" | "interest" | "gift" | "other" // types.ts
interface Income { id: number; dayKey: string; amount: number; source: IncomeSource; note?: string }
interface BudgetState { salaries: MonthlySalary[]; expenses: Expense[]; settlements: Settlement[]; incomes: Income[] }
useBudget().incomes: Income[]
```

- [ ] **Step 1: Viết test thất bại**

(a) `src/lib/__tests__/budget/budget-storage.test.ts` — import kiểu:

```ts
import type { Expense, Settlement } from "@/lib/budget/types"
```
→
```ts
import type { Expense, Income, Settlement } from "@/lib/budget/types"
```

Thêm vào cuối file:

```ts
describe("incomes", () => {
  const BONUS: Income = { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus", note: "Thưởng quý" }

  beforeEach(() => {
    window.localStorage.clear()
  })

  it("reads data saved before other income existed as having none", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ salaries: [{ month: "2026-09", amount: 20_000_000 }], expenses: [], settlements: [] })
    )

    expect(DEFAULT_BUDGET_STATE.incomes).toEqual([])
    expect(getStoredBudget().incomes).toEqual([])
    expect(getStoredBudget().salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
  })

  it("keeps every field of an income through a stored round trip", () => {
    const sideJob: Income = { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" }
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [sideJob, BONUS] })

    expect(getStoredBudget().incomes).toEqual([sideJob, BONUS])
  })

  it("drops only the malformed income, keeping valid siblings", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        incomes: [
          BONUS,
          { id: 2, dayKey: "2026-09-06" },
          { ...BONUS, id: 3, amount: -1 },
          { ...BONUS, id: 4, amount: 1.5 },
        ],
      })
    )

    expect(getStoredBudget().incomes).toEqual([BONUS])
  })

  it("reads an unknown source as Khác and drops only a broken note, keeping the money", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        incomes: [
          { id: 1, dayKey: "2026-09-05", amount: 300_000, source: "lottery" },
          { id: 2, dayKey: "2026-09-06", amount: 400_000, source: "gift", note: 42 },
        ],
      })
    )

    expect(getStoredBudget().incomes).toEqual([
      { id: 1, dayKey: "2026-09-05", amount: 300_000, source: "other" },
      { id: 2, dayKey: "2026-09-06", amount: 400_000, source: "gift" },
    ])
  })
})
```

(b) `src/lib/__tests__/data-transfer.test.ts` — thêm ngay sau test `"falls back to defaults instead of crashing when the budget section is wrong-typed"`:

```ts
    if (result.ok) {
      expect(result.data.budget.expenses).toEqual([])
    }
  })
```
→
```ts
    if (result.ok) {
      expect(result.data.budget.expenses).toEqual([])
    }
  })

  it("reads a backup made before other income existed as having none, and restores incomes from a newer one", () => {
    const income = { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus", note: "Thưởng quý" }
    const older = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        budget: { salaries: [{ month: "2026-09", amount: 20_000_000 }], expenses: [], settlements: [] },
      })
    )
    const newer = parseImportPayload(
      JSON.stringify({ version: EXPORT_VERSION, budget: { ...DEFAULT_BUDGET_STATE, incomes: [income] } })
    )

    expect(older.ok).toBe(true)
    if (older.ok) expect(older.data.budget.incomes).toEqual([])
    expect(newer.ok).toBe(true)
    if (newer.ok) expect(newer.data.budget.incomes).toEqual([income])
  })
```

và ngay sau test `"counts gold/silver gifts and sales, settlements and standups as data too"`:

```ts
    expect(isSnapshotEmpty({ ...EMPTY, budget: { ...DEFAULT_BUDGET_STATE, settlements: one } })).toBe(false)
    expect(isSnapshotEmpty({ ...EMPTY, work: { ...DEFAULT_WORK_STATE, standups: one } })).toBe(false)
  })
```
→
```ts
    expect(isSnapshotEmpty({ ...EMPTY, budget: { ...DEFAULT_BUDGET_STATE, settlements: one } })).toBe(false)
    expect(isSnapshotEmpty({ ...EMPTY, work: { ...DEFAULT_WORK_STATE, standups: one } })).toBe(false)
  })

  it("counts an income outside the salary as data", () => {
    const income = { id: 1, dayKey: "2026-11-05", amount: 2_000_000, source: "bonus" as const }

    expect(isSnapshotEmpty({ ...EMPTY, budget: { ...DEFAULT_BUDGET_STATE, incomes: [income] } })).toBe(false)
  })
```

(c) `src/lib/__tests__/budget/use-budget.test.ts` — import kiểu:

```ts
import type { ActiveCardLink, CardLink, Expense } from "@/lib/budget/types"
```
→
```ts
import type { ActiveCardLink, CardLink, Expense, Income } from "@/lib/budget/types"
```

Thêm vào cuối file:

```ts
describe("useBudget — khoản thu ngoài lương", () => {
  const BONUS: Income = { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus", note: "Thưởng quý" }
  const SIDE_JOB: Income = { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" }

  async function renderBudget() {
    const { result } = renderHook(() => useBudget())
    await waitFor(() => expect(result.current.hydrated).toBe(true))
    return result
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
  })

  it("reads the stored incomes and shows those another tab saves later", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [BONUS] })
    const result = await renderBudget()
    expect(result.current.incomes).toEqual([BONUS])

    act(() => setStoredBudget({ ...getStoredBudget(), incomes: [SIDE_JOB, BONUS] }))

    expect(result.current.incomes).toEqual([SIDE_JOB, BONUS])
  })
})
```

(d) `src/features/settings/__tests__/components/settings-view.test.tsx` — thêm ngay sau test `"counts work tasks and standups too, since wiping deletes them"`:

```tsx
    expect(screen.getByText(/bản standup/)).toHaveTextContent("2 việc, 1 bản standup")
  })
```
→
```tsx
    expect(screen.getByText(/bản standup/)).toHaveTextContent("2 việc, 1 bản standup")
  })

  it("counts other income too, since wiping deletes it", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      incomes: [
        { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus" },
        { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" },
      ],
    })

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))

    expect(screen.queryByText("Không còn gì để xoá.")).not.toBeInTheDocument()
    expect(screen.getByText(/khoản thu khác/)).toHaveTextContent("2 khoản thu khác")
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/budget-storage.test.ts src/lib/__tests__/data-transfer.test.ts src/lib/__tests__/budget/use-budget.test.ts src/features/settings/__tests__/components/settings-view.test.tsx`
Expected: FAIL — 8 test mới: 4 test `incomes` của `budget-storage` và test `parseImportPayload` nhận `undefined` (`parseBudgetState` chưa đọc `incomes`, `DEFAULT_BUDGET_STATE` chưa có trường này); `isSnapshotEmpty` trả `true`; `result.current.incomes` là `undefined`; hộp "Xoá toàn bộ" vẫn báo "Không còn gì để xoá.". Mọi test cũ vẫn xanh.

- [ ] **Step 3: Sửa code**

(a) `src/lib/budget/types.ts` — thêm 2 kiểu ngay sau `MonthlySalary`:

```ts
interface MonthlySalary {
  month: string
  amount: number
}
```
→
```ts
interface MonthlySalary {
  month: string
  amount: number
}

// Nguồn của 1 khoản thu ngoài lương. Lưu key; nhãn/emoji hiển thị ở INCOME_SOURCES (budget-calculations.ts).
type IncomeSource = "bonus" | "side-job" | "interest" | "gift" | "other"

// 1 khoản thu ngoài lương (thưởng, làm thêm…) — luôn ghi vào hôm nay như khoản chi.
interface Income {
  id: number
  dayKey: string
  amount: number
  source: IncomeSource
  note?: string
}
```

Export:

```ts
  MonthlySalary,
  Settlement,
```
→
```ts
  MonthlySalary,
  IncomeSource,
  Income,
  Settlement,
```

(b) `src/lib/budget/budget-storage.ts` — import, `BudgetState`, `DEFAULT_BUDGET_STATE`:

```ts
import type { Expense, MonthlySalary, Settlement } from "@/lib/budget/types"

interface BudgetState {
  salaries: MonthlySalary[]
  expenses: Expense[]
  settlements: Settlement[]
}

const BUDGET_STORAGE_KEY = "budget-data"

const DEFAULT_BUDGET_STATE: BudgetState = { salaries: [], expenses: [], settlements: [] }
```
→
```ts
import type { Expense, Income, MonthlySalary, Settlement } from "@/lib/budget/types"

interface BudgetState {
  salaries: MonthlySalary[]
  expenses: Expense[]
  settlements: Settlement[]
  incomes: Income[]
}

const BUDGET_STORAGE_KEY = "budget-data"

const DEFAULT_BUDGET_STATE: BudgetState = { salaries: [], expenses: [], settlements: [], incomes: [] }
```

`incomeSchema` ngay sau khối `settlementSchema` (trước comment `// expenses/settlements là lịch sử tích luỹ dài hạn` — comment đó giữ nguyên):

```ts
  fundRemoved: z.boolean().optional().catch(undefined),
})
```
→
```ts
  fundRemoved: z.boolean().optional().catch(undefined),
})

// Khoản thu là tiền thật đã nhận: nguồn lạ (bản sao từ 1 bản app mới hơn có thêm nguồn) đọc thành "Khác", ghi chú
// hỏng thì chỉ mất ghi chú — không bỏ cả khoản thu.
const incomeSchema: z.ZodType<Income> = z.object({
  id: z.number(),
  dayKey: z.string(),
  amount: z.number().int().nonnegative(),
  source: z.enum(["bonus", "side-job", "interest", "gift", "other"]).catch("other"),
  note: z.string().optional().catch(undefined),
})
```

Trong `parseBudgetState`:

```ts
    settlements: safeArray(settlementSchema, parsed.settlements),
```
→
```ts
    settlements: safeArray(settlementSchema, parsed.settlements),
    incomes: safeArray(incomeSchema, parsed.incomes),
```

(c) `src/lib/data-transfer.ts` — trong `isSnapshotEmpty` (khoản thu là dữ liệu người dùng tự nhập; máy chỉ có khoản thu mà bị coi là trống thì Tổng quan mời "Khôi phục dữ liệu", nạp vào là mất):

```ts
    budget.settlements.length === 0 &&
```
→
```ts
    budget.settlements.length === 0 &&
    budget.incomes.length === 0 &&
```

(d) `src/lib/budget/use-budget.ts` — khối `return` của `useBudget`:

```ts
    settlements: state.settlements,
```
→
```ts
    settlements: state.settlements,
    incomes: state.incomes,
```

(e) `src/features/settings/components/settings-view.tsx` — "Xoá toàn bộ" đã xoá khoản thu (ghi `DEFAULT_BUDGET_STATE`), nên phải đếm chúng trong danh sách "Sẽ xoá …" (comment phía trên `counts` đòi đếm đủ mọi thứ `wipeData` xoá):

```tsx
  const { salaries, expenses, settlements, replaceBudget } = useBudget()
```
→
```tsx
  const { salaries, expenses, settlements, incomes, replaceBudget } = useBudget()
```

```tsx
    salaryMonths ? `${salaryMonths} tháng lương` : null,
```
→
```tsx
    salaryMonths ? `${salaryMonths} tháng lương` : null,
    incomes.length ? `${incomes.length} khoản thu khác` : null,
```

(f) Tìm chỗ dựng `BudgetState` thiếu `incomes`: chạy `npx tsc --noEmit`.
Expected: đúng 1 lỗi TS2345 (`… Property 'incomes' is missing in type … but required in type 'BudgetState'`) ở `src/features/overview/__tests__/components/overview-view.test.tsx` (test `"shows a spending-anomaly insight and dismisses it correctly"`, file đã import `DEFAULT_BUDGET_STATE` ở đầu). Sửa:

```tsx
    setStoredBudget({
      salaries: [],
      settlements: [],
      expenses: [
```
→
```tsx
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      expenses: [
```

Chạy lại `npx tsc --noEmit` — Expected: sạch. Nếu còn lỗi `incomes` ở file khác: thêm `...DEFAULT_BUDGET_STATE,` vào đúng literal đó (không thêm `incomes: []` tay), rồi chạy lại cho tới khi sạch.

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget/budget-storage.test.ts src/lib/__tests__/data-transfer.test.ts src/lib/__tests__/budget/use-budget.test.ts src/features/settings src/features/overview`
Expected: PASS. Test cũ `"fills in defaults for any section missing from the file"` (`toEqual(DEFAULT_BUDGET_STATE)`) và `"falls back to defaults when localStorage is empty"` vẫn xanh vì cả 2 phía cùng có `incomes: []`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/types.ts src/lib/budget/budget-storage.ts src/lib/data-transfer.ts src/lib/budget/use-budget.ts src/features/settings/components/settings-view.tsx src/lib/__tests__/budget/budget-storage.test.ts src/lib/__tests__/data-transfer.test.ts src/lib/__tests__/budget/use-budget.test.ts src/features/settings/__tests__/components/settings-view.test.tsx src/features/overview/__tests__/components/overview-view.test.tsx
git commit -m "feat: store other income alongside the salary in budget data"
```

---

### Task 2: Tính dư/thiếu và tất toán trên lương + khoản thu khác

**Files:**
- Modify: `src/lib/budget/budget-calculations.ts`
- Modify: `src/features/budget/components/budget-view.tsx` (chỉ nơi gọi)
- Modify: `src/features/overview/components/overview-view.tsx` (chỉ nơi gọi)
- Test: `src/lib/__tests__/budget/budget-calculations.test.ts`, `src/features/budget/__tests__/components/budget-view.test.tsx`

**Interfaces:**
```ts
const INCOME_SOURCES: Record<IncomeSource, { label: string; emoji: string }>
function otherIncomeForMonth(incomes: Income[], month: string): number
function incomeForMonth(salaries: MonthlySalary[], incomes: Income[], month: string): number
function sameIncome(a: Income, b: Income): boolean
function remainingToSettle(
  salaries: MonthlySalary[],
  expenses: Expense[],
  settlements: Settlement[],
  incomes: Income[],
  month: string
): number
function unsettledPastMonths(
  salaries: MonthlySalary[],
  expenses: Expense[],
  settlements: Settlement[],
  incomes: Income[],
  currentMonth: string
): UnsettledMonth[]
```

- [ ] **Step 1: Viết test thất bại**

(a) `src/lib/__tests__/budget/budget-calculations.test.ts` — import:

```ts
  hasSalaryRecord,
  settlementsMadeInMonth,
```
→
```ts
  hasSalaryRecord,
  INCOME_SOURCES,
  otherIncomeForMonth,
  incomeForMonth,
  sameIncome,
  settlementsMadeInMonth,
```

```ts
import type { Expense, MonthlySalary, Settlement } from "@/lib/budget/types"
```
→
```ts
import type { Expense, Income, MonthlySalary, Settlement } from "@/lib/budget/types"
```

Chữ ký mới chèn `incomes` ngay trước tham số tháng: mọi lời gọi cũ trong file nhận thêm `[]` (giữ đúng cách tính cũ). Chạy TRƯỚC khi thêm test mới ở dưới (test mới đã truyền đủ 5 tham số):

```bash
sed -i -E '/(remainingToSettle|unsettledPastMonths)\(/ s/, ("[0-9]{4}-[0-9]{2}")\)/, [], \1)/' src/lib/__tests__/budget/budget-calculations.test.ts
grep -cE '(remainingToSettle|unsettledPastMonths)\(' src/lib/__tests__/budget/budget-calculations.test.ts
grep -cE '(remainingToSettle|unsettledPastMonths)\(.*, \[\], "[0-9]{4}-[0-9]{2}"\)' src/lib/__tests__/budget/budget-calculations.test.ts
npx prettier --write src/lib/__tests__/budget/budget-calculations.test.ts
```

Expected: 2 lệnh `grep -c` cùng in `21` (21 dòng gọi, dòng nào cũng đã có `, [], "YYYY-MM")`); prettier xuống dòng lại 1 lời gọi dài trong test `"counts a salary record of 0 đ"`.

Thêm vào cuối file:

```ts
describe("thu nhập ngoài lương", () => {
  function income(overrides: Partial<Income>): Income {
    return { id: 1, dayKey: "2026-09-05", amount: 500_000, source: "bonus", ...overrides }
  }

  it("names and badges every source", () => {
    expect(INCOME_SOURCES).toEqual({
      bonus: { label: "Thưởng", emoji: "🎉" },
      "side-job": { label: "Làm thêm", emoji: "💼" },
      interest: { label: "Lãi/cổ tức", emoji: "📈" },
      gift: { label: "Được cho/tặng", emoji: "🎁" },
      other: { label: "Khác", emoji: "💰" },
    })
  })

  it("sums only the other income received in the month", () => {
    const incomes = [
      income({ id: 1, dayKey: "2026-09-01", amount: 500_000 }),
      income({ id: 2, dayKey: "2026-09-30", amount: 300_000, source: "interest" }),
      income({ id: 3, dayKey: "2026-08-31", amount: 9_000_000 }),
    ]

    expect(otherIncomeForMonth(incomes, "2026-09")).toBe(800_000)
    expect(otherIncomeForMonth([], "2026-09")).toBe(0)
  })

  it("adds the month's other income to its salary", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 20_000_000 }]
    const incomes = [income({ amount: 2_000_000 }), income({ id: 2, dayKey: "2026-10-01", amount: 7_000_000 })]

    expect(incomeForMonth(salaries, incomes, "2026-09")).toBe(22_000_000)
    expect(incomeForMonth([], incomes, "2026-09")).toBe(2_000_000)
    expect(incomeForMonth(salaries, [], "2026-09")).toBe(20_000_000)
  })

  it("counts the month's other income in what remains to settle, net of what was already settled", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-09", amount: 1_000_000 }]
    const expenses = [expense({ dayKey: "2026-09-02", amount: 1_200_000 })]
    const settlements = [settlement({ direction: "deposit", amount: 100_000 })]
    const incomes = [income({ amount: 500_000 }), income({ id: 2, dayKey: "2026-08-20", amount: 4_000_000 })]

    // 1.000.000 lương + 500.000 thưởng − 1.200.000 đã chi − 100.000 đã nạp; khoản thu tháng 8 không tính.
    expect(remainingToSettle(salaries, expenses, settlements, incomes, "2026-09")).toBe(200_000)
  })

  it("counts other income in an older month's leftover, but never lists a month without a salary record", () => {
    const salaries: MonthlySalary[] = [{ month: "2026-08", amount: 1_000_000 }]
    const expenses = [expense({ dayKey: "2026-08-10", amount: 1_500_000 })]
    const incomes = [
      // Tháng 8 chi vượt lương 500.000, khoản thưởng 500.000 bù đủ — không còn gì để tất toán.
      income({ dayKey: "2026-08-15", amount: 500_000 }),
      // Tháng 7 chỉ có khoản thu khác, chưa nhập lương — không tự vào danh sách.
      income({ id: 2, dayKey: "2026-07-15", amount: 3_000_000, source: "side-job" }),
    ]

    expect(unsettledPastMonths(salaries, expenses, [], incomes, "2026-09")).toEqual([])
    expect(unsettledPastMonths(salaries, expenses, [], [], "2026-09")).toEqual([
      { month: "2026-08", remaining: -500_000 },
    ])
  })

  it("tells apart an income that reused the id or changed elsewhere", () => {
    const opened = income({ id: 2, note: "Thưởng quý" })

    expect(sameIncome(opened, { ...opened })).toBe(true)
    expect(sameIncome(opened, { ...opened, id: 3 })).toBe(false)
    expect(sameIncome(opened, { ...opened, dayKey: "2026-09-06" })).toBe(false)
    expect(sameIncome(opened, { ...opened, amount: 600_000 })).toBe(false)
    expect(sameIncome(opened, { ...opened, source: "gift" })).toBe(false)
    expect(sameIncome(opened, { ...opened, note: undefined })).toBe(false)
  })
})
```

(b) `src/features/budget/__tests__/components/budget-view.test.tsx` — thêm vào cuối file (describe riêng, có `beforeEach`/`afterEach` riêng; `stubChartMeasurement`, `summaryLine` và các import dùng ở đây đều đã có sẵn trong file):

```tsx
describe("BudgetView — thu nhập ngoài lương", () => {
  beforeEach(() => {
    window.localStorage.clear()
    stubChartMeasurement()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 8, 15))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it("counts this month's other income in what is left to settle", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-09", amount: 1_000_000 }],
      expenses: [{ id: 1, dayKey: "2026-09-01", amount: 1_200_000, tag: null }],
      incomes: [
        { id: 1, dayKey: "2026-09-05", amount: 500_000, source: "bonus" },
        { id: 2, dayKey: "2026-08-25", amount: 9_000_000, source: "side-job" },
      ],
    })

    render(<BudgetView />)

    expect(await screen.findByText(summaryLine(`Bạn đang dư ${formatMoney(300_000)} tháng này.`))).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Tất toán tháng" })).not.toBeDisabled()
    // Tháng 8 chỉ có khoản thu khác, không có bản ghi lương — không thành 1 tháng cũ còn lệch.
    expect(screen.queryByRole("button", { name: "Tất toán tháng 8, 2026" })).not.toBeInTheDocument()
  })

  it("counts a past month's other income in its leftover", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [{ name: "Quỹ A", amount: 100_000, target: 500_000 }] })
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-08", amount: 1_000_000 }],
      expenses: [{ id: 1, dayKey: "2026-08-20", amount: 850_000, tag: null }],
      incomes: [{ id: 1, dayKey: "2026-08-28", amount: 400_000, source: "interest" }],
    })

    render(<BudgetView />)
    fireEvent.click(await screen.findByRole("button", { name: "Tất toán tháng 8, 2026" }))

    const modal = screen.getByRole("dialog")
    expect(within(modal).getByLabelText("Số tiền", { exact: false })).toHaveValue("550.000")
  })

  it("still asks for this month's salary when only other income was recorded", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      incomes: [{ id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus" }],
    })

    render(<BudgetView />)

    expect(await screen.findByText(/Chưa nhập lương tháng này/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Tất toán tháng" })).toBeDisabled()
    expect(screen.queryByText(/Bạn đang dư/)).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/budget-calculations.test.ts src/features/budget/__tests__/components/budget-view.test.tsx`
Expected: FAIL — 22 test: 14 test cũ có gọi `remainingToSettle`/`unsettledPastMonths` (hàm cũ nhận `[]` làm tháng nên không thấy lương/khoản chi nào); 6 test mới của `"thu nhập ngoài lương"` (`otherIncomeForMonth is not a function`, `INCOME_SOURCES` là `undefined`…); 2 test mới của `BudgetView` (thẻ Tất toán ghi "Bạn đang thiếu 200.000 ₫" thay vì "dư 300.000 ₫"; ô số tiền tất toán tháng 8 là `150.000` thay vì `550.000`). Test `"still asks for this month's salary when only other income was recorded"` xanh ngay — nó khoá hành vi Q3-A cho các task sau.

- [ ] **Step 3: Sửa code**

(a) `src/lib/budget/budget-calculations.ts` — import:

```ts
import type { Expense, MonthlySalary, Settlement } from "@/lib/budget/types"
```
→
```ts
import type { Expense, Income, MonthlySalary, Settlement } from "@/lib/budget/types"
```

Khối khoản thu ngay sau `hasSalaryRecord`:

```ts
function hasSalaryRecord(salaries: MonthlySalary[], month: string): boolean {
  return salaries.some((s) => s.month === month)
}
```
→
```ts
function hasSalaryRecord(salaries: MonthlySalary[], month: string): boolean {
  return salaries.some((s) => s.month === month)
}

// Nhãn và emoji của từng nguồn thu ngoài lương: Income chỉ lưu key, chỗ hiển thị tra bảng này. Thứ tự key là thứ tự
// các nút chọn nguồn ở thẻ "Thu nhập khác tháng này".
const INCOME_SOURCES: Record<Income["source"], { label: string; emoji: string }> = {
  bonus: { label: "Thưởng", emoji: "🎉" },
  "side-job": { label: "Làm thêm", emoji: "💼" },
  interest: { label: "Lãi/cổ tức", emoji: "📈" },
  gift: { label: "Được cho/tặng", emoji: "🎁" },
  other: { label: "Khác", emoji: "💰" },
}

// Tổng các khoản thu ngoài lương (thưởng, làm thêm…) ghi trong `month`.
function otherIncomeForMonth(incomes: Income[], month: string): number {
  return incomes.filter((i) => monthKeyFromDayKey(i.dayKey) === month).reduce((sum, i) => sum + i.amount, 0)
}

// Thu nhập của tháng = lương + khoản thu ngoài lương — mốc để tính dư/thiếu và tất toán. Tháng có được tất toán hay
// không vẫn theo bản ghi lương (hasSalaryRecord): khoản thu khác không thay được việc nhập lương.
function incomeForMonth(salaries: MonthlySalary[], incomes: Income[], month: string): number {
  return salaryForMonth(salaries, month) + otherIncomeForMonth(incomes, month)
}

// Như sameExpense, cho hộp xác nhận xoá khoản thu: cùng id mà khác nội dung là khoản khác (id được dùng lại sau khi
// xoá khoản có id lớn nhất) hoặc đã đổi ở nơi khác.
function sameIncome(a: Income, b: Income): boolean {
  return a.id === b.id && a.dayKey === b.dayKey && a.amount === b.amount && a.source === b.source && a.note === b.note
}
```

`remainingToSettle`:

```ts
// Luôn tính lại từ dữ liệu gốc (không cache) — đúng với mọi số lần chốt (0, 1, hoặc nhiều lần
// từng phần) mà không cần khoá tháng hay theo dõi trạng thái riêng.
function remainingToSettle(
  salaries: MonthlySalary[],
  expenses: Expense[],
  settlements: Settlement[],
  month: string
): number {
  const net = salaryForMonth(salaries, month) - totalExpensesForMonth(expenses, month)
  return net - signedSettledForMonth(settlements, month)
}
```
→
```ts
// Luôn tính lại từ dữ liệu gốc (không cache) — đúng với mọi số lần chốt (0, 1, hoặc nhiều lần
// từng phần) mà không cần khoá tháng hay theo dõi trạng thái riêng. Phần thu gồm cả khoản thu ngoài lương
// (incomeForMonth): thưởng, làm thêm… cũng là tiền của tháng phải chốt.
function remainingToSettle(
  salaries: MonthlySalary[],
  expenses: Expense[],
  settlements: Settlement[],
  incomes: Income[],
  month: string
): number {
  const net = incomeForMonth(salaries, incomes, month) - totalExpensesForMonth(expenses, month)
  return net - signedSettledForMonth(settlements, month)
}
```

`unsettledPastMonths` (comment, chữ ký, lời gọi bên trong):

```ts
// Mọi tháng đã qua CÓ bản ghi lương (kể cả 0 đ) mà còn dư/thiếu ≠ 0, mới nhất trước. Không giới hạn khoảng
// cách: tháng cũ nằm lại đến khi tất toán xong (thay "Quyết định 1" của plan 2026-09-29-fix-2-budget, vốn
// chỉ nhắc tháng liền trước). Tháng hiện tại và tương lai không vào danh sách; tháng không có bản ghi lương
// cũng không, dù có khoản chi — chưa nhập lương thì chưa có gì để chốt. Mỗi tháng chỉ 1 dòng dù lương bị
// ghi trùng (bản đầu thắng, như salaryForMonth), và key không đúng dạng YYYY-MM (dữ liệu import hỏng) bị bỏ.
// Khoản chi luôn ghi vào hôm nay nên tháng đã qua chỉ còn đổi được qua tất toán — phần lệch phát sinh
// sát lúc sang tháng (ghi thêm khoản chi sau khi đã tất toán, hay quên tất toán trước nửa đêm) chỉ
// còn đường này để nạp/rút. Tính lại từ dữ liệu gốc như remainingToSettle, không lưu trạng thái gì.
function unsettledPastMonths(
  salaries: MonthlySalary[],
  expenses: Expense[],
  settlements: Settlement[],
  currentMonth: string
): UnsettledMonth[] {
  // YYYY-MM đệm số 0 nên so chuỗi cũng là so thời gian — nhưng chỉ khi key đúng dạng, vì vậy lọc dạng trước.
  const months = [...new Set(salaries.map((s) => s.month))].filter((month) => isMonthKey(month) && month < currentMonth)
  return months
    .sort((a, b) => (a < b ? 1 : -1))
    .map((month) => ({ month, remaining: remainingToSettle(salaries, expenses, settlements, month) }))
```
→
```ts
// Mọi tháng đã qua CÓ bản ghi lương (kể cả 0 đ) mà còn dư/thiếu ≠ 0, mới nhất trước. Không giới hạn khoảng
// cách: tháng cũ nằm lại đến khi tất toán xong (thay "Quyết định 1" của plan 2026-09-29-fix-2-budget, vốn
// chỉ nhắc tháng liền trước). Tháng hiện tại và tương lai không vào danh sách; tháng không có bản ghi lương
// cũng không, dù có khoản chi hay khoản thu ngoài lương — chưa nhập lương thì chưa có gì để chốt; khoản thu
// khác chỉ cộng vào số dư/thiếu của tháng đã có lương. Mỗi tháng chỉ 1 dòng dù lương bị ghi trùng (bản đầu
// thắng, như salaryForMonth), và key không đúng dạng YYYY-MM (dữ liệu import hỏng) bị bỏ.
// Khoản chi và khoản thu luôn ghi vào hôm nay nên tháng đã qua chỉ còn đổi được qua tất toán — phần lệch phát
// sinh sát lúc sang tháng (ghi thêm khoản chi sau khi đã tất toán, hay quên tất toán trước nửa đêm) chỉ
// còn đường này để nạp/rút. Tính lại từ dữ liệu gốc như remainingToSettle, không lưu trạng thái gì.
function unsettledPastMonths(
  salaries: MonthlySalary[],
  expenses: Expense[],
  settlements: Settlement[],
  incomes: Income[],
  currentMonth: string
): UnsettledMonth[] {
  // YYYY-MM đệm số 0 nên so chuỗi cũng là so thời gian — nhưng chỉ khi key đúng dạng, vì vậy lọc dạng trước.
  const months = [...new Set(salaries.map((s) => s.month))].filter((month) => isMonthKey(month) && month < currentMonth)
  return months
    .sort((a, b) => (a < b ? 1 : -1))
    .map((month) => ({ month, remaining: remainingToSettle(salaries, expenses, settlements, incomes, month) }))
```

Export:

```ts
  hasSalaryRecord,
  signedSettledForMonth,
```
→
```ts
  hasSalaryRecord,
  INCOME_SOURCES,
  otherIncomeForMonth,
  incomeForMonth,
  sameIncome,
  signedSettledForMonth,
```

(b) `src/features/budget/components/budget-view.tsx` — lấy `incomes` từ hook và truyền cho 3 lời gọi:

```tsx
    expenses,
    settlements,
    hydrated,
```
→
```tsx
    expenses,
    settlements,
    incomes,
    hydrated,
```

```tsx
  const remaining = remainingToSettle(salaries, expenses, settlements, currentMonth)
```
→
```tsx
  const remaining = remainingToSettle(salaries, expenses, settlements, incomes, currentMonth)
```

```tsx
  const pastUnsettled = unsettledPastMonths(salaries, expenses, settlements, currentMonth)
```
→
```tsx
  const pastUnsettled = unsettledPastMonths(salaries, expenses, settlements, incomes, currentMonth)
```

```tsx
  const settleRemaining = remainingToSettle(salaries, expenses, settlements, settleTarget)
```
→
```tsx
  const settleRemaining = remainingToSettle(salaries, expenses, settlements, incomes, settleTarget)
```

Comment trên `const settleDisabled` (ghi lại Q3-A ngay chỗ quyết định khoá nút):

```tsx
  // Khoá nút khi không còn gì để tất toán, hoặc khi tháng này chưa có bản ghi lương: salary mặc định 0 nên
  // "Bạn đang thiếu" sẽ đúng bằng cả số đã chi, và tất toán sẽ rút từ quỹ cả tháng chi tiêu.
```
→
```tsx
  // Khoá nút khi không còn gì để tất toán, hoặc khi tháng này chưa có bản ghi lương: salary mặc định 0 nên
  // "Bạn đang thiếu" sẽ đúng bằng cả số đã chi, và tất toán sẽ rút từ quỹ cả tháng chi tiêu. Khoản thu ngoài
  // lương không mở khoá nút — tháng vẫn phải có bản ghi lương (kể cả 0 đ), như danh sách tháng cũ còn lệch.
```

(c) `src/features/overview/components/overview-view.tsx`:

```tsx
  const { salaries, expenses, settlements } = useBudget()
```
→
```tsx
  const { salaries, expenses, settlements, incomes } = useBudget()
```

```tsx
  const monthRemaining = remainingToSettle(salaries, expenses, settlements, currentMonth)
```
→
```tsx
  const monthRemaining = remainingToSettle(salaries, expenses, settlements, incomes, currentMonth)
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget src/features/budget src/features/overview`
Expected: PASS.

Rà nơi gọi: `grep -rnE "(remainingToSettle|unsettledPastMonths)\(" src --include=*.ts --include=*.tsx | grep -v __tests__ | grep -v incomes` — Expected: chỉ còn 2 dòng khai báo `function remainingToSettle(` và `function unsettledPastMonths(` trong `budget-calculations.ts`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/budget-calculations.ts src/features/budget/components/budget-view.tsx src/features/overview/components/overview-view.tsx src/lib/__tests__/budget/budget-calculations.test.ts src/features/budget/__tests__/components/budget-view.test.tsx
git commit -m "feat: count other income in what is left to settle"
```

---

### Task 3: `addIncome` / `removeIncome` trong `useBudget`

**Files:**
- Modify: `src/lib/budget/use-budget.ts`
- Test: `src/lib/__tests__/budget/use-budget.test.ts`

**Interfaces:**
```ts
addIncome: (input: { dayKey: string; amount: number; source: IncomeSource; note?: string }) => boolean
removeIncome: (opened: Income) => boolean
```

- [ ] **Step 1: Viết test thất bại**

`src/lib/__tests__/budget/use-budget.test.ts` — trong describe `"useBudget — khoản thu ngoài lương"` (Task 1 đã thêm ở cuối file), thêm helper `run` như describe `"useBudget — sửa/xoá khoản chi đã đổi ở nơi khác"`:

```ts
  const SIDE_JOB: Income = { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" }
```
→
```ts
  const SIDE_JOB: Income = { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" }

  function run<T>(fn: () => T): T {
    let out: T | undefined
    act(() => {
      out = fn()
    })
    return out as T
  }
```

Thêm các test vào cuối describe đó (cuối file):

```ts
    expect(result.current.incomes).toEqual([SIDE_JOB, BONUS])
  })
})
```
→
```ts
    expect(result.current.incomes).toEqual([SIDE_JOB, BONUS])
  })

  it("addIncome puts the new income first with a fresh id, keeping what another tab saved and leaving funds alone", async () => {
    setStoredFinance({ ...DEFAULT_FINANCE_STATE, savings: [{ name: "Quỹ A", amount: 100_000, target: 0 }] })
    const result = await renderBudget()
    // Ghi thẳng, KHÔNG bắn sự kiện — khoảng hở trước khi hook kịp đọc lại.
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        salaries: [{ month: "2026-09", amount: 20_000_000 }],
        incomes: [BONUS],
      })
    )

    const ok = run(() => result.current.addIncome({ dayKey: "2026-09-12", amount: 500_000, source: "side-job" }))

    expect(ok).toBe(true)
    expect(getStoredBudget().incomes).toEqual([SIDE_JOB, BONUS])
    expect(getStoredBudget().salaries).toEqual([{ month: "2026-09", amount: 20_000_000 }])
    expect(result.current.incomes).toEqual([SIDE_JOB, BONUS])
    expect(getStoredFinance().savings).toEqual([{ name: "Quỹ A", amount: 100_000, target: 0 }])
    expect(toast.success).toHaveBeenCalledWith("Đã ghi khoản thu")
  })

  it("addIncome reports false and keeps the list when storage is full", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [BONUS] })
    const result = await renderBudget()
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    const ok = run(() => result.current.addIncome({ dayKey: "2026-09-12", amount: 500_000, source: "side-job" }))
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().incomes).toEqual([BONUS])
    expect(result.current.incomes).toEqual([BONUS])
    expect(toast.error).toHaveBeenCalledWith("Không thể ghi khoản thu. Vui lòng thử lại.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("removeIncome deletes the income the user opened", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [SIDE_JOB, BONUS] })
    const result = await renderBudget()

    expect(run(() => result.current.removeIncome(SIDE_JOB))).toBe(true)

    expect(getStoredBudget().incomes).toEqual([BONUS])
    expect(result.current.incomes).toEqual([BONUS])
    expect(toast.success).toHaveBeenCalledWith("Đã xoá khoản thu")
  })

  it("says the income is gone instead of reporting success when another tab deleted it", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [SIDE_JOB, BONUS] })
    const result = await renderBudget()
    // Ghi thẳng, KHÔNG bắn sự kiện — hộp xác nhận ở tab này vẫn đang mở trên SIDE_JOB.
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify({ ...DEFAULT_BUDGET_STATE, incomes: [BONUS] }))

    expect(run(() => result.current.removeIncome(SIDE_JOB))).toBe(false)

    expect(getStoredBudget().incomes).toEqual([BONUS])
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy khoản thu này nữa.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("refuses to delete when the id now belongs to another income", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [SIDE_JOB, BONUS] })
    const result = await renderBudget()
    // Tab khác xoá SIDE_JOB rồi ghi 1 khoản mới: nextId = id lớn nhất + 1 nên khoản mới lấy lại id 2.
    const reused: Income = { id: 2, dayKey: "2026-09-14", amount: 3_000_000, source: "gift" }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...DEFAULT_BUDGET_STATE, incomes: [reused, BONUS] })
    )

    expect(run(() => result.current.removeIncome(SIDE_JOB))).toBe(false)

    expect(getStoredBudget().incomes).toEqual([reused, BONUS])
    expect(toast.error).toHaveBeenCalledWith("Khoản thu này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("removeIncome reports false and keeps the income when storage is full", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, incomes: [SIDE_JOB, BONUS] })
    const result = await renderBudget()
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    const ok = run(() => result.current.removeIncome(SIDE_JOB))
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().incomes).toEqual([SIDE_JOB, BONUS])
    expect(result.current.incomes).toEqual([SIDE_JOB, BONUS])
    expect(toast.error).toHaveBeenCalledWith("Không thể xoá khoản thu. Vui lòng thử lại.")
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/use-budget.test.ts`
Expected: FAIL — 6 test mới: `TypeError: result.current.addIncome is not a function` / `result.current.removeIncome is not a function`. Test cũ vẫn xanh.

- [ ] **Step 3: Sửa code**

`src/lib/budget/use-budget.ts` — import:

```ts
import { sameExpense } from "@/lib/budget/budget-calculations"
```
→
```ts
import { sameExpense, sameIncome } from "@/lib/budget/budget-calculations"
```

```ts
import type { ActiveCardLink, CardLink, Expense, Settlement, SettlementDirection } from "@/lib/budget/types"
```
→
```ts
import type {
  ActiveCardLink,
  CardLink,
  Expense,
  Income,
  IncomeSource,
  Settlement,
  SettlementDirection,
} from "@/lib/budget/types"
```

2 callback ngay sau `confirmSettlement` (trước `  return {`). Input khai báo tại chỗ, không thêm `interface` cấp module:

```ts
      toast.success(`Đã tất toán ${formatMonthKey(month).toLowerCase()}`)
      return true
    },
    [persist, hidden]
  )
```
→
```ts
      toast.success(`Đã tất toán ${formatMonthKey(month).toLowerCase()}`)
      return true
    },
    [persist, hidden]
  )

  // Khoản thu ngoài lương chỉ ghi vào budget-data, không đụng quỹ hay thẻ nào: tiền thu làm tháng dư thêm và tới quỹ
  // qua tất toán. Trả true khi đã ghi — thẻ "Thu nhập khác tháng này" chỉ xoá ô nhập khi true.
  const addIncome = useCallback(
    (input: { dayKey: string; amount: number; source: IncomeSource; note?: string }): boolean => {
      const current = getStoredBudget()
      try {
        const income: Income = { ...input, id: nextId(current.incomes) }
        persist({ ...current, incomes: [income, ...current.incomes] })
      } catch {
        toast.error("Không thể ghi khoản thu. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã ghi khoản thu")
      return true
    },
    [persist]
  )

  // Hộp xác nhận xoá gửi lên đúng khoản thu người dùng đã mở; trong lúc hộp mở, tab khác có thể đã xoá nó (rồi 1 khoản
  // mới lấy lại đúng id). Tra theo id rồi so cả nội dung như findOpenedExpense: lệch là từ chối, không xoá nhầm.
  const removeIncome = useCallback(
    (opened: Income): boolean => {
      const current = getStoredBudget()
      const original = current.incomes.find((i) => i.id === opened.id)
      if (!original) {
        toast.error("Không tìm thấy khoản thu này nữa.")
        return false
      }
      if (!sameIncome(original, opened)) {
        toast.error("Khoản thu này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
        return false
      }
      try {
        persist({ ...current, incomes: current.incomes.filter((i) => i.id !== original.id) })
      } catch {
        toast.error("Không thể xoá khoản thu. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã xoá khoản thu")
      return true
    },
    [persist]
  )
```

Khối `return` (Plan 8/9 neo nguyên văn vào khối này — chép đúng, không đổi thứ tự):

```ts
    confirmSettlement,
    replaceBudget: persist,
```
→
```ts
    confirmSettlement,
    addIncome,
    removeIncome,
    replaceBudget: persist,
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget/use-budget.test.ts src/features/budget`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/use-budget.ts src/lib/__tests__/budget/use-budget.test.ts
git commit -m "feat: add and remove other income from useBudget"
```

---

### Task 4: Thẻ "Thu nhập khác tháng này" (`IncomeCard`)

**Files:**
- Create: `src/features/budget/components/income-card.tsx`
- Test: `src/features/budget/__tests__/components/income-card.test.tsx` (mới)

**Interfaces:**
```ts
interface IncomeCardProps {
  incomes: Income[] // khoản thu của tháng này, nơi gọi đã lọc
  onAdd: (input: { amount: number; source: IncomeSource; note?: string }) => boolean
  onRemove: (income: Income) => void
}
```

Bố cục: ô Số tiền → hàng nút chọn nguồn (`role="group"` tên "Nguồn thu", mỗi nút `aria-pressed`, emoji `aria-hidden` nên tên nút đúng bằng nhãn nguồn; bấm lại nút đang chọn là bỏ chọn) → ô Ghi chú → nút "Ghi khoản thu" (khoá tới khi có số tiền > 0, không vượt trần và đã chọn nguồn). Dưới đó: danh sách khoản thu mới nhất trước (ngày giảm dần, cùng ngày thì id giảm dần) — huy hiệu emoji (ẩn khi Card hẹp hơn `@xs`, như khối "Chốt sổ"), nhãn nguồn, "ngày · ghi chú", số tiền `+ …` màu `var(--ob-color-income)`, nút Xoá mở `AlertDialog`; rồi dòng "Tổng thu khác". Chưa có khoản nào thì 1 câu nhắc.

- [ ] **Step 1: Viết test thất bại**

Tạo `src/features/budget/__tests__/components/income-card.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { formatMoney } from "@/lib/format"
import type { Income } from "@/lib/budget/types"
import { IncomeCard } from "../../components/income-card"

const BONUS: Income = { id: 1, dayKey: "2026-09-05", amount: 2_000_000, source: "bonus", note: "Thưởng quý" }
const SIDE_JOB: Income = { id: 2, dayKey: "2026-09-12", amount: 500_000, source: "side-job" }
const INTEREST: Income = { id: 3, dayKey: "2026-09-05", amount: 120_000, source: "interest" }

const amountField = () => screen.getByLabelText("Số tiền", { exact: false })
const noteField = () => screen.getByLabelText("Ghi chú", { exact: false })
const submit = () => screen.getByRole("button", { name: "Ghi khoản thu" })
const sourceGroup = () => screen.getByRole("group", { name: "Nguồn thu" })
const sourceChip = (name: string) => within(sourceGroup()).getByRole("button", { name })

describe("IncomeCard", () => {
  beforeEach(() => window.localStorage.clear())

  it("shows the card title and a short hint while nothing was received this month", () => {
    render(<IncomeCard incomes={[]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    expect(screen.getByText("Thu nhập khác tháng này")).toBeInTheDocument()
    expect(screen.getByText("Chưa có khoản thu nào ngoài lương trong tháng này.")).toBeInTheDocument()
    expect(screen.queryByText("Tổng thu khác")).not.toBeInTheDocument()
  })

  it("offers the five sources in order, none picked at first", () => {
    render(<IncomeCard incomes={[]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    const chips = within(sourceGroup()).getAllByRole("button")
    expect(chips.map((chip) => chip.textContent)).toEqual([
      "🎉Thưởng",
      "💼Làm thêm",
      "📈Lãi/cổ tức",
      "🎁Được cho/tặng",
      "💰Khác",
    ])
    for (const chip of chips) expect(chip).toHaveAttribute("aria-pressed", "false")
    // Emoji chỉ để nhìn: tên nút là đúng nhãn nguồn.
    expect(sourceChip("Thưởng")).toBe(chips[0])
  })

  it("keeps Ghi khoản thu locked until both an amount and a source are chosen", () => {
    render(<IncomeCard incomes={[]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    expect(submit()).toBeDisabled()
    fireEvent.change(amountField(), { target: { value: "500000" } })
    expect(submit()).toBeDisabled()
    fireEvent.click(sourceChip("Làm thêm"))
    expect(sourceChip("Làm thêm")).toHaveAttribute("aria-pressed", "true")
    expect(submit()).not.toBeDisabled()

    // Bấm lại nguồn đang chọn là bỏ chọn — nút ghi khoá lại.
    fireEvent.click(sourceChip("Làm thêm"))
    expect(sourceChip("Làm thêm")).toHaveAttribute("aria-pressed", "false")
    expect(submit()).toBeDisabled()
  })

  it("sends the amount, source and trimmed note, and clears the form only once saved", () => {
    const onAdd = vi.fn(() => false)
    render(<IncomeCard incomes={[]} onAdd={onAdd} onRemove={vi.fn()} />)

    fireEvent.change(amountField(), { target: { value: "2000000" } })
    fireEvent.click(sourceChip("Thưởng"))
    fireEvent.change(noteField(), { target: { value: "  Thưởng quý  " } })
    fireEvent.click(submit())

    expect(onAdd).toHaveBeenCalledWith({ amount: 2_000_000, source: "bonus", note: "Thưởng quý" })
    // Chưa ghi được (vd. bộ nhớ đầy): giữ nguyên ô nhập để bấm lại.
    expect(amountField()).toHaveValue("2.000.000")
    expect(sourceChip("Thưởng")).toHaveAttribute("aria-pressed", "true")
    expect(noteField()).toHaveValue("  Thưởng quý  ")

    onAdd.mockReturnValue(true)
    fireEvent.click(submit())

    expect(amountField()).toHaveValue("")
    expect(sourceChip("Thưởng")).toHaveAttribute("aria-pressed", "false")
    expect(noteField()).toHaveValue("")
  })

  it("sends no note when the note is left blank", () => {
    const onAdd = vi.fn(() => true)
    render(<IncomeCard incomes={[]} onAdd={onAdd} onRemove={vi.fn()} />)

    fireEvent.change(amountField(), { target: { value: "120000" } })
    fireEvent.click(sourceChip("Lãi/cổ tức"))
    fireEvent.change(noteField(), { target: { value: "   " } })
    fireEvent.click(submit())

    expect(onAdd).toHaveBeenCalledWith({ amount: 120_000, source: "interest", note: undefined })
  })

  it("blocks an amount above 999.999.999.999 đ", () => {
    render(<IncomeCard incomes={[]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    fireEvent.change(amountField(), { target: { value: "1000000000000" } })
    fireEvent.click(sourceChip("Khác"))

    expect(screen.getByText("Tối đa 999.999.999.999 đ")).toBeInTheDocument()
    expect(submit()).toBeDisabled()
  })

  it("lists the incomes newest first with source, day, note and a green plus amount, then their total", () => {
    render(<IncomeCard incomes={[BONUS, SIDE_JOB, INTEREST]} onAdd={vi.fn()} onRemove={vi.fn()} />)

    const rows = screen.getAllByTestId("income-row")
    // 12/09 trước; 2 khoản cùng 05/09 thì khoản ghi sau (id lớn hơn) trước.
    expect(rows.map((row) => row.querySelector("[data-income-source]")?.textContent)).toEqual([
      "Làm thêm",
      "Lãi/cổ tức",
      "Thưởng",
    ])
    expect(within(rows[0]).getByText("12/09")).toBeInTheDocument()
    expect(within(rows[2]).getByText("05/09 · Thưởng quý")).toBeInTheDocument()
    expect(within(rows[0]).getByText(`+ ${formatMoney(500_000)}`)).toHaveStyle({ color: "var(--ob-color-income)" })
    expect(screen.getByText("Tổng thu khác")).toBeInTheDocument()
    expect(screen.getByText(formatMoney(2_620_000))).toHaveStyle({ color: "var(--ob-color-income)" })
    expect(screen.queryByText(/Chưa có khoản thu nào/)).not.toBeInTheDocument()
  })

  it("asks for confirmation, naming the source, amount and day, before removing an income", () => {
    const onRemove = vi.fn()
    render(<IncomeCard incomes={[BONUS, SIDE_JOB]} onAdd={vi.fn()} onRemove={onRemove} />)

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản thu Thưởng" }))

    const dialog = screen.getByRole("alertdialog")
    expect(within(dialog).getByText("Xoá khoản thu?")).toBeInTheDocument()
    expect(within(dialog).getByText("Thưởng", { selector: "strong" })).toBeInTheDocument()
    expect(dialog).toHaveTextContent(formatMoney(2_000_000))
    expect(dialog).toHaveTextContent("05/09")
    expect(onRemove).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá" }))

    expect(onRemove).toHaveBeenCalledWith(BONUS)
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("keeps the income when the confirmation is cancelled", () => {
    const onRemove = vi.fn()
    render(<IncomeCard incomes={[BONUS]} onAdd={vi.fn()} onRemove={onRemove} />)

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản thu Thưởng" }))
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Huỷ" }))

    expect(onRemove).not.toHaveBeenCalled()
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("closes the confirmation when the income changed elsewhere, even if its id came back", async () => {
    const onRemove = vi.fn()
    const { rerender } = render(<IncomeCard incomes={[BONUS, SIDE_JOB]} onAdd={vi.fn()} onRemove={onRemove} />)
    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản thu Làm thêm" }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()

    // Tab khác xoá khoản làm thêm rồi ghi 1 khoản mới lấy lại id 2.
    const reused: Income = { id: 2, dayKey: "2026-09-14", amount: 3_000_000, source: "gift" }
    rerender(<IncomeCard incomes={[BONUS, reused]} onAdd={vi.fn()} onRemove={onRemove} />)

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(onRemove).not.toHaveBeenCalled()
  })

  it("masks every amount, in the list and in the confirmation, while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <IncomeCard incomes={[BONUS]} onAdd={vi.fn()} onRemove={vi.fn()} />
      </MoneyVisibilityProvider>
    )
    await waitFor(() => expect(screen.queryByText(/2\.000\.000/)).not.toBeInTheDocument())
    expect(screen.getByText("+ •••••••• ₫")).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản thu Thưởng" }))

    const dialog = screen.getByRole("alertdialog")
    expect(dialog).toHaveTextContent("•••••••• ₫")
    expect(dialog).not.toHaveTextContent("2.000.000")
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/income-card.test.tsx`
Expected: FAIL — `Failed to resolve import "../../components/income-card"` (file chưa có).

- [ ] **Step 3: Sửa code**

Tạo `src/features/budget/components/income-card.tsx`:

```tsx
"use client"

import { useState } from "react"
import { Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Field } from "@/components/ui/field"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { formatMoney } from "@/lib/format"
import { formatShortDayKey } from "@/lib/date"
import { signedMoney } from "@/lib/finance/finance-calculations"
import { cn } from "@/lib/utils"
import {
  BUDGET_AMOUNT_LIMIT_HINT,
  exceedsBudgetAmountLimit,
  INCOME_SOURCES,
  sameIncome,
} from "@/lib/budget/budget-calculations"
import type { Income, IncomeSource } from "@/lib/budget/types"

// Thứ tự nút chọn nguồn = thứ tự key trong INCOME_SOURCES.
const SOURCES = Object.keys(INCOME_SOURCES) as IncomeSource[]

interface IncomeCardProps {
  // Các khoản thu ngoài lương của tháng này (nơi gọi đã lọc theo tháng); thẻ tự xếp mới nhất trước.
  incomes: Income[]
  // Trả true khi khoản thu đã được ghi; chỉ khi đó thẻ mới xoá ô nhập.
  onAdd: (input: { amount: number; source: IncomeSource; note?: string }) => boolean
  // Nhận đúng khoản thu đang hiện trong hộp xác nhận — hook so với bản đang lưu trước khi xoá.
  onRemove: (income: Income) => void
}

function IncomeCard({ incomes, onAdd, onRemove }: IncomeCardProps) {
  const { hidden } = useMoneyVisibility()
  const [amount, setAmount] = useState("")
  // Chưa chọn nguồn thì chưa ghi được: không đoán thay người dùng khoản tiền này từ đâu ra.
  const [source, setSource] = useState<IncomeSource | null>(null)
  const [note, setNote] = useState("")
  // Như danh sách khoản chi: thùng rác chỉ mở hộp xác nhận, giữ bản chụp khoản thu lúc bấm; khoản đó không còn y
  // nguyên trong danh sách (tab khác vừa xoá, hay 1 khoản mới lấy lại id) thì hộp tự đóng.
  const [deletingSnapshot, setDeletingSnapshot] = useState<Income | null>(null)
  const deleting = deletingSnapshot && incomes.some((i) => sameIncome(i, deletingSnapshot)) ? deletingSnapshot : null

  const tooLarge = exceedsBudgetAmountLimit(amount)
  const amountNumber = Number(amount) || 0
  // Mới nhất trước: ngày giảm dần, cùng ngày thì khoản ghi sau (id lớn hơn) trước.
  const sorted = [...incomes].sort((a, b) => b.dayKey.localeCompare(a.dayKey) || b.id - a.id)
  const total = incomes.reduce((sum, i) => sum + i.amount, 0)

  function handleSubmit() {
    if (source === null) return
    const saved = onAdd({ amount: amountNumber, source, note: note.trim() || undefined })
    if (!saved) return
    setAmount("")
    setSource(null)
    setNote("")
  }

  return (
    <Card label="Thu nhập khác tháng này" className="min-w-0">
      <Field
        label="Số tiền"
        numeric
        group
        suffix="đ"
        placeholder="0"
        masked={hidden}
        invalid={tooLarge}
        hint={tooLarge ? BUDGET_AMOUNT_LIMIT_HINT : undefined}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
      />
      <div role="group" aria-label="Nguồn thu" className="mt-3 flex flex-wrap gap-2">
        {SOURCES.map((key) => {
          const active = key === source
          const { label, emoji } = INCOME_SOURCES[key]
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setSource(active ? null : key)}
              className={cn(
                "inline-flex min-h-[var(--ob-hit-min)] items-center gap-[9px] rounded-[var(--ob-radius-pill)] border-[1.5px] px-[15px] py-[9px] text-[13px] font-semibold",
                active
                  ? "border-[var(--ob-color-action)] bg-[var(--ob-color-action-soft)] text-[var(--ob-color-action-strong)]"
                  : "border-[var(--ob-color-border)] text-[var(--ob-color-text-muted)]"
              )}
            >
              {/* Emoji chỉ để nhìn — tên nút là đúng nhãn nguồn. */}
              <span aria-hidden="true" className="text-base leading-none">
                {emoji}
              </span>
              {label}
            </button>
          )
        })}
      </div>
      <Field
        className="mt-3"
        label="Ghi chú"
        placeholder="Ghi chú khoản thu"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="mt-4">
        <Button
          variant="primary"
          size="sm"
          type="button"
          disabled={!amountNumber || tooLarge || source === null}
          onClick={handleSubmit}
        >
          Ghi khoản thu
        </Button>
      </div>

      {sorted.length ? (
        <div className="mt-5 border-t border-[var(--ob-color-border)]">
          {sorted.map((income) => {
            const { label, emoji } = INCOME_SOURCES[income.source]
            const day = formatShortDayKey(income.dayKey)
            return (
              <div
                key={income.id}
                data-testid="income-row"
                className="flex items-center gap-3 border-b border-[var(--ob-color-border)] py-[10px]"
              >
                {/* Card hẹp (điện thoại) thì bỏ huy hiệu emoji để cột chữ không bị ép — như khối Chốt sổ. */}
                <span
                  aria-hidden="true"
                  className="hidden size-9 flex-none items-center justify-center rounded-full bg-[var(--ob-color-income-soft)] text-[19px] leading-none @xs:flex"
                >
                  {emoji}
                </span>
                {/* Nhãn và số tiền chung 1 cột tự xuống dòng như danh sách khoản chi: hàng hẹp thì số tiền xuống dưới
                    nhãn, căn phải, thay vì đẩy nút Xoá ra khỏi hàng. */}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
                  <div className="min-w-0 flex-[1_1_8rem]">
                    <div data-income-source={income.source} className="text-sm font-bold">
                      {label}
                    </div>
                    <div className="mt-0.5 text-[12.5px] text-[var(--ob-color-text-subtle)] wrap-anywhere">
                      {income.note ? `${day} · ${income.note}` : day}
                    </div>
                  </div>
                  <div
                    className="ml-auto min-w-0 text-right wrap-anywhere [font-family:var(--ob-font-num)] text-sm font-bold"
                    style={{ color: "var(--ob-color-income)" }}
                  >
                    {signedMoney(income.amount, hidden)}
                  </div>
                </div>
                <ActionTooltip label="Xoá">
                  <button
                    type="button"
                    aria-label={`Xoá khoản thu ${label}`}
                    onClick={() => setDeletingSnapshot(income)}
                    className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)]"
                  >
                    <Trash2 size={17} />
                  </button>
                </ActionTooltip>
              </div>
            )
          })}
          <div className="flex flex-wrap items-center justify-between gap-x-3 pt-[10px] text-sm">
            <span className="font-semibold">Tổng thu khác</span>
            <span
              className="ml-auto [font-family:var(--ob-font-num)] font-bold wrap-anywhere"
              style={{ color: "var(--ob-color-income)" }}
            >
              {formatMoney(total, hidden)}
            </span>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-[13.5px] text-[var(--ob-color-text-subtle)]">
          Chưa có khoản thu nào ngoài lương trong tháng này.
        </p>
      )}

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeletingSnapshot(null)}
        title="Xoá khoản thu?"
        description={
          deleting ? (
            <>
              Xoá khoản thu &quot;<strong>{INCOME_SOURCES[deleting.source].label}</strong>&quot;{" "}
              {formatMoney(deleting.amount, hidden)} ({formatShortDayKey(deleting.dayKey)}) sẽ không thể hoàn tác.
            </>
          ) : null
        }
        confirmLabel="Xoá"
        destructive
        onConfirm={() => {
          if (deleting) onRemove(deleting)
        }}
      />
    </Card>
  )
}

export { IncomeCard }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/components/income-card.test.tsx`
Expected: PASS (11 test).

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/income-card.tsx src/features/budget/__tests__/components/income-card.test.tsx
git commit -m "feat: add the other income card"
```

---

### Task 5: Ghép thẻ vào trang Chi tiêu, dòng tóm tắt tính cả thu khác

**Files:**
- Modify: `src/features/budget/components/budget-view.tsx`
- Test: `src/features/budget/__tests__/components/budget-view.test.tsx`

**Interfaces:** không đổi kiểu công khai. Dòng dưới `<h1>`: tháng này không có khoản thu khác (`otherIncome === 0`) → giữ nguyên văn "Lương X · đã chi Y tháng này"; có → "Thu nhập X · đã chi Y tháng này" với X = lương + thu khác, số đã chi đỏ khi vượt X.

- [ ] **Step 1: Viết test thất bại**

`src/features/budget/__tests__/components/budget-view.test.tsx` — thêm vào cuối describe `"BudgetView — thu nhập ngoài lương"` (Task 2 đã thêm ở cuối file):

```tsx
    expect(screen.getByRole("button", { name: "Tất toán tháng" })).toBeDisabled()
    expect(screen.queryByText(/Bạn đang dư/)).not.toBeInTheDocument()
  })
})
```
→
```tsx
    expect(screen.getByRole("button", { name: "Tất toán tháng" })).toBeDisabled()
    expect(screen.queryByText(/Bạn đang dư/)).not.toBeInTheDocument()
  })

  it("puts the other-income card right under the salary card, in the same column", async () => {
    render(<BudgetView />)

    const salaryCard = (await screen.findByText("Lương tháng này")).closest("section") as HTMLElement
    const incomeCard = screen.getByText("Thu nhập khác tháng này").closest("section") as HTMLElement
    expect(salaryCard.nextElementSibling).toBe(incomeCard)
    expect(screen.getByText("Chưa có khoản thu nào ngoài lương trong tháng này.")).toBeInTheDocument()
  })

  it("records an income for today and counts it in the header and in what is left to settle", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-09", amount: 1_000_000 }],
      expenses: [{ id: 1, dayKey: "2026-09-01", amount: 200_000, tag: null }],
    })

    render(<BudgetView />)
    const card = (await screen.findByText("Thu nhập khác tháng này")).closest("section") as HTMLElement
    fireEvent.change(within(card).getByLabelText("Số tiền", { exact: false }), { target: { value: "500000" } })
    fireEvent.click(within(card).getByRole("button", { name: "Thưởng" }))
    fireEvent.click(within(card).getByRole("button", { name: "Ghi khoản thu" }))

    await waitFor(() =>
      expect(getStoredBudget().incomes).toEqual([{ id: 1, dayKey: "2026-09-15", amount: 500_000, source: "bonus" }])
    )
    expect(
      screen.getByText(summaryLine(`Thu nhập ${formatMoney(1_500_000)} · đã chi ${formatMoney(200_000)} tháng này`))
    ).toBeInTheDocument()
    expect(screen.getByText(summaryLine(`Bạn đang dư ${formatMoney(1_300_000)} tháng này.`))).toBeInTheDocument()
    expect(within(card).getAllByTestId("income-row")).toHaveLength(1)
    expect(within(card).getByLabelText("Số tiền", { exact: false })).toHaveValue("")
  })

  it("keeps the Lương wording and lists nothing while this month has no other income", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-09", amount: 1_000_000 }],
      expenses: [{ id: 1, dayKey: "2026-09-01", amount: 200_000, tag: null }],
      incomes: [{ id: 1, dayKey: "2026-08-25", amount: 3_000_000, source: "side-job" }],
    })

    render(<BudgetView />)

    expect(
      await screen.findByText(summaryLine(`Lương ${formatMoney(1_000_000)} · đã chi ${formatMoney(200_000)} tháng này`))
    ).toBeInTheDocument()
    expect(screen.getByText("Chưa có khoản thu nào ngoài lương trong tháng này.")).toBeInTheDocument()
  })

  it("keeps the amount spent green while it stays within salary plus other income", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-09", amount: 500_000 }],
      expenses: [{ id: 1, dayKey: "2026-09-01", amount: 800_000, tag: null }],
      incomes: [{ id: 1, dayKey: "2026-09-05", amount: 400_000, source: "gift" }],
    })

    render(<BudgetView />)

    const summary = await screen.findByText(
      summaryLine(`Thu nhập ${formatMoney(900_000)} · đã chi ${formatMoney(800_000)} tháng này`)
    )
    expect(within(summary).getByText(formatMoney(800_000))).toHaveStyle({ color: "var(--ob-color-income)" })
  })

  it("deletes this month's income after confirmation and goes back to the Lương wording", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-09", amount: 1_000_000 }],
      incomes: [{ id: 1, dayKey: "2026-09-05", amount: 500_000, source: "bonus" }],
    })

    render(<BudgetView />)
    fireEvent.click(await screen.findByRole("button", { name: "Xoá khoản thu Thưởng" }))
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xoá" }))

    await waitFor(() => expect(getStoredBudget().incomes).toEqual([]))
    expect(
      screen.getByText(summaryLine(`Lương ${formatMoney(1_000_000)} · đã chi ${formatMoney(0)} tháng này`))
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/budget-view.test.tsx`
Expected: FAIL — 5 test mới: không có thẻ "Thu nhập khác tháng này" / câu "Chưa có khoản thu nào ngoài lương trong tháng này." / nút "Xoá khoản thu Thưởng"; dòng tóm tắt vẫn ghi "Lương 500.000 ₫ · đã chi 800.000 ₫ tháng này" thay vì "Thu nhập 900.000 ₫ …". Các test cũ (kể cả mọi câu "Lương … · đã chi …") vẫn xanh.

- [ ] **Step 3: Sửa code**

`src/features/budget/components/budget-view.tsx` — import:

```tsx
  hasSalaryRecord,
  monthlyTagBreakdown,
```
→
```tsx
  hasSalaryRecord,
  otherIncomeForMonth,
  monthlyTagBreakdown,
```

```tsx
import { SalaryCard } from "./salary-card"
```
→
```tsx
import { SalaryCard } from "./salary-card"
import { IncomeCard } from "./income-card"
```

Lấy 2 hàm mới từ hook (Plan 8/9 neo nguyên văn vào khối destructure này — chép đúng, không đổi thứ tự):

```tsx
    confirmSettlement,
  } = useBudget()
```
→
```tsx
    confirmSettlement,
    addIncome,
    removeIncome,
  } = useBudget()
```

Khoản thu của tháng này (không đụng dòng `const monthExpenses = …` bên dưới):

```tsx
  const salary = salaryForMonth(salaries, currentMonth)
```
→
```tsx
  const salary = salaryForMonth(salaries, currentMonth)
  // Khoản thu ngoài lương ghi trong tháng này (thưởng, làm thêm…) — cộng với lương thành "thu nhập" ở dòng tóm tắt
  // dưới tiêu đề; số còn phải tất toán đã tự tính cả phần này (remainingToSettle).
  const monthIncomes = incomes.filter((i) => monthKeyFromDayKey(i.dayKey) === currentMonth)
  const otherIncome = otherIncomeForMonth(incomes, currentMonth)
  const totalIncome = salary + otherIncome
```

Dòng tóm tắt dưới `<h1>`:

```tsx
        Lương {formatMoney(salary, hidden)} · đã chi{" "}
        {/* Số đã chi tách màu khỏi số lương cùng dòng: còn trong mức lương thì xanh, chi vượt lương thì đỏ
            (chi đúng bằng lương vẫn là chưa vượt). */}
        <span
          className="font-semibold"
          style={{ color: spent > salary ? "var(--ob-color-expense)" : "var(--ob-color-income)" }}
        >
```
→
```tsx
        {otherIncome > 0 ? "Thu nhập" : "Lương"} {formatMoney(totalIncome, hidden)} · đã chi{" "}
        {/* Số đã chi tách màu khỏi số thu nhập cùng dòng: còn trong mức thu nhập (lương + khoản thu khác) thì xanh, chi
            vượt thì đỏ (chi đúng bằng vẫn là chưa vượt). Tháng chưa có khoản thu khác thì vẫn ghi "Lương" như trước. */}
        <span
          className="font-semibold"
          style={{ color: spent > totalIncome ? "var(--ob-color-expense)" : "var(--ob-color-income)" }}
        >
```

Cột đầu của grid đầu tiên thành 1 `div` chứa thẻ Lương rồi thẻ Thu nhập khác (giữ `[&>:first-child]:self-start` — nay áp lên `div` này):

```tsx
        {/* Chỉ thẻ Lương (con đầu) không giãn theo hàng: thẻ Tất toán dài ra theo số tháng cũ thì thẻ Lương vẫn
            gọn, còn lúc thẻ Tất toán ngắn hơn thì nó giãn ra, 2 thẻ cao bằng nhau như trước. */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 [&>:first-child]:self-start">
          <SalaryCard month={currentMonth} salary={salary} recorded={salaryRecorded} onSave={setSalary} />
```
→
```tsx
        {/* Chỉ cột đầu (thẻ Lương + thẻ Thu nhập khác, con đầu) không giãn theo hàng: thẻ Tất toán dài ra theo số tháng
            cũ thì cột đầu vẫn gọn, còn lúc thẻ Tất toán ngắn hơn thì nó giãn ra, 2 cột cao bằng nhau như trước. */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 [&>:first-child]:self-start">
          <div className="flex min-w-0 flex-col gap-5">
            <SalaryCard month={currentMonth} salary={salary} recorded={salaryRecorded} onSave={setSalary} />
            {/* Khoản thu luôn ghi vào hôm nay, như khoản chi. */}
            <IncomeCard
              incomes={monthIncomes}
              onAdd={(input) => addIncome({ ...input, dayKey: dayKey() })}
              onRemove={removeIncome}
            />
          </div>
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget`
Expected: PASS. Các test cũ dùng `screen.getByLabelText("Số tiền")` đều đã khoanh trong `within(...)` của từng thẻ/hộp nên không vướng ô "Số tiền" thứ 2 của thẻ mới.

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/budget-view.tsx src/features/budget/__tests__/components/budget-view.test.tsx
git commit -m "feat: record other income on the budget page"
```

---

### Task 6: Tổng quan — thẻ "Chi tiêu tháng này" tính trên thu nhập

**Files:**
- Modify: `src/features/overview/components/budget-summary-section.tsx`
- Modify: `src/features/overview/components/overview-view.tsx`
- Test: `src/features/overview/__tests__/components/budget-summary-section.test.tsx`, `src/features/overview/__tests__/components/overview-view.test.tsx`

**Interfaces:**
```ts
interface BudgetSummarySectionProps {
  salary: number
  otherIncome?: number // mặc định 0 — test cũ không truyền vẫn đúng như trước
  spent: number
  remaining: number
}
```

- [ ] **Step 1: Viết test thất bại**

(a) `src/features/overview/__tests__/components/budget-summary-section.test.tsx` — thêm vào cuối describe (cuối file):

```tsx
    expect(screen.queryByText("Đã chi")).not.toBeInTheDocument()
    expect(screen.queryByText("Còn lại")).not.toBeInTheDocument()
  })
})
```
→
```tsx
    expect(screen.queryByText("Đã chi")).not.toBeInTheDocument()
    expect(screen.queryByText("Còn lại")).not.toBeInTheDocument()
  })

  it("measures spending against salary plus other income, and says trên thu nhập", () => {
    render(<BudgetSummarySection salary={5_000_000} otherIncome={2_000_000} spent={6_000_000} remaining={1_000_000} />)

    expect(screen.getByText(`trên thu nhập ${formatMoney(7_000_000)}`)).toBeInTheDocument()
    expect(screen.queryByText(/trên lương/)).not.toBeInTheDocument()
    // Đã chi 6tr vượt riêng lương 5tr nhưng chưa vượt 7tr thu nhập: thanh vẫn còn phần "Còn lại".
    expect(screen.getByTestId("segment-spent")).toBeInTheDocument()
    expect(screen.getByTestId("segment-headroom")).toBeInTheDocument()
    expect(screen.getByText("Còn lại")).toBeInTheDocument()
  })

  it("draws the bar from other income alone when the month has no salary", () => {
    render(<BudgetSummarySection salary={0} otherIncome={1_000_000} spent={400_000} remaining={600_000} />)

    expect(screen.getByText(`trên thu nhập ${formatMoney(1_000_000)}`)).toBeInTheDocument()
    expect(screen.getByTestId("segment-headroom")).toBeInTheDocument()
    expect(screen.getByText("Đã chi")).toBeInTheDocument()
  })
})
```

(b) `src/features/overview/__tests__/components/overview-view.test.tsx` — thêm ngay sau test `"leaves card swipes out of the Chi tiêu tháng này card"`:

```tsx
    expect(card).not.toHaveTextContent(formatMoney(8_000_000))
    expect(card).not.toHaveTextContent(formatMoney(12_000_000))
  })
```
→
```tsx
    expect(card).not.toHaveTextContent(formatMoney(8_000_000))
    expect(card).not.toHaveTextContent(formatMoney(12_000_000))
  })

  it("counts this month's other income into the Chi tiêu tháng này card and the section hint", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      salaries: [{ month: "2026-08", amount: 20_000_000 }],
      expenses: [{ id: 1, dayKey: "2026-08-05", amount: 5_000_000, tag: null }],
      incomes: [
        { id: 1, dayKey: "2026-08-10", amount: 3_000_000, source: "bonus" },
        { id: 2, dayKey: "2026-07-31", amount: 9_000_000, source: "side-job" },
      ],
    })

    render(<OverviewView vocab={VOCAB} grammar={GRAMMAR} />)

    await waitFor(() => expect(screen.getByText("Chi tiêu tháng này")).toBeInTheDocument())
    const card = screen.getByText("Chi tiêu tháng này").closest("section") as HTMLElement
    await waitFor(() => expect(within(card).getByText(`trên thu nhập ${formatMoney(23_000_000)}`)).toBeInTheDocument())
    // 20tr lương + 3tr thưởng tháng 8 − 5tr đã chi; khoản làm thêm 31/07 thuộc tháng trước.
    expect(within(card).getByText(formatMoney(18_000_000), { exact: false })).toBeInTheDocument()
    expect(screen.getByText(`dư ${formatMoney(18_000_000)}`)).toBeInTheDocument()
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/overview/__tests__/components/budget-summary-section.test.tsx src/features/overview/__tests__/components/overview-view.test.tsx`
Expected: FAIL — 3 test mới: thẻ vẫn ghi "trên lương …" (prop `otherIncome` chưa được đọc; `overview-view` chưa truyền); thanh tiến độ với lương 5tr / chi 6tr chưa có phần "Còn lại". Hint "dư 18.000.000 ₫" đã đúng từ Task 2.

- [ ] **Step 3: Sửa code**

(a) `src/features/overview/components/budget-summary-section.tsx`:

```tsx
interface BudgetSummarySectionProps {
  salary: number
  spent: number
  remaining: number
}

function BudgetSummarySection({ salary, spent, remaining }: BudgetSummarySectionProps) {
  const { hidden } = useMoneyVisibility()
  const isSurplus = remaining >= 0
  const overBudget = salary > 0 && spent > salary
  // Thanh progress chỉ thể hiện % LƯƠNG đã chi tới giờ (spent/salary) — không dùng "remaining" để
  // tính vì remaining đã trừ luôn các khoản tất toán giữa tháng (gửi/rút quỹ), nên spent+remaining
  // chưa chắc bằng salary. Số dư/thiếu hiển thị ở delta bên dưới vẫn dùng đúng remaining thật,
  // khớp với hint "dư/thiếu" đã hiện ở SectionHead phía trên card này.
  const headroom = Math.max(0, salary - spent)
```
→
```tsx
interface BudgetSummarySectionProps {
  salary: number
  // Tổng khoản thu ngoài lương của tháng (thưởng, làm thêm…) — không truyền là 0.
  otherIncome?: number
  spent: number
  remaining: number
}

function BudgetSummarySection({ salary, otherIncome = 0, spent, remaining }: BudgetSummarySectionProps) {
  const { hidden } = useMoneyVisibility()
  // Mốc của thẻ là thu nhập cả tháng = lương + khoản thu khác, cùng mốc với số dư/thiếu (remainingToSettle). Tháng
  // không có khoản thu khác thì đúng bằng lương và chữ vẫn ghi "trên lương" như trước.
  const income = salary + otherIncome
  const isSurplus = remaining >= 0
  const overBudget = income > 0 && spent > income
  // Thanh progress chỉ thể hiện % THU NHẬP đã chi tới giờ (spent/income) — không dùng "remaining" để
  // tính vì remaining đã trừ luôn các khoản tất toán giữa tháng (gửi/rút quỹ), nên spent+remaining
  // chưa chắc bằng income. Số dư/thiếu hiển thị ở delta bên dưới vẫn dùng đúng remaining thật,
  // khớp với hint "dư/thiếu" đã hiện ở SectionHead phía trên card này.
  const headroom = Math.max(0, income - spent)
```

```tsx
          <span className="text-[var(--ob-color-text-subtle)]">trên lương {formatMoney(salary, hidden)}</span>
```
→
```tsx
          <span className="text-[var(--ob-color-text-subtle)]">
            trên {otherIncome > 0 ? "thu nhập" : "lương"} {formatMoney(income, hidden)}
          </span>
```

```tsx
          {salary <= 0 ? (
```
→
```tsx
          {income <= 0 ? (
```

```tsx
        {salary > 0 ? (
```
→
```tsx
        {income > 0 ? (
```

(b) `src/features/overview/components/overview-view.tsx`:

```tsx
import { remainingToSettle, salaryForMonth, totalExpensesForMonth } from "@/lib/budget/budget-calculations"
```
→
```tsx
import {
  otherIncomeForMonth,
  remainingToSettle,
  salaryForMonth,
  totalExpensesForMonth,
} from "@/lib/budget/budget-calculations"
```

```tsx
  const monthSalary = salaryForMonth(salaries, currentMonth)
```
→
```tsx
  const monthSalary = salaryForMonth(salaries, currentMonth)
  const monthOtherIncome = otherIncomeForMonth(incomes, currentMonth)
```

```tsx
          <BudgetSummarySection salary={monthSalary} spent={monthSpent} remaining={monthRemaining} />
```
→
```tsx
          <BudgetSummarySection
            salary={monthSalary}
            otherIncome={monthOtherIncome}
            spent={monthSpent}
            remaining={monthRemaining}
          />
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/overview`
Expected: PASS. Các test cũ của `BudgetSummarySection` (không truyền `otherIncome`) giữ nguyên "trên lương …".

- [ ] **Step 5: Commit**

```bash
git add src/features/overview/components/budget-summary-section.tsx src/features/overview/components/overview-view.tsx src/features/overview/__tests__/components/budget-summary-section.test.tsx src/features/overview/__tests__/components/overview-view.test.tsx
git commit -m "feat: count other income in the overview spending card"
```

---

### Task 7: README — hàng `/budget`

**Files:**
- Modify: `README.md`

Chỉ là tài liệu — không có test. Không chạy prettier trên `README.md`.

- [ ] **Step 1: Sửa README**

Trong hàng `/budget` của bảng route, thay đúng đoạn chữ dưới đây (đầu ô mô tả); phần còn lại của dòng giữ nguyên:

```
Chi tiêu — nhập lương hàng tháng, ghi từng khoản chi
```
→
```
Chi tiêu — nhập lương hàng tháng và các khoản thu khác (thưởng, làm thêm, lãi/cổ tức, được cho/tặng, khác — ghi vào hôm nay ở thẻ "Thu nhập khác tháng này" ngay dưới thẻ Lương, chỉ ghi và xoá; cộng với lương khi tính dư/thiếu và tất toán, kể cả thẻ "Chi tiêu tháng này" ở Tổng quan; tháng vẫn phải có lương, kể cả 0 đ, mới tất toán được; không vào biểu đồ chi tiêu), ghi từng khoản chi
```

- [ ] **Step 2: Kiểm tra**

Run: `grep -c "nhập lương hàng tháng và các khoản thu khác" README.md && git diff --stat`
Expected: in `1`; `git diff --stat` chỉ có `README.md`, 1 dòng đổi.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: describe other income in the budget row of the README"
```

---

### Task 8: Checkpoint

- [ ] **Step 1:** `npx tsc --noEmit` — Expected: không lỗi.
- [ ] **Step 2:** `npm run lint` — Expected: sạch.
- [ ] **Step 3:** `npm run format:check` — Expected: sạch (nếu không: `npx prettier --write <file>` rồi commit `chore: format` riêng).
- [ ] **Step 4:** `npm run test` — Expected: toàn bộ suite PASS — 203 file test / 2.726 test (đường cơ sở 202 / 2.684; plan thêm 1 file và 42 test).
- [ ] **Step 5:** `git diff developer --stat` — rà: đúng 20 file ở `## Cấu trúc file` (10 file trong `src/` kể cả `income-card.tsx` mới, `README.md`, 9 file test kể cả `income-card.test.tsx` mới); không có `src/features/budget/components/expense-list-card.tsx`, `month-spending-summary.tsx`, `monthly-tag-trend-chart.tsx`, `src/lib/finance/*`, `use-data-management.ts`.
- [ ] **Step 6:** Báo lại chủ repo: danh sách commit, kết quả 4 lệnh trên, các quyết định đã áp dụng (Q1-A, Q2-A, Q3-A, Q4-A, Q5-A hoặc lựa chọn khác nếu chủ repo đã chọn), và mời làm "Kiểm tra tay". Không merge trước khi chủ repo duyệt.

### Kiểm tra tay

Chạy `npm run dev`, mở `http://localhost:3000`.

1. **Sao lưu trước:** Cài đặt → Xuất file JSON. Giữ file này để khôi phục ở bước cuối.
2. **Vị trí và khoá nút:** `/budget` → thẻ "Thu nhập khác tháng này" nằm ngay dưới thẻ "Lương tháng này" (cùng cột, màn rộng); thẻ Tất toán bên phải cao bằng cột này. Nút "Ghi khoản thu" khoá khi chưa có số tiền, khi chưa chọn nguồn, và khi gõ số > 999.999.999.999 (ô báo đỏ "Tối đa 999.999.999.999 đ"). Bấm 1 nguồn rồi bấm lại: nguồn bỏ chọn, nút khoá lại.
3. **Ghi khoản thu:** gõ 500.000, chọn "Thưởng", ghi chú "Thưởng quý", bấm "Ghi khoản thu". Kỳ vọng: toast "Đã ghi khoản thu"; ô nhập trống lại; dòng mới 🎉 "Thưởng", "<hôm nay dd/mm> · Thưởng quý", "+ 500.000 ₫" màu xanh, dòng "Tổng thu khác 500.000 ₫"; dòng dưới tiêu đề đổi từ "Lương L · đã chi C tháng này" thành "Thu nhập L+500.000 · đã chi C tháng này"; câu "Bạn đang dư/thiếu" ở thẻ Tất toán tăng đúng 500.000 ₫. Biểu đồ "Chi theo nhãn", "Tổng hợp chi tiêu tháng", "Xu hướng chi tiêu" và danh sách "Khoản chi tháng này" không đổi.
4. **Tổng quan:** `/overview` → thẻ "Chi tiêu tháng này" ghi "trên thu nhập <L+500.000>", số ▲/▼ và hint "dư/thiếu" ở tiêu đề mục tăng đúng 500.000 ₫, thanh tiến độ tính trên thu nhập.
5. **Tất toán:** quay lại `/budget`, bấm "Tất toán tháng" — số tiền điền sẵn đã gồm 500.000 ₫ thu khác. Bấm Huỷ (không cần tất toán thật).
6. **Xoá:** bấm thùng rác của dòng "Thưởng" — hộp "Xoá khoản thu?" nêu "Thưởng", 500.000 ₫ và ngày. Huỷ: dòng còn nguyên. Mở lại, bấm Xoá: toast "Đã xoá khoản thu", câu nhắc "Chưa có khoản thu nào ngoài lương trong tháng này." hiện lại, dòng dưới tiêu đề về "Lương …".
7. **2 tab:** ghi 1 khoản thu; tab A và tab B cùng mở `/budget`. Tab A bấm thùng rác khoản đó (chưa bấm Xoá). Tab B xoá đúng khoản đó rồi ghi 1 khoản thu mới (lấy lại cùng id). Quay lại tab A: hộp xác nhận tự đóng, khoản mới của tab B vẫn còn.
8. **Tháng chưa nhập lương (Q3-A):** DevTools → Console, tạm bỏ lương tháng này:
   ```js
   const now = new Date()
   const m = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
   const d = JSON.parse(localStorage.getItem("budget-data"))
   d.salaries = d.salaries.filter((s) => s.month !== m)
   localStorage.setItem("budget-data", JSON.stringify(d))
   location.reload()
   ```
   Ghi 1 khoản thu. Kỳ vọng: thẻ Tất toán vẫn hiện "Chưa nhập lương tháng này. Nhập lương (kể cả 0 đ) ở thẻ Lương tháng này rồi mới tất toán.", nút "Tất toán tháng" khoá; dòng dưới tiêu đề "Thu nhập <số thu khác> · đã chi …". (Bước 11 khôi phục lại lương.)
9. **Bộ nhớ đầy:** DevTools → Console:
   ```js
   window.__setItem = Storage.prototype.setItem
   Storage.prototype.setItem = function (key, value) {
     if (key === "budget-data") throw new DOMException("Giả lập bộ nhớ đầy", "QuotaExceededError")
     return window.__setItem.call(this, key, value)
   }
   ```
   Ghi 1 khoản thu: toast "Không thể ghi khoản thu. Vui lòng thử lại.", ô nhập giữ nguyên số và nguồn vừa chọn. Bấm thùng rác 1 khoản rồi Xoá: toast "Không thể xoá khoản thu. Vui lòng thử lại.", dòng còn nguyên. Khôi phục: `Storage.prototype.setItem = window.__setItem`.
10. **Ẩn số tiền và điện thoại:** bật "Ẩn số tiền" — số trong thẻ, dòng "Tổng thu khác" và hộp xác nhận xoá đều thành "•••••••• ₫". DevTools → chế độ điện thoại 320–375px: thẻ không tràn ngang, huy hiệu emoji của từng dòng ẩn đi, số tiền dài xuống dòng dưới nhãn thay vì đẩy nút Xoá ra ngoài.
11. **Sao lưu/khôi phục:** Cài đặt → "Xoá toàn bộ dữ liệu": danh sách "Sẽ xoá …" có "N khoản thu khác" — bấm Huỷ, không xoá. Cài đặt → Nhập từ file → chọn file ở bước 1 → Thay dữ liệu. Kiểm tra lương, khoản chi về như trước khi kiểm tra và không còn khoản thu thử nghiệm.
