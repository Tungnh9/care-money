# Khoản chi định kỳ (Chi tiêu) Implementation Plan

> **Cho agent thực thi:** làm lần lượt từng task theo thứ tự, mỗi step là 1 checkbox (`- [ ]`); có skill superpowers:subagent-driven-development hay superpowers:executing-plans thì dùng.

**Nhánh:** `feat/budget-recurring-expenses` (Plan 8 — plan thứ 2 trong chuỗi 3 plan nâng cấp trang Chi tiêu; chạy sau Plan 7 `feat/budget-other-income`, trước Plan 9 `feat/budget-expense-filter-csv`)

**Goal:** Tiền nhà, internet, điện nước, các gói đăng ký… lưu 1 lần thành **khoản định kỳ** (mẫu) ở thẻ mới "Khoản chi định kỳ" trên `/budget`. Mỗi tháng chỉ cần bấm "Ghi" ở mẫu → hộp xác nhận với số tiền điền sẵn (sửa được, vì hoá đơn điện/nước đổi mỗi tháng) → thành 1 khoản chi hôm nay trong "Khoản chi tháng này". Thẻ cho thấy mẫu nào "Đã ghi dd/mm" tháng này và mẫu nào "Đến hạn" (đã qua ngày hạn mà chưa ghi). Không bao giờ ghi 2 lần 1 mẫu trong cùng tháng, kể cả từ 2 tab.

**Architecture:** Giữ nguyên kiến trúc localStorage + hook. `BudgetState` (key `budget-data`) có thêm mảng `recurring: RecurringExpense[]`; khoản chi ghi từ mẫu mang `recurringId`. Trạng thái "đã ghi / đến hạn" KHÔNG lưu — luôn tính lại từ khoản chi của tháng (`recurringStatusForMonth`), nên xoá khoản chi là mẫu tự về "chưa ghi". Mọi lần ghi đi qua `useBudget()` (đọc tươi `getStoredBudget()`, ghi qua `persist`, hook sở hữu toast và trả `boolean`); hộp sửa / xác nhận xoá / ghi gửi lên đúng bản chụp mẫu người dùng đã mở và hook so cả nội dung (`sameRecurring`, như `sameExpense`). Mẫu không gắn thẻ tín dụng nên không đụng nợ thẻ. UI nằm trọn trong `src/features/budget/components/` (thẻ tự giữ 3 hộp thoại của nó); `budget-view.tsx` chỉ thêm thẻ và nối hook.

**Tech Stack:** Next.js 16.3 (App Router), React 19.2, TypeScript strict, zod 4, sonner, lucide-react, Tailwind v4 (token `--ob-*`, container query `@xl:`), Vitest + React Testing Library (jsdom).

**Spec:** Không có spec riêng — nguồn là đề xuất "khoản chi định kỳ" chủ repo đã chọn cho trang Chi tiêu, cùng các quyết định Q1–Q5 bên dưới.

---

## Global Constraints

- Tách nhánh `feat/budget-recurring-expenses` từ `developer` **sau khi Plan 7 (`feat/budget-other-income`) đã merge**. Không commit thẳng lên `developer`/`main`. Không push trừ khi chủ repo yêu cầu.
- Mỗi task đúng 1 commit (`feat:` / `docs:` theo CLAUDE.md §5), kèm dòng attribution mà phiên thực thi yêu cầu. Trước mỗi commit: tự đọc lại `git diff`, chạy `npx prettier --write <các file vừa sửa trong src/>` (Husky pre-commit chạy lint + kiểm định dạng và sẽ chặn commit nếu sai). KHÔNG chạy prettier trên `README.md`/`CLAUDE.md` (2 file đó không qua `prettier --check`).
- Không thêm dependency. Không chạy `next dev` trong lúc thực thi (nó ghi lại khối trong `AGENTS.md`) — việc mở trình duyệt gom vào "Kiểm tra tay" cho chủ repo.
- Quy tắc hook CLAUDE.md §3: mọi lần ghi dựng từ bản đọc tươi `getStoredBudget()` (không từ `state` trong closure, kể cả `nextId`); ghi qua `persist` (`setStoredBudget` đã gọi `notifyDataChanged()`); mảng parse theo phần tử bằng `safeArray` (1 phần tử hỏng chỉ mất riêng nó); ghi storage TRƯỚC rồi mới đổi state (`persist` đã làm đúng thứ tự này). Không có lần ghi nào không do người dùng bấm (xem Q1).
- Hợp đồng ghi: hook sở hữu toast; `addRecurring` / `updateRecurring` / `removeRecurring` / `recordRecurring` trả `boolean`; hộp chỉ đóng khi `true`. Hộp sửa / xác nhận xoá / ghi gửi lên đúng bản chụp mẫu đã mở; hook tra theo id rồi so cả nội dung (`sameRecurring`), lệch là từ chối. Hộp xác nhận xoá tự đóng khi bản chụp không còn y nguyên trong danh sách (mẫu `deletingSnapshot` của `expense-list-card.tsx`).
- Feature-sliced (CLAUDE.md §3): hàm tính của domain budget ở `src/lib/budget/budget-calculations.ts`; helper chỉ trang Chi tiêu dùng (`resolveRecurringTag`) ở `src/features/budget/recurring-tag.ts`; component ở `src/features/budget/components/`. Không import feature khác; `src/lib` không import `src/features`.
- Số tiền: mọi số tiền hiển thị qua `formatMoney(x, hidden)` với `const { hidden } = useMoneyVisibility()`; ô nhập tiền `<Field numeric group suffix="đ" masked={hidden} …>`, chặn bằng `exceedsBudgetAmountLimit` + `BUDGET_AMOUNT_LIMIT_HINT`. Bố cục bên trong Card theo container query (`@xl:`), không `sm:`/`md:`/`lg:` (CLAUDE.md §4).
- Test nằm trong `__tests__/` mirror cây thư mục (CLAUDE.md §6), theo mẫu test bên cạnh: `vi.mock("sonner", …)` (đã có sẵn trong `use-budget.test.ts`), `renderHook` + `waitFor(() => expect(result.current.hydrated).toBe(true))`, "tab khác ghi" = `window.localStorage.setItem(BUDGET_STORAGE_KEY, …)` (không bắn sự kiện — khoảng hở trước khi hook kịp đọc lại) hoặc `setStoredBudget(...)` trong `act`, lỗi bộ nhớ = `vi.spyOn(Storage.prototype, "setItem")`. Test mới của file test có sẵn được **thêm vào cuối file** hoặc chèn ngay trước/sau 1 test có sẵn mà Plan 7 không đụng, để không phụ thuộc chỗ Plan 7 đã thêm test.
- Chạy từng file test bằng `npx vitest run <path>`. Toàn bộ suite, `npm run lint`, `npm run format:check` chỉ chạy ở task Checkpoint (`npx tsc --noEmit` chạy thêm 1 lần ở Task 1 để tìm literal `BudgetState`).
- Task xanh là commit ngay, làm tiếp task sau, không dừng giữa plan. Việc cần chủ repo bấm tay gom vào "Kiểm tra tay"; chỉ merge sau khi chủ repo kiểm tra tay và duyệt.
- **Mọi chỗ sửa được neo bằng đoạn code hiện có trích nguyên văn, không bao giờ theo số dòng.** Plan 7 merge trước nên đọc lại cả file trước mỗi task; đoạn trích nào không còn khớp nguyên văn thì dừng task đó và báo lại, không đoán. Plan ưu tiên neo vào dòng Plan 7 không đụng; đoạn "cũ" nằm trong vùng Plan 7 sửa được chép đúng văn bản "mới" của `docs/superpowers/plans/2026-12-27-budget-1-other-income.md` — gồm phần "hợp đồng giữa các plan" (khối `return {` của `useBudget`, đầu `budget-storage.ts` với `BudgetState`/`DEFAULT_BUDGET_STATE`, dòng `incomes:` trong `parseBudgetState`, dòng export `  Income,` trong `types.ts`, dòng `budget.incomes.length === 0 &&`, khối destructure `useBudget()` trong `budget-view.tsx`) và các dòng Plan 7 đổi ngoài hợp đồng (câu `import type` từ `@/lib/budget/types` ở `budget-calculations.ts`; câu `import { sameExpense, sameIncome } …` và khối `import type {` nhiều dòng ở `use-budget.ts`; dòng `const { salaries, expenses, settlements, incomes, replaceBudget } = useBudget()` ở `settings-view.tsx`). Danh sách đầy đủ ở mục `Đoạn "cũ" lấy từ văn bản Plan 7` ngay dưới "Cấu trúc file".
- File trong working tree là CRLF (Windows `core.autocrlf`). Plan này không dùng `sed`; mọi chỗ sửa làm bằng công cụ sửa file theo đúng đoạn "cũ → mới".
- Đường cơ sở: trước Plan 7 (`developer` @ 5628545) `npx tsc --noEmit`, lint, format sạch, 202 file test / 2.684 test xanh; Plan 7 báo sau khi xong là 203 file / 2.726 test. Plan 8 thêm 4 file test và 58 test → kỳ vọng 207 file / 2.784 test (xem Checkpoint).

## Quyết định cần duyệt

### Q1 — Ghi khoản định kỳ thế nào

- **A. Bấm "Ghi" → hộp xác nhận, số tiền điền sẵn sửa được.** Mỗi mẫu có nút "Ghi"; hộp hiện tên mẫu, nhãn sẽ ghi và ô Số tiền điền sẵn số của mẫu — tiền điện/nước tháng này khác thì sửa ngay trong hộp. Bấm "Ghi khoản chi" mới thêm 1 khoản chi vào hôm nay. Người dùng thấy: mỗi tháng 2 lần bấm cho mỗi khoản; không có gì tự xảy ra sau lưng.
- **B. Tự ghi khi tới ngày hạn.** Mở app vào/sau ngày hạn là khoản chi tự xuất hiện. Rủi ro thật của repo này: (1) đó là lần ghi không do người dùng bấm — CLAUDE.md §3 (6) bắt phải chạy trong effect, bọc `try/catch`, không để lỗi văng ra React, và lỗi phải báo bằng toast có `id` cố định; (2) 2 máy cùng mở app trong tháng đều tự ghi, mà `/api/sync` thay **nguyên** bản `budget-data` của máy này bằng bản kia → tuỳ thứ tự đồng bộ, khoản tự ghi của 1 máy bị mất hoặc cả 2 cùng nằm lại (ghi trùng); (3) khoản chi rơi vào ngày người dùng mở app chứ không phải ngày trả thật, và hoá đơn đổi số mỗi tháng thì số tự ghi sai, người dùng phải nhớ vào sửa.
- **C. Bấm "Ghi" là ghi ngay với số tiền của mẫu (không hộp).** Nhanh nhất, nhưng hoá đơn đổi số thì phải ghi xong rồi mở "Sửa" khoản chi để chữa; bấm nhầm là có ngay 1 khoản chi.
- **Khuyên dùng: A** — không có lần ghi nền nào (không đụng §3 (6), không đua với đồng bộ cả bản), số tiền đúng ngay từ đầu, và hook vẫn chặn ghi trùng (Q4) nếu bấm ở 2 tab.
- Nếu chọn B: không làm theo plan này — báo lại để viết plan riêng (effect tự ghi trong `BudgetView` gọi `recordRecurring` cho mọi mẫu `due`, bọc `try/catch` + `toast.error(..., { id: "recurring-auto-record" })`, cộng phần xử lý 2 máy đồng bộ). Nếu chọn C: bỏ Task 6 (`RecordRecurringModal`); ở Task 7 nút "Ghi" gọi thẳng `onRecord(template, { amount: template.amount, tag })` (`tag` là nhãn đã giải của dòng đó), bỏ state `recording`; test "records a template through the confirmation box…" của Task 7 và test "records a due template…" của Task 8 bỏ bước điền hộp, kỳ vọng số tiền 3.000.000.

### Q2 — Mẫu có gắn thẻ tín dụng ("Quẹt thẻ" / "Trả nợ thẻ") không

- **A. Không.** Hộp thêm/sửa mẫu ẩn 2 nhãn thẻ (`TagPicker` prop `hiddenLabels`, như `EditExpenseModal` dùng `CARD_TAG_LABELS`). Khoản quẹt/trả thẻ vẫn ghi ở ô "Ghi khoản chi" như hiện nay. Khoản chi ghi từ mẫu không bao giờ có `card`, nên không đụng nợ thẻ.
- **B. Có.** Mẫu thêm trường thẻ + ô chọn thẻ (`CardPicker`); đổi tên/xoá thẻ ở trang Tài chính phải lan sang mẫu (như `renameCardInExpenses` / `detachCardFromExpenses`); `recordRecurring` phải đi qua `syncCardDebt` (thẻ đã xoá, nợ không đủ, ghi lỗi giữa 2 key → hoàn tác) như `addExpense`.
- **Khuyên dùng: A** — các khoản định kỳ người dùng nêu (tiền nhà, internet, gói đăng ký) là khoản chi thường; B kéo theo cả chuỗi đồng bộ nợ thẻ và 2 hàm lan tên thẻ mới.
- Nếu chọn B: không làm theo plan này — báo lại để viết plan riêng (thêm `card?: ActiveCardLink` vào `RecurringExpense`, `renameCardInRecurring` / `detachCardFromRecurring` trong `budget-storage.ts` gọi từ `use-finance.ts`, `recordRecurring` dùng `syncCardDebt` + `persistExpenses`).

### Q3 — Nhắc khoản định kỳ chưa ghi ở Tổng quan

- **A. Không.** Thẻ "Khoản chi định kỳ" trên `/budget` đã đánh dấu "Đến hạn" đỏ cạnh nút "Ghi".
- **B. Có.** Tổng quan thêm 1 gợi ý (insight) "Còn N khoản định kỳ chưa ghi tháng này." khi có mẫu `due`.
- **Khuyên dùng: A** — giữ plan gọn; dễ thêm B sau khi đã dùng thử vài tháng.
- Nếu chọn B: thêm 1 task trước Checkpoint: `detectUnrecordedRecurring(recurring: RecurringExpense[], expenses: Expense[], month: string, today: string): Insight | null` trong `src/features/overview/insights-calculations.ts` (dùng `recurringStatusForMonth`, đếm `due`; 0 → `null`; `id: \`recurring-unrecorded-${month}\`` để tắt gợi ý chỉ tắt cho tháng đó; `text: \`Còn ${n} khoản định kỳ chưa ghi tháng này.\``), `overview-view.tsx` lấy thêm `recurring` từ `useBudget()` và thêm `enabled("chitieu") ? detectUnrecordedRecurring(recurring, expenses, currentMonth, today) : null` vào mảng `insights`; test trong `src/features/overview/__tests__/insights-calculations.test.ts` (0 mẫu due → null; 2 mẫu due → "Còn 2 …").

### Q4 — Biết 1 mẫu "đã ghi tháng này" bằng cách nào

- **A. Khoản chi ghi từ mẫu mang `recurringId`; trạng thái tính lại từ khoản chi của tháng.** Xoá khoản chi đó thì mẫu tự về "chưa ghi" (đúng — tiền chưa được tính); sửa số tiền khoản chi vẫn giữ "Đã ghi". `recordRecurring` đọc tươi và từ chối nếu tháng đó đã có khoản chi mang `recurringId` của mẫu — chặn ghi trùng từ 2 tab. Đổi schema: 1 trường tuỳ chọn trên `Expense`.
- **B. Lưu `lastRecordedMonth` trên mẫu.** Thêm 1 trạng thái phải giữ khớp với khoản chi: xoá/sửa ngày khoản chi đã ghi thì mẫu vẫn báo "Đã ghi" sai; khôi phục bản sao cũ có thể lệch 2 nơi.
- **Khuyên dùng: A** — 1 nguồn sự thật duy nhất là danh sách khoản chi.
- Nếu chọn B: báo lại trước khi làm — đổi "hợp đồng giữa các plan" (bỏ `Expense.recurringId`, `sameExpense` không đổi), Task 1/2/4 viết lại quanh `RecurringExpense.lastRecordedMonth?: string` (ghi cùng lần với khoản chi trong `recordRecurring`), và mất tính năng "xoá khoản chi thì mẫu về chưa ghi".

### Q5 — Xoá 1 mẫu thì các khoản chi đã ghi từ nó ra sao

- **A. Giữ nguyên khoản chi, và trong CÙNG 1 lần ghi `budget-data` gỡ `recurringId` khỏi chúng.** `nextId` = id lớn nhất + 1 nên mẫu thêm ngay sau có thể lấy lại đúng id của mẫu vừa xoá; còn `recurringId` cũ thì mẫu mới sẽ bị coi là "Đã ghi" nhờ khoản chi của mẫu đã xoá. Người dùng thấy: khoản chi vẫn nằm nguyên trong danh sách, mẫu mới luôn bắt đầu ở "chưa ghi". Gỡ trong cùng 1 lần `persist` nên không có trạng thái nửa vời.
- **B. Giữ nguyên khoản chi kèm `recurringId`.** Lỗi id dùng lại ở trên.
- **Khuyên dùng: A.**
- Nếu chọn B: trong `removeRecurring` (Task 3) bỏ dòng `expenses: current.expenses.map(…)`, bỏ test "does not count the deleted template's expenses for a new template that reuses its id" và đổi test "deletes a template and unlinks its recorded expenses…" sang kỳ vọng khoản chi giữ `recurringId`.

## Phạm vi

| Hạng mục | Mô tả (file) | Task |
| --- | --- | --- |
| Dữ liệu | `RecurringExpense`, `Expense.recurringId`, `BudgetState.recurring`, schema + `parseBudgetState` (dữ liệu/bản sao cũ thiếu trường mới vẫn đọc được), `sameExpense` so thêm `recurringId`, `isSnapshotEmpty` đếm mẫu (`types.ts`, `budget-storage.ts`, `budget-calculations.ts`, `data-transfer.ts`) | Task 1 (Q4-A) |
| Tính trạng thái | `sameRecurring`, `recordedFromRecurring`, `recurringStatusForMonth` (`budget-calculations.ts`); `resolveRecurringTag` (`src/features/budget/recurring-tag.ts`) | Task 2 |
| Hook — mẫu | `addRecurring`, `updateRecurring`, `removeRecurring` (gỡ `recurringId` cùng lần ghi) (`use-budget.ts`); "Xoá toàn bộ dữ liệu" ở Cài đặt đếm cả mẫu (`settings-view.tsx`) | Task 3 (Q5-A) |
| Hook — ghi | `recordRecurring`: từ chối mẫu đã đổi/không còn, từ chối ghi lần 2 trong tháng (kể cả tab khác vừa ghi), lỗi bộ nhớ (`use-budget.ts`) | Task 4 (Q1-A, Q4-A) |
| Hộp thêm/sửa mẫu | `RecurringExpenseModal` — ẩn 2 nhãn thẻ | Task 5 (Q2-A) |
| Hộp ghi | `RecordRecurringModal` — số tiền điền sẵn sửa được | Task 6 (Q1-A) |
| Thẻ | `RecurringExpensesCard` — danh sách, "Đã ghi dd/mm", "Đến hạn", Sửa/Xoá, xác nhận xoá | Task 7 |
| Trang Chi tiêu | Ghép thẻ vào `budget-view.tsx` (giữa grid "Ghi khoản chi / Chi theo nhãn" và "Khoản chi tháng này") | Task 8 |
| README | Hàng `/budget` | Task 9 |
| Tự ghi khi tới hạn | — | Không làm (Q1-A) |
| Mẫu gắn thẻ tín dụng | — | Không làm (Q2-A) |
| Nhắc ở Tổng quan | — | Không làm (Q3-A) |
| Huy hiệu "định kỳ" trên dòng khoản chi ở "Khoản chi tháng này" | Khoản chi ghi từ mẫu hiện như khoản chi thường (ghi chú = tên mẫu) | Không làm |
| Xuất CSV | Thuộc Plan 9 (`feat/budget-expense-filter-csv`); plan này không thêm cột nào | Không làm |
| Đếm mẫu ở dòng tóm tắt khôi phục (`restoreCounts`/`snapshotCounts`) | — | Không làm |

## Thay đổi ảnh hưởng tới các phần sau

- `BudgetState` có trường **bắt buộc** mới `recurring: RecurringExpense[]`; `DEFAULT_BUDGET_STATE` = `{ salaries: [], expenses: [], settlements: [], incomes: [], recurring: [] }`. Mọi literal `BudgetState` dựng tay (cả trong test) phải có `recurring` — tốt nhất spread `...DEFAULT_BUDGET_STATE`.
- `Expense` có trường tuỳ chọn mới `recurringId?: number` — đi qua `parseBudgetState`, xuất/nhập file và đồng bộ cloud (`/api/sync` thay nguyên bản, không cần đổi server) như mọi trường khác; giá trị hỏng chỉ mất trường đó (`.catch(undefined)`). `sameExpense` so thêm `recurringId`: hộp sửa/xoá 1 khoản chi đang mở mà mẫu của nó bị xoá ở tab khác (gỡ `recurringId`) sẽ bị từ chối với "Khoản chi này vừa thay đổi ở nơi khác…" — đúng, vì khoản chi đã đổi. `updateExpense` giữ `recurringId` (nó spread `...e`), nên sửa số tiền 1 khoản chi ghi từ mẫu không làm mẫu về "chưa ghi".
- `useBudget()` trả thêm `recurring`, `addRecurring`, `updateRecurring`, `removeRecurring`, `recordRecurring` (đúng vị trí trong "hợp đồng").
- "Xoá toàn bộ dữ liệu" (Cài đặt) vốn đã xoá mẫu (ghi `DEFAULT_BUDGET_STATE`); nay danh sách "Sẽ xoá …" có thêm "N khoản chi định kỳ" (comment trên `counts` đòi đếm đủ mọi thứ bị xoá — thiếu thì hộp có thể báo "Không còn gì để xoá." trong khi vẫn xoá mẫu). `settings-view.tsx` lấy thêm `recurring` từ `useBudget()`.
- `budget-calculations.ts` export thêm `sameRecurring`, `recordedFromRecurring`, `recurringStatusForMonth`, `type RecurringStatus`.
- `isSnapshotEmpty` coi máy có ≥ 1 mẫu là có dữ liệu (không mời "Khôi phục dữ liệu" đè lên).
- Plan 9 (lọc/tìm/CSV): khoản chi ghi từ mẫu là khoản chi thường có `note` = tên mẫu — tìm theo ghi chú sẽ thấy; plan này không đụng `expense-list-card.tsx`, khối `<ExpenseListCard … />` hay dòng `const monthExpenses = …` của `budget-view.tsx`.

## Cấu trúc file

```
src/lib/budget/
├── types.ts                    # Task 1 (RecurringExpense, Expense.recurringId)
├── budget-storage.ts           # Task 1 (BudgetState.recurring, schema, parse)
├── budget-calculations.ts      # Task 1 (sameExpense), Task 2 (sameRecurring, recordedFromRecurring, recurringStatusForMonth)
└── use-budget.ts               # Task 3, Task 4
src/lib/data-transfer.ts        # Task 1 (isSnapshotEmpty)
src/features/settings/components/settings-view.tsx  # Task 3 (đếm mẫu khi xoá toàn bộ)
src/features/budget/
├── recurring-tag.ts            # Task 2 (mới)
└── components/
    ├── recurring-expense-modal.tsx   # Task 5 (mới)
    ├── record-recurring-modal.tsx    # Task 6 (mới)
    ├── recurring-expenses-card.tsx   # Task 7 (mới)
    └── budget-view.tsx               # Task 8
README.md                       # Task 9
Test:
src/lib/__tests__/budget/{budget-storage,budget-calculations,use-budget}.test.ts
src/lib/__tests__/data-transfer.test.ts
src/features/budget/__tests__/recurring-tag.test.ts                       # mới
src/features/budget/__tests__/components/recurring-expense-modal.test.tsx  # mới
src/features/budget/__tests__/components/record-recurring-modal.test.tsx   # mới
src/features/budget/__tests__/components/recurring-expenses-card.test.tsx  # mới
src/features/budget/__tests__/components/budget-view.test.tsx
src/features/settings/__tests__/components/settings-view.test.tsx          # Task 3
```

### Đoạn "cũ" lấy từ văn bản Plan 7

Các đoạn dưới đây chỉ có sau khi Plan 7 merge — chép từ đoạn "mới" của Plan 7. Không khớp nguyên văn thì dừng task đó và báo lại.

| File | Đoạn "cũ" (Plan 7 tạo) | Task |
| --- | --- | --- |
| `src/lib/budget/types.ts` | `  Income,` + `  Settlement,` (khối export) | 1 |
| `src/lib/budget/budget-storage.ts` | `import type { Expense, Income, MonthlySalary, Settlement } …`; `  incomes: Income[]` + `}`; dòng `DEFAULT_BUDGET_STATE`; `    incomes: safeArray(incomeSchema, parsed.incomes),` | 1 |
| `src/lib/data-transfer.ts` | `    budget.incomes.length === 0 &&` | 1 |
| `src/lib/budget/budget-calculations.ts` | `import type { Expense, Income, MonthlySalary, Settlement } from "@/lib/budget/types"` | 2 |
| `src/lib/budget/use-budget.ts` | `import { sameExpense, sameIncome } from "@/lib/budget/budget-calculations"`; `  IncomeSource,` + `  Settlement,` (khối `import type {`); `    incomes: state.incomes,`; `    removeIncome,` + `    replaceBudget: persist,` | 3 |
| `src/features/settings/components/settings-view.tsx` | `  const { salaries, expenses, settlements, incomes, replaceBudget } = useBudget()` | 3 |
| `src/features/budget/components/budget-view.tsx` | `    incomes,` + `    hydrated,`; `    removeIncome,` + `  } = useBudget()` | 8 |

Hai chỗ chèn neo vào dòng Plan 7 KHÔNG đụng nhưng vị trí kết quả phụ thuộc Plan 7: `interface RecurringExpense` chèn trước `type SettlementDirection = …` (tức ngay sau `interface Income` của Plan 7), `recurringExpenseSchema` chèn trước comment `// expenses/settlements là lịch sử tích luỹ dài hạn …` (tức ngay sau `incomeSchema`). Mọi đoạn "cũ" trong file test đều là dòng Plan 7 không đụng; test mới của file có sẵn được thêm vào CUỐI file (sau describe Plan 7 đã thêm) hoặc chèn quanh 1 test có sẵn.

---

### Task 1: Dữ liệu — mẫu khoản định kỳ và `Expense.recurringId`

**Files:**
- Modify: `src/lib/budget/types.ts`
- Modify: `src/lib/budget/budget-storage.ts`
- Modify: `src/lib/budget/budget-calculations.ts` (chỉ `sameExpense`)
- Modify: `src/lib/data-transfer.ts`
- Test: `src/lib/__tests__/budget/budget-storage.test.ts`, `src/lib/__tests__/budget/budget-calculations.test.ts`, `src/lib/__tests__/data-transfer.test.ts`

**Interfaces:**
```ts
interface Expense { id; dayKey; amount; note?; tag; card?: CardLink; recurringId?: number } // types.ts
interface RecurringExpense { id: number; name: string; amount: number; tag: TagSnapshot | null; dueDay?: number }
interface BudgetState { salaries; expenses; settlements; incomes; recurring: RecurringExpense[] } // budget-storage.ts
const DEFAULT_BUDGET_STATE = { salaries: [], expenses: [], settlements: [], incomes: [], recurring: [] }
function sameExpense(a: Expense, b: Expense): boolean // so thêm recurringId
```

- [ ] **Step 1: Viết test thất bại**

(a) `src/lib/__tests__/budget/budget-storage.test.ts` — fixture `Required<Expense>` của test `"keeps every field of an expense, including the note and tag, through a stored round trip"` (comment của nó đòi đổi theo mỗi khi `Expense` có thêm trường):

```ts
      card: { kind: "swipe", cardName: "Visa" },
    }
    const state = { ...DEFAULT_BUDGET_STATE, expenses: [expense] }
```
→
```ts
      card: { kind: "swipe", cardName: "Visa" },
      recurringId: 3,
    }
    const state = { ...DEFAULT_BUDGET_STATE, expenses: [expense] }
```

Thêm vào cuối file:

```ts
describe("recurring expenses", () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  const rentTag = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }
  const rent = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: rentTag, dueDay: 5 }
  const internet = { id: 2, name: "Internet", amount: 250_000, tag: null }

  it("keeps recurring expenses and the recurringId of an expense through a stored round trip", () => {
    const expenses: Expense[] = [
      { id: 1, dayKey: "2026-09-05", amount: 3_000_000, note: "Tiền nhà", tag: rentTag, recurringId: 1 },
    ]
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, recurring: [rent, internet], expenses })

    expect(getStoredBudget().recurring).toEqual([rent, internet])
    expect(getStoredBudget().expenses).toEqual(expenses)
  })

  it("reads budget data saved before recurring expenses existed", () => {
    const old = { id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }
    window.localStorage.setItem(BUDGET_STORAGE_KEY, JSON.stringify({ salaries: [], expenses: [old], settlements: [] }))

    const read = getStoredBudget()
    expect(read.recurring).toEqual([])
    expect(read.expenses).toEqual([old])
    expect(read.expenses[0]).not.toHaveProperty("recurringId")
  })

  it("drops only a malformed template, and only a bad due day or recurringId rather than the whole record", () => {
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_BUDGET_STATE,
        recurring: [
          rent,
          { id: 2, name: "   ", amount: 100_000, tag: null },
          { id: 3, name: "Điện", amount: 0, tag: null },
          { id: 4, name: "Nước", amount: 1.5, tag: null },
          { id: 5, name: "Internet", amount: 250_000, tag: null, dueDay: 32 },
          { id: 6, name: "Gym", amount: 500_000, tag: null, dueDay: 0 },
        ],
        expenses: [{ id: 1, dayKey: "2026-09-05", amount: 3_000_000, tag: null, recurringId: "1" }],
      })
    )

    const read = getStoredBudget()
    expect(read.recurring).toEqual([
      rent,
      { id: 5, name: "Internet", amount: 250_000, tag: null },
      { id: 6, name: "Gym", amount: 500_000, tag: null },
    ])
    expect(read.recurring[1].dueDay).toBeUndefined()
    expect(read.expenses).toEqual([{ id: 1, dayKey: "2026-09-05", amount: 3_000_000, tag: null }])
  })
})
```

(b) `src/lib/__tests__/budget/budget-calculations.test.ts` — trong test cuối của `describe("sameExpense")`:

```ts
    expect(sameExpense(opened, { ...opened, card: { kind: "swipe", cardName: "Master" } })).toBe(false)
```
→
```ts
    expect(sameExpense(opened, { ...opened, card: { kind: "swipe", cardName: "Master" } })).toBe(false)
    expect(sameExpense(opened, { ...opened, recurringId: 1 })).toBe(false)
```

(c) `src/lib/__tests__/data-transfer.test.ts` — trong `describe("isSnapshotEmpty")`, chèn ngay trước test `"reads a fresh device as empty"`:

```ts
  it("reads a fresh device as empty", () => {
```
→
```ts
  it("counts recurring expense templates as data", () => {
    const rent = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: null, dueDay: 5 }

    expect(isSnapshotEmpty({ ...EMPTY, budget: { ...DEFAULT_BUDGET_STATE, recurring: [rent] } })).toBe(false)
  })

  it("reads a fresh device as empty", () => {
```

và trong `describe("parseImportPayload")`, chèn ngay trước test `"keeps each expense's card link when restoring a budget section"`:

```ts
  it("keeps each expense's card link when restoring a budget section", () => {
```
→
```ts
  it("restores recurring expense templates, and reads a copy made before they existed", () => {
    const rent = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: null, dueDay: 5 }
    const recorded = { id: 1, dayKey: "2026-09-05", amount: 3_000_000, note: "Tiền nhà", tag: null, recurringId: 1 }
    const withRecurring = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        budget: { ...DEFAULT_BUDGET_STATE, recurring: [rent], expenses: [recorded] },
      })
    )
    const older = parseImportPayload(
      JSON.stringify({
        version: EXPORT_VERSION,
        budget: {
          salaries: [],
          expenses: [{ id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }],
          settlements: [],
        },
      })
    )

    expect(withRecurring.ok && withRecurring.data.budget.recurring).toEqual([rent])
    expect(withRecurring.ok && withRecurring.data.budget.expenses).toEqual([recorded])
    expect(older.ok && older.data.budget.recurring).toEqual([])
    expect(older.ok && older.data.budget.expenses).toEqual([{ id: 1, dayKey: "2026-09-01", amount: 50_000, tag: null }])
  })

  it("keeps each expense's card link when restoring a budget section", () => {
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/budget-storage.test.ts src/lib/__tests__/budget/budget-calculations.test.ts src/lib/__tests__/data-transfer.test.ts`
Expected: FAIL — 7 test (Vitest không kiểm kiểu nên lỗi TS của fixture chưa chặn gì; test đỏ vì kỳ vọng):
- `"keeps every field of an expense…"`: `expected {…} to deeply equal {…}` — schema chưa có `recurringId` nên lần đọc lại làm rụng trường đó.
- 3 test của `describe("recurring expenses")`: `getStoredBudget().recurring` là `undefined` (`expected undefined to deeply equal […]`).
- test `sameExpense`: `expected true to be false` ở dòng `recurringId: 1`.
- `"counts recurring expense templates as data"`: `expected true to be false`.
- `"restores recurring expense templates, and reads a copy made before they existed"`: `expected undefined to deeply equal […]`.

- [ ] **Step 3: Sửa code**

(a) `src/lib/budget/types.ts` — `Expense` thêm trường cuối:

```ts
  card?: CardLink
}
```
→
```ts
  card?: CardLink
  // Khoản chi này được ghi từ khoản định kỳ có id này — để biết mẫu đó "đã ghi" tháng nào. Xoá mẫu thì gỡ trường này.
  recurringId?: number
}
```

Kiểu mẫu đặt ngay sau khối `interface Income { … }` của Plan 7, tức ngay trước `SettlementDirection`:

```ts
type SettlementDirection = "deposit" | "withdraw"
```
→
```ts
// Mẫu 1 khoản chi lặp lại mỗi tháng (tiền nhà, internet, gói đăng ký…) — KHÔNG phải khoản chi: mỗi tháng người dùng
// bấm "Ghi" mới thành 1 khoản chi hôm nay (mang `recurringId`). Không gắn thẻ tín dụng.
interface RecurringExpense {
  id: number
  name: string
  // Số tiền điền sẵn lúc ghi — sửa được ở từng lần ghi (hoá đơn điện/nước đổi mỗi tháng).
  amount: number
  tag: TagSnapshot | null
  // Ngày hạn trong tháng (1–31); tháng ngắn hơn thì hạn là ngày cuối tháng. Không có thì không bao giờ "Đến hạn".
  dueDay?: number
}

type SettlementDirection = "deposit" | "withdraw"
```

Khối export (dòng `  Income,` do Plan 7 thêm):

```ts
  Income,
  Settlement,
```
→
```ts
  Income,
  RecurringExpense,
  Settlement,
```

(b) `src/lib/budget/budget-storage.ts` — import (văn bản Plan 7):

```ts
import type { Expense, Income, MonthlySalary, Settlement } from "@/lib/budget/types"
```
→
```ts
import type { Expense, Income, MonthlySalary, RecurringExpense, Settlement } from "@/lib/budget/types"
```

```ts
  incomes: Income[]
}
```
→
```ts
  incomes: Income[]
  recurring: RecurringExpense[]
}
```

```ts
const DEFAULT_BUDGET_STATE: BudgetState = { salaries: [], expenses: [], settlements: [], incomes: [] }
```
→
```ts
const DEFAULT_BUDGET_STATE: BudgetState = { salaries: [], expenses: [], settlements: [], incomes: [], recurring: [] }
```

`expenseSchema` — `recurringId` hỏng (chuỗi, null…) chỉ mất liên kết, không mất khoản chi (như `card`):

```ts
  card: cardLinkSchema.optional().catch(undefined),
```
→
```ts
  card: cardLinkSchema.optional().catch(undefined),
  recurringId: z.number().optional().catch(undefined),
```

Schema mẫu ngay sau `incomeSchema` của Plan 7, tức ngay trước comment của `parseBudgetState`:

```ts
// expenses/settlements là lịch sử tích luỹ dài hạn — 1 bản ghi hỏng chỉ bị bỏ riêng nó (safeArray),
```
→
```ts
// Mẫu khoản chi định kỳ — bản ghi dữ liệu người dùng tự nhập: tên rỗng hay số tiền không phải số nguyên dương thì bỏ
// riêng mẫu đó; hạn hỏng (ngoài 1–31, số lẻ) chỉ mất hạn, không mất cả mẫu.
const recurringExpenseSchema: z.ZodType<RecurringExpense> = z.object({
  id: z.number(),
  name: z.string().refine((name) => name.trim() !== ""),
  amount: z.number().int().positive(),
  tag: tagSnapshotSchema.nullable(),
  dueDay: z.number().int().min(1).max(31).optional().catch(undefined),
})

// expenses/settlements là lịch sử tích luỹ dài hạn — 1 bản ghi hỏng chỉ bị bỏ riêng nó (safeArray),
```

```ts
    incomes: safeArray(incomeSchema, parsed.incomes),
```
→
```ts
    incomes: safeArray(incomeSchema, parsed.incomes),
    recurring: safeArray(recurringExpenseSchema, parsed.recurring),
```

(c) `src/lib/budget/budget-calculations.ts` — `sameExpense` so thêm `recurringId` (hộp sửa/xoá 1 khoản chi mà tab khác vừa gỡ liên kết mẫu — vì xoá mẫu — thì từ chối như mọi thay đổi khác):

```ts
    a.card?.cardName === b.card?.cardName
  )
```
→
```ts
    a.card?.cardName === b.card?.cardName &&
    a.recurringId === b.recurringId
  )
```

(d) `src/lib/data-transfer.ts` — trong `isSnapshotEmpty` (mẫu là dữ liệu người dùng tự nhập: máy chỉ có mẫu mà bị coi là trống thì Tổng quan mời "Khôi phục dữ liệu", nạp vào là mất mẫu):

```ts
    budget.incomes.length === 0 &&
```
→
```ts
    budget.incomes.length === 0 &&
    budget.recurring.length === 0 &&
```

(e) Tìm chỗ dựng `BudgetState` thiếu `recurring`: chạy `npx tsc --noEmit`.
Expected: sạch — literal `BudgetState` dựng tay duy nhất (test `"shows a spending-anomaly insight and dismisses it correctly"` trong `src/features/overview/__tests__/components/overview-view.test.tsx`) đã được Plan 7 đổi sang `...DEFAULT_BUDGET_STATE`, còn fixture `Required<Expense>` đã có `recurringId` từ Step 1. Nếu còn lỗi `Property 'recurring' is missing … 'BudgetState'` ở file nào: thêm `...DEFAULT_BUDGET_STATE,` vào đúng literal đó (không thêm `recurring: []` tay; file chưa import thì import `DEFAULT_BUDGET_STATE` từ `@/lib/budget/budget-storage`), chạy lại tới khi sạch, và thêm file đó vào lệnh `git add` ở Step 5.

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget/budget-storage.test.ts src/lib/__tests__/budget/budget-calculations.test.ts src/lib/__tests__/data-transfer.test.ts src/lib/__tests__/budget/use-budget.test.ts`
Expected: PASS. Test cũ `"fills in defaults for any section missing from the file"` và `"falls back to defaults when localStorage is empty"` vẫn xanh vì cả 2 phía cùng có `recurring: []`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/types.ts src/lib/budget/budget-storage.ts src/lib/budget/budget-calculations.ts src/lib/data-transfer.ts src/lib/__tests__/budget/budget-storage.test.ts src/lib/__tests__/budget/budget-calculations.test.ts src/lib/__tests__/data-transfer.test.ts
git commit -m "feat: add recurring expense templates to budget data"
```

---

### Task 2: Tính mẫu nào đã ghi / đến hạn trong tháng

**Files:**
- Modify: `src/lib/budget/budget-calculations.ts`
- Create: `src/features/budget/recurring-tag.ts`
- Test: `src/lib/__tests__/budget/budget-calculations.test.ts`, `src/features/budget/__tests__/recurring-tag.test.ts` (mới)

**Interfaces:**
```ts
function sameRecurring(a: RecurringExpense, b: RecurringExpense): boolean
function recordedFromRecurring(expenses: Expense[], recurringId: number, month: string): Expense | null
interface RecurringStatus { template: RecurringExpense; recorded: Expense | null; due: boolean }
function recurringStatusForMonth(
  recurring: RecurringExpense[],
  expenses: Expense[],
  month: string,
  today: string
): RecurringStatus[]
// src/features/budget/recurring-tag.ts — chỉ trang Chi tiêu dùng (hộp Ghi, dòng mẫu)
function resolveRecurringTag(tag: TagSnapshot | null, tags: BudgetTag[]): TagSnapshot | null
```

Quy tắc: `recorded` = khoản chi sớm nhất trong `month` mang `recurringId` của mẫu (cùng ngày thì id nhỏ); `due` = chưa ghi && có `dueDay` && `today` thuộc `month` && ngày của `today` ≥ `min(dueDay, số ngày của tháng)`; xếp theo `dueDay` tăng dần, mẫu không có hạn xuống cuối, cùng hạn thì `name.localeCompare(…, "vi")`.

- [ ] **Step 1: Viết test thất bại**

(a) `src/lib/__tests__/budget/budget-calculations.test.ts` — import (neo dòng đóng của câu import; Plan 7 đã thêm tên vào giữa câu này nên không neo tên cuối):

```ts
} from "@/lib/budget/budget-calculations"
```
→
```ts
  sameRecurring,
  recordedFromRecurring,
  recurringStatusForMonth,
} from "@/lib/budget/budget-calculations"
```

Thêm vào cuối file (`TAG_RENT`, `TAG_SHOPPING`, `expense()` là fixture cấp module có sẵn):

```ts
describe("sameRecurring", () => {
  const rent = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: TAG_RENT, dueDay: 5 }

  it("matches a copy of the same template", () => {
    expect(sameRecurring(rent, { ...rent, tag: { ...TAG_RENT } })).toBe(true)
  })

  it("tells apart a template edited elsewhere or a new one that reused the id", () => {
    expect(sameRecurring(rent, { ...rent, id: 2 })).toBe(false)
    expect(sameRecurring(rent, { ...rent, name: "Tiền phòng" })).toBe(false)
    expect(sameRecurring(rent, { ...rent, amount: 3_200_000 })).toBe(false)
    expect(sameRecurring(rent, { ...rent, dueDay: undefined })).toBe(false)
    expect(sameRecurring(rent, { ...rent, tag: null })).toBe(false)
    expect(sameRecurring(rent, { ...rent, tag: TAG_SHOPPING })).toBe(false)
  })
})

describe("recordedFromRecurring", () => {
  it("finds the earliest expense recorded from the template in the month", () => {
    const expenses = [
      expense({ id: 5, dayKey: "2026-09-20", recurringId: 1 }),
      expense({ id: 4, dayKey: "2026-09-03", recurringId: 1 }),
      expense({ id: 3, dayKey: "2026-09-03", recurringId: 1 }),
      expense({ id: 2, dayKey: "2026-08-02", recurringId: 1 }),
      expense({ id: 1, dayKey: "2026-09-01", recurringId: 2 }),
    ]

    expect(recordedFromRecurring(expenses, 1, "2026-09")).toBe(expenses[2])
    expect(recordedFromRecurring(expenses, 1, "2026-08")).toBe(expenses[3])
    expect(recordedFromRecurring(expenses, 1, "2026-10")).toBeNull()
    expect(recordedFromRecurring(expenses, 3, "2026-09")).toBeNull()
  })
})

describe("recurringStatusForMonth", () => {
  const RENT = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: TAG_RENT, dueDay: 5 }
  const NETFLIX = { id: 2, name: "Netflix", amount: 260_000, tag: null, dueDay: 15 }
  const INTERNET = { id: 3, name: "Internet", amount: 250_000, tag: null, dueDay: 15 }
  const GYM = { id: 4, name: "Gym", amount: 500_000, tag: null }
  const POWER = { id: 5, name: "Điện nước", amount: 400_000, tag: null, dueDay: 31 }
  const TEMPLATES = [GYM, POWER, NETFLIX, RENT, INTERNET]

  function dueNames(month: string, today: string, expenses: Expense[] = []): string[] {
    return recurringStatusForMonth(TEMPLATES, expenses, month, today)
      .filter((s) => s.due)
      .map((s) => s.template.name)
  }

  it("lists templates by due day, those without one last, and by name within the same day", () => {
    const statuses = recurringStatusForMonth(TEMPLATES, [], "2026-09", "2026-09-01")

    expect(statuses.map((s) => s.template.name)).toEqual(["Tiền nhà", "Internet", "Netflix", "Điện nước", "Gym"])
  })

  it("marks a template recorded by the earliest expense carrying its id this month, never due", () => {
    const expenses = [
      expense({ id: 9, dayKey: "2026-09-12", recurringId: 1 }),
      expense({ id: 8, dayKey: "2026-09-04", recurringId: 1 }),
      // Ghi tháng 8 — không làm Netflix "đã ghi" tháng 9.
      expense({ id: 7, dayKey: "2026-08-04", recurringId: 2 }),
    ]
    const statuses = recurringStatusForMonth(TEMPLATES, expenses, "2026-09", "2026-09-20")

    expect(statuses.find((s) => s.template.id === 1)).toEqual({ template: RENT, recorded: expenses[1], due: false })
    expect(statuses.find((s) => s.template.id === 2)).toEqual({ template: NETFLIX, recorded: null, due: true })
  })

  it("is due from the due day on while not recorded, and never without a due day", () => {
    expect(dueNames("2026-09", "2026-09-04")).toEqual([])
    expect(dueNames("2026-09", "2026-09-05")).toEqual(["Tiền nhà"])
    expect(dueNames("2026-09", "2026-09-15")).toEqual(["Tiền nhà", "Internet", "Netflix"])
    expect(dueNames("2026-09", "2026-09-15", [expense({ id: 1, dayKey: "2026-09-02", recurringId: 1 })])).toEqual([
      "Internet",
      "Netflix",
    ])
  })

  it("treats a due day past the end of the month as the last day of that month", () => {
    expect(dueNames("2026-09", "2026-09-29")).not.toContain("Điện nước")
    expect(dueNames("2026-09", "2026-09-30")).toContain("Điện nước")
    expect(dueNames("2027-02", "2027-02-28")).toContain("Điện nước")
  })

  it("marks nothing due when today is not in the month", () => {
    expect(dueNames("2026-08", "2026-09-20")).toEqual([])
  })
})
```

(b) Tạo `src/features/budget/__tests__/recurring-tag.test.ts`:

```ts
import { describe, it, expect } from "vitest"

import { resolveRecurringTag } from "../recurring-tag"
import type { BudgetTag } from "@/lib/settings/settings-storage"

const TAGS: BudgetTag[] = [
  { label: "Tiền trọ", emoji: "🏡", desc: "", tint: "#E7F6EF", on: true },
  { label: "Cà phê", emoji: "☕", desc: "", tint: "#EAF1FE", on: false },
]

describe("resolveRecurringTag", () => {
  it("takes the current emoji and colour of an active tag with the same label", () => {
    const stored = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }

    expect(resolveRecurringTag(stored, TAGS)).toEqual({ label: "Tiền trọ", emoji: "🏡", tint: "#E7F6EF" })
  })

  it("keeps the template's own snapshot when the tag is turned off or gone from Settings", () => {
    const coffee = { label: "Cà phê", emoji: "🧋", tint: "#FFF0B8" }
    const gone = { label: "Đã xoá", emoji: "🗑️", tint: "#F2E9DC" }

    expect(resolveRecurringTag(coffee, TAGS)).toBe(coffee)
    expect(resolveRecurringTag(gone, TAGS)).toBe(gone)
  })

  it("keeps an untagged template untagged", () => {
    expect(resolveRecurringTag(null, TAGS)).toBeNull()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/budget-calculations.test.ts src/features/budget/__tests__/recurring-tag.test.ts`
Expected: FAIL — 8 test mới của `budget-calculations.test.ts`: `TypeError: (0 , sameRecurring) is not a function` (tương tự `recordedFromRecurring`, `recurringStatusForMonth`); `recurring-tag.test.ts`: `Failed to resolve import "../recurring-tag"`. Test cũ vẫn xanh.

- [ ] **Step 3: Sửa code**

(a) `src/lib/budget/budget-calculations.ts` — import:

```ts
import { dayKeyFromIso, isMonthKey, monthKeyFromDayKey } from "@/lib/date"
```
→
```ts
import { dayKeyFromIso, daysInMonth, isMonthKey, monthKeyFromDayKey } from "@/lib/date"
```

(văn bản Plan 7:)

```ts
import type { Expense, Income, MonthlySalary, Settlement } from "@/lib/budget/types"
```
→
```ts
import type { Expense, Income, MonthlySalary, RecurringExpense, Settlement } from "@/lib/budget/types"
```

3 hàm + kiểu, ngay trước khai báo `SettlementListItem` (sau `sameExpense`):

```ts
type SettlementListItem = Settlement & { dayKey: string; fundDeleted: boolean }
```
→
```ts
// Như sameExpense, cho hộp sửa / xác nhận xoá / ghi của 1 khoản định kỳ: cùng id mà khác nội dung là mẫu đã bị sửa ở
// nơi khác, hay 1 mẫu mới lấy lại id của mẫu đã xoá (nextId = id lớn nhất + 1).
function sameRecurring(a: RecurringExpense, b: RecurringExpense): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.amount === b.amount &&
    a.dueDay === b.dueDay &&
    a.tag?.label === b.tag?.label &&
    a.tag?.emoji === b.tag?.emoji &&
    a.tag?.tint === b.tag?.tint
  )
}

// Khoản chi ghi từ khoản định kỳ `recurringId` trong `month`; có nhiều (vd. 2 máy cùng ghi rồi đồng bộ) thì lấy khoản
// sớm nhất, cùng ngày thì id nhỏ (ghi trước). null: tháng đó chưa ghi.
function recordedFromRecurring(expenses: Expense[], recurringId: number, month: string): Expense | null {
  let first: Expense | null = null
  for (const e of expenses) {
    if (e.recurringId !== recurringId || monthKeyFromDayKey(e.dayKey) !== month) continue
    if (!first || e.dayKey < first.dayKey || (e.dayKey === first.dayKey && e.id < first.id)) first = e
  }
  return first
}

interface RecurringStatus {
  template: RecurringExpense
  // Khoản chi đã ghi từ mẫu trong tháng (sớm nhất); null = chưa ghi.
  recorded: Expense | null
  // Chưa ghi mà hôm nay đã tới hoặc qua ngày hạn của tháng.
  due: boolean
}

// Mẫu không có hạn xếp sau mọi ngày 1–31.
const NO_DUE_DAY_ORDER = 32

// Trạng thái từng khoản định kỳ trong `month`, tính lại từ khoản chi mang recurringId (không lưu cờ "đã ghi" trên mẫu):
// xoá khoản chi đã ghi thì mẫu tự về "chưa ghi". Hạn 31 ở tháng 30 ngày (hay 29–31 ở tháng 2) là ngày cuối tháng.
// `today` không thuộc `month` thì không mẫu nào "Đến hạn". Xếp theo hạn tăng dần, mẫu không có hạn xuống cuối, cùng
// hạn thì theo tên.
function recurringStatusForMonth(
  recurring: RecurringExpense[],
  expenses: Expense[],
  month: string,
  today: string
): RecurringStatus[] {
  const lastDay = daysInMonth(month)
  const todayInMonth = monthKeyFromDayKey(today) === month
  const todayDate = Number(today.split("-")[2])
  return recurring
    .map((template) => {
      const recorded = recordedFromRecurring(expenses, template.id, month)
      const due =
        recorded === null &&
        template.dueDay !== undefined &&
        todayInMonth &&
        todayDate >= Math.min(template.dueDay, lastDay)
      return { template, recorded, due }
    })
    .sort(
      (a, b) =>
        (a.template.dueDay ?? NO_DUE_DAY_ORDER) - (b.template.dueDay ?? NO_DUE_DAY_ORDER) ||
        a.template.name.localeCompare(b.template.name, "vi")
    )
}

type SettlementListItem = Settlement & { dayKey: string; fundDeleted: boolean }
```

Export (neo đầu khối export — Plan 7 thêm 4 tên sau `  hasSalaryRecord,`, không đụng 2 dòng này):

```ts
  countedAmount,
  sameExpense,
```
→
```ts
  countedAmount,
  sameExpense,
  sameRecurring,
  recordedFromRecurring,
  recurringStatusForMonth,
```

```ts
  type TagBreakdownEntry,
```
→
```ts
  type RecurringStatus,
  type TagBreakdownEntry,
```

(b) Tạo `src/features/budget/recurring-tag.ts`:

```ts
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { TagSnapshot } from "@/lib/budget/types"

// Nhãn của khoản chi ghi từ 1 khoản định kỳ. Mẫu lưu bản chụp nhãn lúc tạo/sửa mẫu; tới lúc ghi, nhãn cùng tên còn bật
// trong Cài đặt thì chụp bản hiện tại (emoji/màu đổi sau khi tạo mẫu) — như 1 khoản chi ghi tay hôm nay. Nhãn đã tắt
// hay đã xoá thì giữ bản chụp của mẫu: khoản chi vẫn mang đúng nhãn người dùng đã chọn cho mẫu.
function resolveRecurringTag(tag: TagSnapshot | null, tags: BudgetTag[]): TagSnapshot | null {
  if (!tag) return null
  const active = tags.find((t) => t.on && t.label === tag.label)
  return active ? { label: active.label, emoji: active.emoji, tint: active.tint } : tag
}

export { resolveRecurringTag }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget/budget-calculations.test.ts src/features/budget/__tests__/recurring-tag.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/budget-calculations.ts src/features/budget/recurring-tag.ts src/lib/__tests__/budget/budget-calculations.test.ts src/features/budget/__tests__/recurring-tag.test.ts
git commit -m "feat: work out which recurring expenses are recorded or due this month"
```

---

### Task 3: `useBudget` — thêm / sửa / xoá mẫu; "Xoá toàn bộ" đếm mẫu

**Files:**
- Modify: `src/lib/budget/use-budget.ts`
- Modify: `src/features/settings/components/settings-view.tsx`
- Test: `src/lib/__tests__/budget/use-budget.test.ts`, `src/features/settings/__tests__/components/settings-view.test.tsx`

**Interfaces:**
```ts
type RecurringExpenseInput = Omit<RecurringExpense, "id"> // nội bộ use-budget.ts
// useBudget() trả thêm:
recurring: RecurringExpense[]
addRecurring: (input: RecurringExpenseInput) => boolean
updateRecurring: (opened: RecurringExpense, input: RecurringExpenseInput) => boolean
removeRecurring: (opened: RecurringExpense) => boolean
```

Hợp đồng: đọc tươi `getStoredBudget()` (kể cả `nextId(current.recurring)`); sửa/xoá tra id rồi so `sameRecurring` với bản đang lưu (`findOpenedRecurring`) — không còn: toast "Không tìm thấy khoản định kỳ này nữa."; lệch: toast "Khoản định kỳ này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất."; ghi lỗi: toast lỗi, trả `false`, state giữ nguyên; xoá mẫu gỡ `recurringId` khỏi các khoản chi đã ghi từ nó trong CÙNG 1 lần `persist` (Q5-A). Mẫu dựng tường minh từng trường (`recurringFrom`), không spread input.

- [ ] **Step 1: Viết test thất bại**

(a) `src/lib/__tests__/budget/use-budget.test.ts` — thêm vào cuối file (sau describe `"useBudget — khoản thu ngoài lương"` của Plan 7; mọi import cần dùng đã có sẵn):

```ts
describe("useBudget — khoản chi định kỳ", () => {
  const TAG_RENT = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }
  const RENT = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: TAG_RENT, dueDay: 5 }
  const INTERNET = { id: 2, name: "Internet", amount: 250_000, tag: null }
  const OLDER: Expense = { id: 1, dayKey: "2026-09-01", amount: 30_000, tag: null }
  // Khoản chi đã ghi từ mẫu Tiền nhà tháng 9.
  const RENT_PAID: Expense = {
    id: 2,
    dayKey: "2026-09-05",
    amount: 3_000_000,
    note: "Tiền nhà",
    tag: TAG_RENT,
    recurringId: 1,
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

  function failNextWrite() {
    return vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, recurring: [RENT, INTERNET], expenses: [OLDER] })
  })

  it("adds a template with an id after those saved elsewhere, and says so", async () => {
    const result = await renderBudget()
    // Tab khác vừa thêm mẫu id 3 — hook ở tab này chưa kịp đọc lại.
    const netflix = { id: 3, name: "Netflix", amount: 260_000, tag: null }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...getStoredBudget(), recurring: [RENT, INTERNET, netflix] })
    )

    const ok = run(() => result.current.addRecurring({ name: "Gym", amount: 500_000, tag: null, dueDay: 10 }))

    expect(ok).toBe(true)
    const gym = { id: 4, name: "Gym", amount: 500_000, tag: null, dueDay: 10 }
    expect(getStoredBudget().recurring).toEqual([RENT, INTERNET, netflix, gym])
    expect(result.current.recurring).toEqual([RENT, INTERNET, netflix, gym])
    expect(toast.success).toHaveBeenCalledWith("Đã thêm khoản định kỳ")
  })

  it("keeps the list as it was when a new template cannot be saved", async () => {
    const result = await renderBudget()
    const spy = failNextWrite()

    const ok = run(() => result.current.addRecurring({ name: "Gym", amount: 500_000, tag: null }))
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().recurring).toEqual([RENT, INTERNET])
    expect(result.current.recurring).toEqual([RENT, INTERNET])
    expect(toast.error).toHaveBeenCalledWith("Không thể thêm khoản định kỳ. Vui lòng thử lại.")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("edits a template, leaving the expenses already recorded from it untouched", async () => {
    setStoredBudget({ ...getStoredBudget(), expenses: [RENT_PAID, OLDER] })
    const result = await renderBudget()

    const ok = run(() => result.current.updateRecurring(RENT, { name: "Tiền phòng", amount: 3_200_000, tag: TAG_RENT }))

    expect(ok).toBe(true)
    const stored = getStoredBudget()
    expect(stored.recurring).toEqual([{ id: 1, name: "Tiền phòng", amount: 3_200_000, tag: TAG_RENT }, INTERNET])
    // Bỏ trống ô hạn là bỏ hạn.
    expect(stored.recurring[0]).not.toHaveProperty("dueDay")
    expect(stored.expenses).toEqual([RENT_PAID, OLDER])
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật khoản định kỳ")
  })

  it("refuses to edit or delete a template that changed or was deleted elsewhere", async () => {
    const result = await renderBudget()
    const edit = { name: "Tiền nhà", amount: 3_200_000, tag: TAG_RENT }
    act(() => setStoredBudget({ ...getStoredBudget(), recurring: [{ ...RENT, amount: 3_500_000 }, INTERNET] }))

    expect(run(() => result.current.updateRecurring(RENT, edit))).toBe(false)
    expect(run(() => result.current.removeRecurring(RENT))).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Khoản định kỳ này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    expect(getStoredBudget().recurring).toEqual([{ ...RENT, amount: 3_500_000 }, INTERNET])

    act(() => setStoredBudget({ ...getStoredBudget(), recurring: [INTERNET] }))
    expect(run(() => result.current.updateRecurring(RENT, edit))).toBe(false)
    expect(run(() => result.current.removeRecurring(RENT))).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy khoản định kỳ này nữa.")
    expect(getStoredBudget().recurring).toEqual([INTERNET])
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("deletes a template and unlinks its recorded expenses, keeping them, in one write", async () => {
    const internetPaid: Expense = { id: 3, dayKey: "2026-09-06", amount: 250_000, tag: null, recurringId: 2 }
    setStoredBudget({ ...getStoredBudget(), expenses: [internetPaid, RENT_PAID, OLDER] })
    const result = await renderBudget()
    const spy = vi.spyOn(Storage.prototype, "setItem")

    const ok = run(() => result.current.removeRecurring(RENT))

    expect(spy).toHaveBeenCalledTimes(1)
    spy.mockRestore()
    expect(ok).toBe(true)
    const stored = getStoredBudget()
    expect(stored.recurring).toEqual([INTERNET])
    expect(stored.expenses).toEqual([
      internetPaid,
      { id: 2, dayKey: "2026-09-05", amount: 3_000_000, note: "Tiền nhà", tag: TAG_RENT },
      OLDER,
    ])
    expect(stored.expenses[1]).not.toHaveProperty("recurringId")
    expect(toast.success).toHaveBeenCalledWith("Đã xoá khoản định kỳ")
  })

  it("does not count the deleted template's expenses for a new template that reuses its id", async () => {
    const internetPaid: Expense = { id: 3, dayKey: "2026-09-06", amount: 250_000, tag: null, recurringId: 2 }
    setStoredBudget({ ...getStoredBudget(), expenses: [internetPaid, OLDER] })
    const result = await renderBudget()

    run(() => result.current.removeRecurring(INTERNET))
    run(() => result.current.addRecurring({ name: "Netflix", amount: 260_000, tag: null }))

    // nextId = id lớn nhất + 1: Netflix lấy lại id 2 của Internet.
    expect(getStoredBudget().recurring).toEqual([RENT, { id: 2, name: "Netflix", amount: 260_000, tag: null }])
    expect(getStoredBudget().expenses.some((e) => e.recurringId === 2)).toBe(false)
  })

  it("keeps the template and its expenses linked when the delete cannot be saved", async () => {
    setStoredBudget({ ...getStoredBudget(), expenses: [RENT_PAID, OLDER] })
    const result = await renderBudget()
    const spy = failNextWrite()

    const ok = run(() => result.current.removeRecurring(RENT))
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().recurring).toEqual([RENT, INTERNET])
    expect(getStoredBudget().expenses).toEqual([RENT_PAID, OLDER])
    expect(result.current.recurring).toEqual([RENT, INTERNET])
    expect(toast.error).toHaveBeenCalledWith("Không thể xoá khoản định kỳ. Vui lòng thử lại.")
  })
})
```

(b) `src/features/settings/__tests__/components/settings-view.test.tsx` — thêm ngay sau test `"counts work tasks and standups too, since wiping deletes them"` (neo: kết thúc của test đó; test của Plan 7 nằm ngay sau và vẫn giữ nguyên):

```tsx
    expect(screen.getByText(/bản standup/)).toHaveTextContent("2 việc, 1 bản standup")
  })
```
→
```tsx
    expect(screen.getByText(/bản standup/)).toHaveTextContent("2 việc, 1 bản standup")
  })

  it("counts recurring expense templates too, since wiping deletes them", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      recurring: [
        { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: null, dueDay: 5 },
        { id: 2, name: "Internet", amount: 250_000, tag: null },
      ],
    })

    render(<SettingsView />)
    await waitFor(() => expect(screen.getByText("Module hiển thị")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá toàn bộ dữ liệu" }))

    expect(screen.queryByText("Không còn gì để xoá.")).not.toBeInTheDocument()
    expect(screen.getByText(/khoản chi định kỳ/)).toHaveTextContent("2 khoản chi định kỳ")
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/use-budget.test.ts src/features/settings/__tests__/components/settings-view.test.tsx`
Expected: FAIL — 7 test mới của hook: `TypeError: result.current.addRecurring is not a function` (hoặc `updateRecurring` / `removeRecurring`); test Cài đặt: `Unable to find an element with the text: /khoản chi định kỳ/`. Test cũ vẫn xanh.

- [ ] **Step 3: Sửa code**

(a) `src/lib/budget/use-budget.ts` — import (văn bản Plan 7):

```ts
import { sameExpense, sameIncome } from "@/lib/budget/budget-calculations"
```
→
```ts
import { sameExpense, sameIncome, sameRecurring } from "@/lib/budget/budget-calculations"
```

```ts
  IncomeSource,
  Settlement,
```
→
```ts
  IncomeSource,
  RecurringExpense,
  Settlement,
```

Kiểu input + 2 helper cấp module, ngay sau `findOpenedExpense` (neo dòng đầu comment của `applyFundDeltaSafely`):

```ts
// applySavingsFundDelta ghi thẳng finance-data nên có thể ném (localStorage đầy) — gói lại để
```
→
```ts
// Nội dung 1 khoản định kỳ ở hộp thêm/sửa — id do hook cấp.
type RecurringExpenseInput = Omit<RecurringExpense, "id">

// Như findOpenedExpense, cho hộp sửa / xác nhận xoá / ghi của 1 khoản định kỳ: tra theo id rồi so cả nội dung, lệch là
// từ chối — không sửa/xoá/ghi theo 1 mẫu người dùng chưa từng thấy (tab khác vừa sửa, hay xoá rồi 1 mẫu mới lấy lại id).
function findOpenedRecurring(recurring: RecurringExpense[], opened: RecurringExpense): RecurringExpense | null {
  const original = recurring.find((r) => r.id === opened.id)
  if (!original) {
    toast.error("Không tìm thấy khoản định kỳ này nữa.")
    return null
  }
  if (!sameRecurring(original, opened)) {
    toast.error("Khoản định kỳ này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")
    return null
  }
  return original
}

// Chỉ lấy đúng các trường của mẫu, không spread `input`: 1 trường lạ lọt vào sẽ được lưu theo.
function recurringFrom(id: number, input: RecurringExpenseInput): RecurringExpense {
  return { id, name: input.name, amount: input.amount, tag: input.tag, dueDay: input.dueDay }
}

// applySavingsFundDelta ghi thẳng finance-data nên có thể ném (localStorage đầy) — gói lại để
```

3 callback ngay sau `removeIncome` của Plan 7, tức ngay trước `  return {`:

```ts
  return {
    salaries: state.salaries,
```
→
```ts
  // Khoản định kỳ chỉ là MẪU: thêm/sửa/xoá mẫu không đụng nợ thẻ (mẫu không gắn thẻ), và không đổi khoản chi nào
  // trừ việc gỡ recurringId lúc xoá mẫu. Như khoản chi: trả true khi đã ghi xong, hộp chỉ đóng khi true; mọi nhánh lỗi
  // tự báo toast.

  const addRecurring = useCallback(
    (input: RecurringExpenseInput): boolean => {
      const current = getStoredBudget()
      try {
        persist({ ...current, recurring: [...current.recurring, recurringFrom(nextId(current.recurring), input)] })
      } catch {
        toast.error("Không thể thêm khoản định kỳ. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã thêm khoản định kỳ")
      return true
    },
    [persist]
  )

  // Sửa mẫu chỉ đổi các lần ghi SAU: khoản chi đã ghi giữ số tiền/nhãn/ghi chú của lúc ghi (như mọi khoản chi khác), vẫn
  // mang recurringId nên mẫu vẫn "Đã ghi" tháng này.
  const updateRecurring = useCallback(
    (opened: RecurringExpense, input: RecurringExpenseInput): boolean => {
      const current = getStoredBudget()
      const original = findOpenedRecurring(current.recurring, opened)
      if (!original) return false
      const edited = recurringFrom(original.id, input)
      try {
        persist({ ...current, recurring: current.recurring.map((r) => (r.id === original.id ? edited : r)) })
      } catch {
        toast.error("Không thể cập nhật khoản định kỳ. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã cập nhật khoản định kỳ")
      return true
    },
    [persist]
  )

  // Khoản chi đã ghi từ mẫu là tiền đã chi thật — giữ nguyên, chỉ gỡ recurringId trong CÙNG lần ghi: nextId = id lớn
  // nhất + 1 nên 1 mẫu thêm sau có thể lấy lại đúng id này và bị coi là "Đã ghi" nhờ khoản chi của mẫu đã xoá.
  const removeRecurring = useCallback(
    (opened: RecurringExpense): boolean => {
      const current = getStoredBudget()
      const original = findOpenedRecurring(current.recurring, opened)
      if (!original) return false
      try {
        persist({
          ...current,
          recurring: current.recurring.filter((r) => r.id !== original.id),
          expenses: current.expenses.map((e) => (e.recurringId === original.id ? { ...e, recurringId: undefined } : e)),
        })
      } catch {
        toast.error("Không thể xoá khoản định kỳ. Vui lòng thử lại.")
        return false
      }
      toast.success("Đã xoá khoản định kỳ")
      return true
    },
    [persist]
  )

  return {
    salaries: state.salaries,
```

Khối `return` (văn bản Plan 7):

```ts
    incomes: state.incomes,
```
→
```ts
    incomes: state.incomes,
    recurring: state.recurring,
```

```ts
    removeIncome,
    replaceBudget: persist,
```
→
```ts
    removeIncome,
    addRecurring,
    updateRecurring,
    removeRecurring,
    replaceBudget: persist,
```

(b) `src/features/settings/components/settings-view.tsx` — "Xoá toàn bộ" ghi `DEFAULT_BUDGET_STATE` nên đã xoá cả mẫu; comment trên `counts` đòi đếm đủ mọi thứ `wipeData` xoá. Destructure (văn bản Plan 7):

```tsx
  const { salaries, expenses, settlements, incomes, replaceBudget } = useBudget()
```
→
```tsx
  const { salaries, expenses, settlements, incomes, recurring, replaceBudget } = useBudget()
```

Đếm mẫu ngay trước dòng tất toán (tức ngay sau dòng `incomes.length ? …` của Plan 7):

```tsx
    settlements.length ? `${settlements.length} lần tất toán` : null,
```
→
```tsx
    recurring.length ? `${recurring.length} khoản chi định kỳ` : null,
    settlements.length ? `${settlements.length} lần tất toán` : null,
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget/use-budget.test.ts src/features/settings/__tests__/components/settings-view.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/use-budget.ts src/features/settings/components/settings-view.tsx src/lib/__tests__/budget/use-budget.test.ts src/features/settings/__tests__/components/settings-view.test.tsx
git commit -m "feat: add, edit and delete recurring expense templates"
```

---

### Task 4: `useBudget` — ghi 1 mẫu thành khoản chi, mỗi tháng 1 lần

**Files:**
- Modify: `src/lib/budget/use-budget.ts`
- Test: `src/lib/__tests__/budget/use-budget.test.ts`

**Interfaces:**
```ts
interface RecordRecurringInput { dayKey: string; amount: number; tag: Expense["tag"] } // nội bộ use-budget.ts
recordRecurring: (opened: RecurringExpense, input: RecordRecurringInput) => boolean
```

Hợp đồng: đọc tươi; mẫu không còn / đã đổi → từ chối như Task 3; tháng của `input.dayKey` đã có khoản chi mang `recurringId` của mẫu (kể cả tab khác vừa ghi trong lúc hộp ở tab này còn mở) → toast `"<tên>" đã ghi tháng này.`, trả `false`; ngược lại thêm khoản chi `{ id: nextId(current.expenses), dayKey, amount, note: tên mẫu, tag, recurringId }` lên ĐẦU danh sách (như `addExpense`), toast `Đã ghi "<tên>"`. Mẫu không đổi (số tiền sửa ở hộp chỉ cho lần ghi này). Không đụng nợ thẻ (Q2-A).

- [ ] **Step 1: Viết test thất bại**

`src/lib/__tests__/budget/use-budget.test.ts` — thêm vào cuối file:

```ts
describe("useBudget — ghi khoản chi định kỳ", () => {
  const TAG_RENT = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }
  const RENT = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: TAG_RENT, dueDay: 5 }
  const OLDER: Expense = { id: 1, dayKey: "2026-09-01", amount: 30_000, tag: null }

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

  beforeEach(() => {
    window.localStorage.clear()
    vi.clearAllMocks()
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, recurring: [RENT], expenses: [OLDER] })
  })

  it("records the template as an expense on the given day, with the amount and tag given, first in the list", async () => {
    const result = await renderBudget()

    const ok = run(() =>
      result.current.recordRecurring(RENT, { dayKey: "2026-09-05", amount: 3_100_000, tag: TAG_RENT })
    )

    expect(ok).toBe(true)
    const recorded = { id: 2, dayKey: "2026-09-05", amount: 3_100_000, note: "Tiền nhà", tag: TAG_RENT, recurringId: 1 }
    expect(getStoredBudget().expenses).toEqual([recorded, OLDER])
    expect(result.current.expenses).toEqual([recorded, OLDER])
    // Ghi số đã sửa chỉ cho lần này — mẫu giữ nguyên số tiền điền sẵn.
    expect(getStoredBudget().recurring).toEqual([RENT])
    expect(toast.success).toHaveBeenCalledWith('Đã ghi "Tiền nhà"')
  })

  it("refuses to record a template twice in a month, even when another tab recorded it a moment ago", async () => {
    const result = await renderBudget()
    // Tab khác vừa ghi Tiền nhà tháng này — tab này chưa kịp đọc lại nên vẫn hiện nút "Ghi".
    const fromOtherTab = {
      id: 2,
      dayKey: "2026-09-03",
      amount: 3_000_000,
      note: "Tiền nhà",
      tag: TAG_RENT,
      recurringId: 1,
    }
    window.localStorage.setItem(
      BUDGET_STORAGE_KEY,
      JSON.stringify({ ...getStoredBudget(), expenses: [fromOtherTab, OLDER] })
    )

    const ok = run(() =>
      result.current.recordRecurring(RENT, { dayKey: "2026-09-05", amount: 3_000_000, tag: TAG_RENT })
    )

    expect(ok).toBe(false)
    expect(getStoredBudget().expenses).toEqual([fromOtherTab, OLDER])
    expect(toast.error).toHaveBeenCalledWith('"Tiền nhà" đã ghi tháng này.')
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("records the template again in a new month", async () => {
    const august = { id: 2, dayKey: "2026-08-05", amount: 3_000_000, note: "Tiền nhà", tag: TAG_RENT, recurringId: 1 }
    setStoredBudget({ ...getStoredBudget(), expenses: [august, OLDER] })
    const result = await renderBudget()

    const ok = run(() =>
      result.current.recordRecurring(RENT, { dayKey: "2026-09-05", amount: 3_000_000, tag: TAG_RENT })
    )

    expect(ok).toBe(true)
    expect(getStoredBudget().expenses.map((e) => e.id)).toEqual([3, 2, 1])
  })

  it("refuses to record a template that changed or was deleted elsewhere", async () => {
    const result = await renderBudget()
    const input = { dayKey: "2026-09-05", amount: 3_000_000, tag: TAG_RENT }

    act(() => setStoredBudget({ ...getStoredBudget(), recurring: [{ ...RENT, name: "Tiền phòng" }] }))
    expect(run(() => result.current.recordRecurring(RENT, input))).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Khoản định kỳ này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.")

    act(() => setStoredBudget({ ...getStoredBudget(), recurring: [] }))
    expect(run(() => result.current.recordRecurring(RENT, input))).toBe(false)
    expect(toast.error).toHaveBeenCalledWith("Không tìm thấy khoản định kỳ này nữa.")

    expect(getStoredBudget().expenses).toEqual([OLDER])
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("keeps the expenses as they were when the record cannot be saved", async () => {
    const result = await renderBudget()
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
      throw new Error("QuotaExceededError")
    })

    const ok = run(() =>
      result.current.recordRecurring(RENT, { dayKey: "2026-09-05", amount: 3_000_000, tag: TAG_RENT })
    )
    spy.mockRestore()

    expect(ok).toBe(false)
    expect(getStoredBudget().expenses).toEqual([OLDER])
    expect(result.current.expenses).toEqual([OLDER])
    expect(toast.error).toHaveBeenCalledWith("Không thể ghi khoản chi. Vui lòng thử lại.")
    expect(toast.success).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/budget/use-budget.test.ts`
Expected: FAIL — 5 test mới: `TypeError: result.current.recordRecurring is not a function`. Test cũ (kể cả 7 test của Task 3) vẫn xanh.

- [ ] **Step 3: Sửa code**

`src/lib/budget/use-budget.ts` — import:

```ts
import { formatMonthKey } from "@/lib/date"
```
→
```ts
import { formatMonthKey, monthKeyFromDayKey } from "@/lib/date"
```

```ts
import { sameExpense, sameIncome, sameRecurring } from "@/lib/budget/budget-calculations"
```
→
```ts
import { recordedFromRecurring, sameExpense, sameIncome, sameRecurring } from "@/lib/budget/budget-calculations"
```

Kiểu input, ngay sau `RecurringExpenseInput` (Task 3):

```ts
type RecurringExpenseInput = Omit<RecurringExpense, "id">
```
→
```ts
type RecurringExpenseInput = Omit<RecurringExpense, "id">

// 1 lần ghi khoản định kỳ thành khoản chi: ngày (hôm nay), số tiền (sửa được — hoá đơn điện/nước đổi mỗi tháng) và
// nhãn đã giải theo Cài đặt lúc bấm.
interface RecordRecurringInput {
  dayKey: string
  amount: number
  tag: Expense["tag"]
}
```

Callback ngay sau `removeRecurring` (Task 3), tức ngay trước `  return {`:

```ts
  return {
    salaries: state.salaries,
```
→
```ts
  // Ghi 1 khoản định kỳ thành khoản chi vào `input.dayKey` (hôm nay). Đọc tươi nên thấy cả lần ghi tab khác vừa làm
  // trong lúc hộp ghi ở tab này còn mở: tháng đó đã có khoản chi của mẫu thì từ chối, không ghi tiền nhà 2 lần. Không
  // đụng nợ thẻ: mẫu không gắn thẻ nên khoản chi ghi ra không có `card`.
  const recordRecurring = useCallback(
    (opened: RecurringExpense, input: RecordRecurringInput): boolean => {
      const current = getStoredBudget()
      const template = findOpenedRecurring(current.recurring, opened)
      if (!template) return false
      if (recordedFromRecurring(current.expenses, template.id, monthKeyFromDayKey(input.dayKey))) {
        toast.error(`"${template.name}" đã ghi tháng này.`)
        return false
      }
      const expense: Expense = {
        id: nextId(current.expenses),
        dayKey: input.dayKey,
        amount: input.amount,
        note: template.name,
        tag: input.tag,
        recurringId: template.id,
      }
      try {
        persist({ ...current, expenses: [expense, ...current.expenses] })
      } catch {
        toast.error("Không thể ghi khoản chi. Vui lòng thử lại.")
        return false
      }
      toast.success(`Đã ghi "${template.name}"`)
      return true
    },
    [persist]
  )

  return {
    salaries: state.salaries,
```

Khối `return`:

```ts
    removeRecurring,
    replaceBudget: persist,
```
→
```ts
    removeRecurring,
    recordRecurring,
    replaceBudget: persist,
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/budget/use-budget.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/budget/use-budget.ts src/lib/__tests__/budget/use-budget.test.ts
git commit -m "feat: record a recurring expense as an expense once a month"
```

---

### Task 5: Hộp thêm/sửa mẫu (`RecurringExpenseModal`)

**Files:**
- Create: `src/features/budget/components/recurring-expense-modal.tsx`
- Test: `src/features/budget/__tests__/components/recurring-expense-modal.test.tsx` (mới)

**Interfaces:**
```ts
interface RecurringExpenseInput { name: string; amount: number; tag: TagSnapshot | null; dueDay?: number }
interface RecurringExpenseModalProps {
  template: RecurringExpense | null // null = thêm mới
  tags: BudgetTag[]
  onOpenChange: (open: boolean) => void
  onSave: (input: RecurringExpenseInput) => boolean // hộp chỉ đóng khi true
}
```

Ô: Tên (cắt khoảng trắng 2 đầu, không được rỗng) → Số tiền (`numeric group suffix="đ" masked={hidden}`, > 0, chặn trần) → chọn nhãn (`TagPicker`, ẩn "Quẹt thẻ"/"Trả nợ thẻ" — Q2-A; giữ bản chụp nhãn đang gắn trên mẫu như `EditExpenseModal`) → "Hạn trong tháng (ngày 1–31, tuỳ chọn)" (chỉ nhận chữ số; trống = không có hạn; ngoài 1–31 thì khoá nút Lưu và báo "Chọn 1 ngày từ 1 đến 31, hoặc để trống"). Hộp chỉ được gắn lúc mở (thẻ ở Task 7 render có điều kiện, có `key`) nên state lấy thẳng giá trị đầu từ mẫu.

- [ ] **Step 1: Viết test thất bại** — tạo `src/features/budget/__tests__/components/recurring-expense-modal.test.tsx`:

```tsx
import { describe, it, expect, beforeEach, vi } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { RecurringExpenseModal } from "../../components/recurring-expense-modal"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense } from "@/lib/budget/types"

const TAGS: BudgetTag[] = [
  { label: "Tiền trọ", emoji: "🏠", desc: "", tint: "#FFF0B8", on: true },
  { label: "Trả nợ thẻ", emoji: "🏦", desc: "", tint: "#FFE0C7", on: true },
  { label: "Điện thoại", emoji: "📱", desc: "", tint: "#E4E9F2", on: true },
  { label: "Quẹt thẻ", emoji: "🧾", desc: "", tint: "#F0ECFE", on: true },
]

const RENT: RecurringExpense = {
  id: 1,
  name: "Tiền nhà",
  amount: 3_000_000,
  tag: { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" },
  dueDay: 5,
}

function fill(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } })
}

describe("RecurringExpenseModal", () => {
  beforeEach(() => window.localStorage.clear())

  it("adds a template with a name, amount, tag and due day, then closes", () => {
    const onSave = vi.fn(() => true)
    const onOpenChange = vi.fn()
    render(<RecurringExpenseModal template={null} tags={TAGS} onOpenChange={onOpenChange} onSave={onSave} />)

    expect(screen.getByText("Thêm khoản định kỳ")).toBeInTheDocument()
    fill("Tên", "  Internet  ")
    fill("Số tiền", "250000")
    fireEvent.click(screen.getByRole("button", { name: /Điện thoại/ }))
    fill("Hạn trong tháng", "10")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith({
      name: "Internet",
      amount: 250_000,
      tag: { label: "Điện thoại", emoji: "📱", tint: "#E4E9F2" },
      dueDay: 10,
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("saves without a due day or a tag when both are left empty", () => {
    const onSave = vi.fn(() => true)
    render(<RecurringExpenseModal template={null} tags={TAGS} onOpenChange={vi.fn()} onSave={onSave} />)

    fill("Tên", "Gym")
    fill("Số tiền", "500000")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith({ name: "Gym", amount: 500_000, tag: null, dueDay: undefined })
  })

  it("does not offer the credit-card tags", () => {
    render(<RecurringExpenseModal template={null} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />)

    expect(screen.getByRole("button", { name: /Tiền trọ/ })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Quẹt thẻ/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Trả nợ thẻ/ })).not.toBeInTheDocument()
  })

  it("keeps Lưu off until the name and amount are filled and the due day is a day of the month", () => {
    render(<RecurringExpenseModal template={null} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />)
    const save = screen.getByRole("button", { name: "Lưu" })

    expect(save).toBeDisabled()
    fill("Tên", "   ")
    fill("Số tiền", "250000")
    expect(save).toBeDisabled()
    fill("Tên", "Internet")
    expect(save).toBeEnabled()

    fill("Hạn trong tháng", "32")
    expect(save).toBeDisabled()
    expect(screen.getByText("Chọn 1 ngày từ 1 đến 31, hoặc để trống")).toBeInTheDocument()
    fill("Hạn trong tháng", "0")
    expect(save).toBeDisabled()
    fill("Hạn trong tháng", "31")
    expect(save).toBeEnabled()

    fill("Số tiền", "0")
    expect(save).toBeDisabled()
    fill("Số tiền", "1000000000000")
    expect(save).toBeDisabled()
    expect(screen.getByText(/^Tối đa/)).toBeInTheDocument()
  })

  it("prefills the template being edited and sends the edit", () => {
    const onSave = vi.fn(() => true)
    render(<RecurringExpenseModal template={RENT} tags={TAGS} onOpenChange={vi.fn()} onSave={onSave} />)

    expect(screen.getByText("Sửa khoản định kỳ")).toBeInTheDocument()
    expect(screen.getByLabelText("Tên", { exact: false })).toHaveValue("Tiền nhà")
    expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue("3.000.000")
    expect(screen.getByLabelText("Hạn trong tháng", { exact: false })).toHaveValue("5")
    expect(screen.getByRole("button", { name: /Tiền trọ/ })).toHaveClass("border-[var(--ob-color-action)]")

    fill("Số tiền", "3200000")
    fill("Hạn trong tháng", "")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith({ name: "Tiền nhà", amount: 3_200_000, tag: RENT.tag, dueDay: undefined })
  })

  it("keeps the tag of a template whose tag was turned off in Settings", () => {
    const onSave = vi.fn(() => true)
    const offTag = { label: "Cà phê", emoji: "☕", tint: "#EAF1FE" }
    render(
      <RecurringExpenseModal
        template={{ ...RENT, tag: offTag }}
        tags={[...TAGS, { ...offTag, desc: "", on: false }]}
        onOpenChange={vi.fn()}
        onSave={onSave}
      />
    )

    expect(screen.getByRole("button", { name: /Cà phê/ })).toHaveClass("border-[var(--ob-color-action)]")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ tag: offTag }))
  })

  it("stays open with what was typed when the save is refused", () => {
    const onOpenChange = vi.fn()
    render(
      <RecurringExpenseModal template={RENT} tags={TAGS} onOpenChange={onOpenChange} onSave={vi.fn(() => false)} />
    )

    fill("Số tiền", "3200000")
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }))

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue("3.200.000")
  })

  it("masks the prefilled amount while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <RecurringExpenseModal template={RENT} tags={TAGS} onOpenChange={vi.fn()} onSave={vi.fn()} />
      </MoneyVisibilityProvider>
    )

    await waitFor(() => expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue(""))
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/recurring-expense-modal.test.tsx`
Expected: FAIL — `Failed to resolve import "../../components/recurring-expense-modal"` (cả file, 0 test chạy).

- [ ] **Step 3: Viết code** — tạo `src/features/budget/components/recurring-expense-modal.tsx`:

```tsx
"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Modal } from "@/components/ui/modal"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense, TagSnapshot } from "@/lib/budget/types"
import { BUDGET_AMOUNT_LIMIT_HINT, exceedsBudgetAmountLimit } from "@/lib/budget/budget-calculations"
import { CARD_PAYMENT_TAG_LABEL, CARD_SWIPE_TAG_LABEL } from "@/lib/budget/card-link"
import { TagPicker } from "./tag-picker"

interface RecurringExpenseInput {
  name: string
  amount: number
  tag: TagSnapshot | null
  dueDay?: number
}

interface RecurringExpenseModalProps {
  // null: thêm mẫu mới. Có: sửa đúng mẫu này — bản chụp lúc bấm Sửa, hook so với bản đang lưu trước khi ghi.
  template: RecurringExpense | null
  tags: BudgetTag[]
  onOpenChange: (open: boolean) => void
  // true khi đã lưu — chỉ khi đó hộp mới đóng; false thì hook đã báo toast, hộp giữ nguyên chữ đang gõ.
  onSave: (input: RecurringExpenseInput) => boolean
}

// Mẫu không gắn thẻ: khoản quẹt/trả thẻ phải đổi nợ thẻ, việc đó chỉ đi qua ô "Ghi khoản chi" (chọn thẻ ở đó).
const CARD_TAG_LABELS = [CARD_SWIPE_TAG_LABEL, CARD_PAYMENT_TAG_LABEL]

// Ô "Hạn trong tháng" chỉ giữ chữ số. Trống = không có hạn (undefined); 1–31 = ngày hạn; còn lại (0, 32…) = sai (null).
function parseDueDay(text: string): number | undefined | null {
  if (text === "") return undefined
  const day = Number(text)
  return day >= 1 && day <= 31 ? day : null
}

// Hộp thêm/sửa 1 khoản định kỳ. Thẻ "Khoản chi định kỳ" chỉ gắn hộp này lúc mở (mỗi lần mở là 1 lần gắn mới) nên các ô
// lấy thẳng giá trị ban đầu từ mẫu đang sửa, không cần reseed như EditExpenseModal.
function RecurringExpenseModal({ template, tags, onOpenChange, onSave }: RecurringExpenseModalProps) {
  const { hidden } = useMoneyVisibility()
  const [name, setName] = useState(template?.name ?? "")
  const [amount, setAmount] = useState(template ? String(template.amount) : "")
  const [selectedLabel, setSelectedLabel] = useState<string | null>(template?.tag?.label ?? null)
  const [dueDay, setDueDay] = useState(template?.dueDay ? String(template.dueDay) : "")

  const picked = tags.find((t) => t.on && t.label === selectedLabel)
  // Như EditExpenseModal: còn chọn đúng nhãn đang gắn trên mẫu thì giữ nguyên bản chụp đó (kể cả nhãn đã tắt/xoá trong
  // Cài đặt); chọn nhãn khác mới chụp bản mới.
  const tag: TagSnapshot | null =
    template?.tag && selectedLabel === template.tag.label
      ? template.tag
      : picked
        ? { label: picked.label, emoji: picked.emoji, tint: picked.tint }
        : null
  const trimmedName = name.trim()
  const amountNumber = Number(amount) || 0
  const tooLarge = exceedsBudgetAmountLimit(amount)
  const parsedDueDay = parseDueDay(dueDay)
  const dueDayInvalid = parsedDueDay === null
  const disabled = !trimmedName || amountNumber <= 0 || tooLarge || dueDayInvalid

  function handleSave() {
    if (disabled) return
    const saved = onSave({ name: trimmedName, amount: amountNumber, tag, dueDay: parsedDueDay ?? undefined })
    if (saved) onOpenChange(false)
  }

  return (
    <Modal open onOpenChange={onOpenChange} ariaLabelledBy="recurring-expense-title">
      <div id="recurring-expense-title" className="mb-4 text-[17px] font-bold">
        {template ? "Sửa khoản định kỳ" : "Thêm khoản định kỳ"}
      </div>

      <Field label="Tên" placeholder="vd: Tiền nhà, Internet" value={name} onChange={(e) => setName(e.target.value)} />

      <Field
        className="mt-3"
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

      <div className="mt-3">
        <TagPicker
          tags={tags}
          selectedLabel={selectedLabel}
          onSelect={setSelectedLabel}
          extraTag={template?.tag}
          hiddenLabels={CARD_TAG_LABELS}
        />
      </div>

      <Field
        className="mt-3"
        label="Hạn trong tháng (ngày 1–31, tuỳ chọn)"
        numeric
        placeholder="vd: 5"
        invalid={dueDayInvalid}
        hint={dueDayInvalid ? "Chọn 1 ngày từ 1 đến 31, hoặc để trống" : undefined}
        value={dueDay}
        onChange={(e) => setDueDay(e.target.value.replace(/\D/g, ""))}
      />

      <div className="mt-5 flex justify-end gap-[10px]">
        <Button variant="ghost" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Huỷ
        </Button>
        <Button variant="primary" size="sm" type="button" disabled={disabled} onClick={handleSave}>
          Lưu
        </Button>
      </div>
    </Modal>
  )
}

export { RecurringExpenseModal, type RecurringExpenseInput }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/components/recurring-expense-modal.test.tsx`
Expected: PASS (8 test).

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/recurring-expense-modal.tsx src/features/budget/__tests__/components/recurring-expense-modal.test.tsx
git commit -m "feat: add the dialog to add or edit a recurring expense"
```

---

### Task 6: Hộp xác nhận ghi (`RecordRecurringModal`)

**Files:**
- Create: `src/features/budget/components/record-recurring-modal.tsx`
- Test: `src/features/budget/__tests__/components/record-recurring-modal.test.tsx` (mới)

**Interfaces:**
```ts
interface RecordRecurringModalProps {
  template: RecurringExpense // bản chụp lúc bấm "Ghi"
  tags: BudgetTag[]
  onOpenChange: (open: boolean) => void
  onRecord: (template: RecurringExpense, input: { amount: number; tag: TagSnapshot | null }) => boolean
}
```

Tiêu đề `Ghi "<tên mẫu>"`; dòng nhỏ `<emoji> <nhãn> · ghi vào hôm nay` — nhãn đã giải bằng `resolveRecurringTag` (đúng nhãn sẽ ghi); ô Số tiền điền sẵn số của mẫu, sửa được (Q1-A), chặn trần; nút "Ghi khoản chi"; hộp chỉ đóng khi `onRecord` trả `true`. Ngày ghi (hôm nay) do `BudgetView` gắn lúc bấm (Task 8).

- [ ] **Step 1: Viết test thất bại** — tạo `src/features/budget/__tests__/components/record-recurring-modal.test.tsx`:

```tsx
import { describe, it, expect, beforeEach, vi } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { RecordRecurringModal } from "../../components/record-recurring-modal"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense } from "@/lib/budget/types"

// "Tiền trọ" đã đổi emoji/màu trong Cài đặt sau khi tạo mẫu.
const TAGS: BudgetTag[] = [{ label: "Tiền trọ", emoji: "🏡", desc: "", tint: "#E7F6EF", on: true }]

const POWER: RecurringExpense = {
  id: 3,
  name: "Tiền điện",
  amount: 800_000,
  tag: { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" },
  dueDay: 10,
}

describe("RecordRecurringModal", () => {
  beforeEach(() => window.localStorage.clear())

  it("names the template and the tag it will be recorded with, with the amount prefilled", () => {
    render(<RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={vi.fn()} onRecord={vi.fn()} />)

    expect(screen.getByRole("dialog")).toHaveTextContent('Ghi "Tiền điện"')
    expect(screen.getByText("🏡 Tiền trọ · ghi vào hôm nay")).toBeInTheDocument()
    expect(screen.getByLabelText("Số tiền", { exact: false })).toHaveValue("800.000")
  })

  it("records this month's amount with the tag as it is in Settings now, then closes", () => {
    const onRecord = vi.fn(() => true)
    const onOpenChange = vi.fn()
    render(<RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={onOpenChange} onRecord={onRecord} />)

    fireEvent.change(screen.getByLabelText("Số tiền", { exact: false }), { target: { value: "912000" } })
    fireEvent.click(screen.getByRole("button", { name: "Ghi khoản chi" }))

    expect(onRecord).toHaveBeenCalledWith(POWER, {
      amount: 912_000,
      tag: { label: "Tiền trọ", emoji: "🏡", tint: "#E7F6EF" },
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("records an untagged template without a tag", () => {
    const onRecord = vi.fn(() => true)
    render(
      <RecordRecurringModal template={{ ...POWER, tag: null }} tags={TAGS} onOpenChange={vi.fn()} onRecord={onRecord} />
    )

    expect(screen.getByText("🏷️ Không gắn thẻ · ghi vào hôm nay")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Ghi khoản chi" }))

    expect(onRecord).toHaveBeenCalledWith({ ...POWER, tag: null }, { amount: 800_000, tag: null })
  })

  it("stays open when the record is refused", () => {
    const onOpenChange = vi.fn()
    render(
      <RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={onOpenChange} onRecord={vi.fn(() => false)} />
    )

    fireEvent.click(screen.getByRole("button", { name: "Ghi khoản chi" }))

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })

  it("keeps the button off for an empty amount or one over the limit", () => {
    render(<RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={vi.fn()} onRecord={vi.fn()} />)
    const amount = screen.getByLabelText("Số tiền", { exact: false })

    fireEvent.change(amount, { target: { value: "" } })
    expect(screen.getByRole("button", { name: "Ghi khoản chi" })).toBeDisabled()
    fireEvent.change(amount, { target: { value: "1000000000000" } })
    expect(screen.getByRole("button", { name: "Ghi khoản chi" })).toBeDisabled()
    expect(screen.getByText(/^Tối đa/)).toBeInTheDocument()
  })

  it("masks the prefilled amount while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <RecordRecurringModal template={POWER} tags={TAGS} onOpenChange={vi.fn()} onRecord={vi.fn()} />
      </MoneyVisibilityProvider>
    )

    // Hộp tự focus vào ô đầu tiên (chính ô số tiền) — rời ô thì số bị che lại.
    const amount = screen.getByLabelText("Số tiền", { exact: false })
    await waitFor(() => expect(amount).toHaveFocus())
    fireEvent.blur(amount)

    await waitFor(() => expect(amount).toHaveValue(""))
    expect(amount).toHaveAttribute("placeholder", "••••••••")
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/record-recurring-modal.test.tsx`
Expected: FAIL — `Failed to resolve import "../../components/record-recurring-modal"`.

- [ ] **Step 3: Viết code** — tạo `src/features/budget/components/record-recurring-modal.tsx`:

```tsx
"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/field"
import { Modal } from "@/components/ui/modal"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense, TagSnapshot } from "@/lib/budget/types"
import {
  BUDGET_AMOUNT_LIMIT_HINT,
  exceedsBudgetAmountLimit,
  UNTAGGED_EMOJI,
  UNTAGGED_LABEL,
} from "@/lib/budget/budget-calculations"
import { resolveRecurringTag } from "../recurring-tag"

interface RecordRecurringModalProps {
  // Bản chụp mẫu lúc bấm "Ghi" — hook so với bản đang lưu, lệch (hay tháng này đã ghi ở tab khác) thì từ chối.
  template: RecurringExpense
  tags: BudgetTag[]
  onOpenChange: (open: boolean) => void
  // true khi đã ghi khoản chi — chỉ khi đó hộp mới đóng.
  onRecord: (template: RecurringExpense, input: { amount: number; tag: TagSnapshot | null }) => boolean
}

// Hộp xác nhận "Ghi" 1 khoản định kỳ: số tiền điền sẵn từ mẫu, sửa được (hoá đơn điện/nước đổi mỗi tháng). Chỉ gắn lúc
// mở nên ô số tiền lấy thẳng số của mẫu. Nhãn hiện trong hộp đúng là nhãn sẽ ghi (đã giải theo Cài đặt hiện tại).
function RecordRecurringModal({ template, tags, onOpenChange, onRecord }: RecordRecurringModalProps) {
  const { hidden } = useMoneyVisibility()
  const [amount, setAmount] = useState(String(template.amount))
  const tag = resolveRecurringTag(template.tag, tags)
  const amountNumber = Number(amount) || 0
  const tooLarge = exceedsBudgetAmountLimit(amount)
  const disabled = amountNumber <= 0 || tooLarge

  function handleRecord() {
    if (disabled) return
    if (onRecord(template, { amount: amountNumber, tag })) onOpenChange(false)
  }

  return (
    <Modal open onOpenChange={onOpenChange} ariaLabelledBy="record-recurring-title">
      <div id="record-recurring-title" className="mb-1 text-[17px] font-bold wrap-anywhere">
        {`Ghi "${template.name}"`}
      </div>
      <p className="mb-4 text-[13px] text-[var(--ob-color-text-subtle)]">
        {`${tag?.emoji ?? UNTAGGED_EMOJI} ${tag?.label ?? UNTAGGED_LABEL} · ghi vào hôm nay`}
      </p>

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

      <div className="mt-5 flex justify-end gap-[10px]">
        <Button variant="ghost" size="sm" type="button" onClick={() => onOpenChange(false)}>
          Huỷ
        </Button>
        <Button variant="primary" size="sm" type="button" disabled={disabled} onClick={handleRecord}>
          Ghi khoản chi
        </Button>
      </div>
    </Modal>
  )
}

export { RecordRecurringModal }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/components/record-recurring-modal.test.tsx`
Expected: PASS (6 test).

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/record-recurring-modal.tsx src/features/budget/__tests__/components/record-recurring-modal.test.tsx
git commit -m "feat: add the dialog to record a recurring expense with an editable amount"
```

---

### Task 7: Thẻ "Khoản chi định kỳ" (`RecurringExpensesCard`)

**Files:**
- Create: `src/features/budget/components/recurring-expenses-card.tsx`
- Test: `src/features/budget/__tests__/components/recurring-expenses-card.test.tsx` (mới)

**Interfaces:**
```ts
interface RecurringExpensesCardProps {
  statuses: RecurringStatus[] // đã xếp sẵn (recurringStatusForMonth)
  tags: BudgetTag[]
  onAdd: (input: RecurringExpenseInput) => boolean
  onUpdate: (template: RecurringExpense, input: RecurringExpenseInput) => boolean
  onRemove: (template: RecurringExpense) => void
  onRecord: (template: RecurringExpense, input: { amount: number; tag: TagSnapshot | null }) => boolean
}
```

Card `label="Khoản chi định kỳ"`, `action` = nút "Thêm". Mỗi dòng (`data-testid="recurring-row"`): huy hiệu emoji của nhãn đã giải theo Cài đặt (`resolveRecurringTag`, không gắn thẻ thì 🏷️), tên, `formatMoney(amount, hidden)` + ` · hạn ngày N`; đã ghi tháng này → `✓ Đã ghi dd/mm` màu `--ob-color-income`, không có nút Ghi; chưa ghi → (nếu `due`) "Đến hạn" màu `--ob-color-expense` + nút "Ghi" (`aria-label="Ghi <tên>"`); nút Sửa/Xoá (`ActionTooltip`, `aria-label="Sửa khoản định kỳ <tên>"` / `"Xoá khoản định kỳ <tên>"`). Danh sách 1 cột, từ `@xl` (nội dung Card ≥ 576px) 2 cột. Chưa có mẫu → 1 câu mời thêm. Thẻ tự giữ 3 hộp: thêm/sửa (Task 5), ghi (Task 6), `AlertDialog` xác nhận xoá theo bản chụp (`deletingSnapshot` + `sameRecurring`: mẫu không còn y nguyên thì hộp tự đóng).

- [ ] **Step 1: Viết test thất bại** — tạo `src/features/budget/__tests__/components/recurring-expenses-card.test.tsx`:

```tsx
import { describe, it, expect, beforeEach, vi } from "vitest"
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react"

import { MoneyVisibilityProvider } from "@/components/money-visibility-provider"
import { RecurringExpensesCard } from "../../components/recurring-expenses-card"
import { formatMoney } from "@/lib/format"
import type { RecurringStatus } from "@/lib/budget/budget-calculations"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense } from "@/lib/budget/types"

const TAGS: BudgetTag[] = [{ label: "Tiền trọ", emoji: "🏠", desc: "", tint: "#FFF0B8", on: true }]

const RENT: RecurringExpense = {
  id: 1,
  name: "Tiền nhà",
  amount: 3_000_000,
  tag: { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" },
  dueDay: 5,
}
const INTERNET: RecurringExpense = { id: 2, name: "Internet", amount: 250_000, tag: null, dueDay: 15 }
const GYM: RecurringExpense = { id: 3, name: "Gym", amount: 500_000, tag: null }

const STATUSES: RecurringStatus[] = [
  {
    template: RENT,
    recorded: { id: 9, dayKey: "2026-09-03", amount: 3_000_000, tag: RENT.tag, note: "Tiền nhà", recurringId: 1 },
    due: false,
  },
  { template: INTERNET, recorded: null, due: true },
  { template: GYM, recorded: null, due: false },
]

interface Handlers {
  onAdd?: () => boolean
  onUpdate?: () => boolean
  onRemove?: () => void
  onRecord?: () => boolean
}

function renderCard(statuses: RecurringStatus[] = STATUSES, handlers: Handlers = {}, tags: BudgetTag[] = TAGS) {
  const props = {
    tags,
    onAdd: handlers.onAdd ?? vi.fn(() => true),
    onUpdate: handlers.onUpdate ?? vi.fn(() => true),
    onRemove: handlers.onRemove ?? vi.fn(),
    onRecord: handlers.onRecord ?? vi.fn(() => true),
  }
  const view = render(<RecurringExpensesCard statuses={statuses} {...props} />)
  return {
    ...props,
    rerender: (next: RecurringStatus[]) => view.rerender(<RecurringExpensesCard statuses={next} {...props} />),
  }
}

function row(name: string): HTMLElement {
  const found = screen.getAllByTestId("recurring-row").find((el) => el.textContent?.includes(name))
  if (!found) throw new Error(`Không thấy dòng "${name}"`)
  return found
}

describe("RecurringExpensesCard", () => {
  beforeEach(() => window.localStorage.clear())

  it("invites to add templates when there are none", () => {
    renderCard([])

    expect(screen.getByText("Khoản chi định kỳ")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Chưa có khoản định kỳ nào. Thêm tiền nhà, internet, các gói đăng ký… để mỗi tháng chỉ cần bấm Ghi."
      )
    ).toBeInTheDocument()
  })

  it("lists each template with its tag emoji, amount and due day, in the given order", () => {
    renderCard()

    const rows = screen.getAllByTestId("recurring-row")
    expect(rows.map((r) => within(r).getByText(/Tiền nhà|Internet|Gym/).textContent)).toEqual([
      "Tiền nhà",
      "Internet",
      "Gym",
    ])
    expect(rows[0]).toHaveTextContent("🏠")
    expect(rows[0]).toHaveTextContent(`${formatMoney(3_000_000)} · hạn ngày 5`)
    expect(rows[1]).toHaveTextContent("🏷️")
    expect(rows[2]).toHaveTextContent(formatMoney(500_000))
    expect(rows[2]).not.toHaveTextContent("hạn ngày")
  })

  it("shows each template's tag as it is in Settings now", () => {
    // "Tiền trọ" đã đổi emoji/màu trong Cài đặt sau khi tạo mẫu.
    renderCard(STATUSES, {}, [{ label: "Tiền trọ", emoji: "🏡", desc: "", tint: "#E7F6EF", on: true }])

    expect(row("Tiền nhà")).toHaveTextContent("🏡")
    expect(row("Tiền nhà")).not.toHaveTextContent("🏠")
  })

  it("shows the day a template was recorded instead of the Ghi button", () => {
    renderCard()

    expect(within(row("Tiền nhà")).getByText("Đã ghi 03/09")).toBeInTheDocument()
    expect(within(row("Tiền nhà")).queryByRole("button", { name: "Ghi Tiền nhà" })).not.toBeInTheDocument()
  })

  it("flags a template past its due day in the expense colour, next to its Ghi button", () => {
    renderCard()

    expect(within(row("Internet")).getByText("Đến hạn")).toHaveClass("text-[var(--ob-color-expense)]")
    expect(within(row("Internet")).getByRole("button", { name: "Ghi Internet" })).toBeInTheDocument()
    expect(within(row("Gym")).queryByText("Đến hạn")).not.toBeInTheDocument()
    expect(within(row("Gym")).getByRole("button", { name: "Ghi Gym" })).toBeInTheDocument()
  })

  it("records a template through the confirmation box, closing it once recorded", async () => {
    const { onRecord } = renderCard()

    fireEvent.click(screen.getByRole("button", { name: "Ghi Internet" }))
    const dialog = screen.getByRole("dialog")
    expect(dialog).toHaveTextContent('Ghi "Internet"')
    fireEvent.change(within(dialog).getByLabelText("Số tiền", { exact: false }), { target: { value: "300000" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Ghi khoản chi" }))

    expect(onRecord).toHaveBeenCalledWith(INTERNET, { amount: 300_000, tag: null })
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("adds a template from the Thêm button", () => {
    const { onAdd, onUpdate } = renderCard([])

    fireEvent.click(screen.getByRole("button", { name: "Thêm" }))
    const dialog = screen.getByRole("dialog")
    fireEvent.change(within(dialog).getByLabelText("Tên", { exact: false }), { target: { value: "Netflix" } })
    fireEvent.change(within(dialog).getByLabelText("Số tiền", { exact: false }), { target: { value: "260000" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }))

    expect(onAdd).toHaveBeenCalledWith({ name: "Netflix", amount: 260_000, tag: null, dueDay: undefined })
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it("edits the template whose Sửa button was pressed", () => {
    const { onAdd, onUpdate } = renderCard()

    fireEvent.click(screen.getByRole("button", { name: "Sửa khoản định kỳ Internet" }))
    const dialog = screen.getByRole("dialog")
    expect(dialog).toHaveTextContent("Sửa khoản định kỳ")
    fireEvent.change(within(dialog).getByLabelText("Số tiền", { exact: false }), { target: { value: "280000" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }))

    expect(onUpdate).toHaveBeenCalledWith(INTERNET, { name: "Internet", amount: 280_000, tag: null, dueDay: 15 })
    expect(onAdd).not.toHaveBeenCalled()
  })

  it("asks before deleting a template, saying the recorded expenses stay", () => {
    const { onRemove } = renderCard()

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản định kỳ Gym" }))
    const dialog = screen.getByRole("alertdialog")
    expect(dialog).toHaveTextContent('Xoá mẫu "Gym" khỏi danh sách định kỳ.')
    expect(dialog).toHaveTextContent("Các khoản chi đã ghi từ mẫu này vẫn giữ nguyên.")
    fireEvent.click(within(dialog).getByRole("button", { name: "Xoá" }))

    expect(onRemove).toHaveBeenCalledWith(GYM)
  })

  it("closes the delete confirmation when the template changed elsewhere", async () => {
    const { onRemove, rerender } = renderCard()
    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản định kỳ Gym" }))
    expect(screen.getByRole("alertdialog")).toBeInTheDocument()

    rerender([STATUSES[0], STATUSES[1], { template: { ...GYM, amount: 550_000 }, recorded: null, due: false }])

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(onRemove).not.toHaveBeenCalled()
  })

  it("masks every amount while money is hidden", async () => {
    window.localStorage.setItem("hide-money", "1")
    render(
      <MoneyVisibilityProvider>
        <RecurringExpensesCard
          statuses={STATUSES}
          tags={TAGS}
          onAdd={vi.fn()}
          onUpdate={vi.fn()}
          onRemove={vi.fn()}
          onRecord={vi.fn()}
        />
      </MoneyVisibilityProvider>
    )

    await waitFor(() => expect(screen.queryByText(formatMoney(3_000_000))).not.toBeInTheDocument())
    expect(row("Tiền nhà")).toHaveTextContent(`${formatMoney(0, true)} · hạn ngày 5`)
    expect(row("Gym")).not.toHaveTextContent("500.000")
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/recurring-expenses-card.test.tsx`
Expected: FAIL — `Failed to resolve import "../../components/recurring-expenses-card"`.

- [ ] **Step 3: Viết code** — tạo `src/features/budget/components/recurring-expenses-card.tsx` (className của 2 nút icon chép đúng nút Sửa/Xoá của `expense-list-card.tsx`):

```tsx
"use client"

import { useState } from "react"
import { Check, Pencil, Plus, Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useMoneyVisibility } from "@/components/money-visibility-provider"
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { formatMoney } from "@/lib/format"
import { formatShortDayKey } from "@/lib/date"
import { sameRecurring, UNTAGGED_EMOJI, type RecurringStatus } from "@/lib/budget/budget-calculations"
import type { BudgetTag } from "@/lib/settings/settings-storage"
import type { RecurringExpense, TagSnapshot } from "@/lib/budget/types"
import { RecordRecurringModal } from "./record-recurring-modal"
import { RecurringExpenseModal, type RecurringExpenseInput } from "./recurring-expense-modal"
import { resolveRecurringTag } from "../recurring-tag"

interface RecurringExpensesCardProps {
  // Đã xếp sẵn theo hạn (recurringStatusForMonth của tháng này).
  statuses: RecurringStatus[]
  tags: BudgetTag[]
  // onAdd/onUpdate/onRecord trả true khi đã ghi xong — hộp chỉ đóng khi true (hook tự báo toast mọi nhánh lỗi).
  onAdd: (input: RecurringExpenseInput) => boolean
  // Sửa / xoá / ghi nhận đúng bản chụp mẫu lúc mở hộp — hook so với bản đang lưu, lệch thì từ chối.
  onUpdate: (template: RecurringExpense, input: RecurringExpenseInput) => boolean
  onRemove: (template: RecurringExpense) => void
  onRecord: (template: RecurringExpense, input: { amount: number; tag: TagSnapshot | null }) => boolean
}

function RecurringExpensesCard({ statuses, tags, onAdd, onUpdate, onRemove, onRecord }: RecurringExpensesCardProps) {
  const { hidden } = useMoneyVisibility()
  // Hộp thêm/sửa: null = đóng; template null = thêm mới, có = sửa đúng bản chụp lúc bấm Sửa.
  const [editor, setEditor] = useState<{ template: RecurringExpense | null } | null>(null)
  const [recording, setRecording] = useState<RecurringExpense | null>(null)
  // Như ExpenseListCard: giữ bản chụp mẫu lúc bấm thùng rác; mẫu đó không còn y nguyên trong danh sách hiện tại (tab
  // khác vừa xoá, sửa, hay 1 mẫu mới lấy lại id) thì hộp xác nhận tự đóng.
  const [deletingSnapshot, setDeletingSnapshot] = useState<RecurringExpense | null>(null)
  const deleting =
    deletingSnapshot && statuses.some((s) => sameRecurring(s.template, deletingSnapshot)) ? deletingSnapshot : null

  return (
    <Card
      label="Khoản chi định kỳ"
      action={
        <Button variant="secondary" size="sm" type="button" onClick={() => setEditor({ template: null })}>
          <Plus size={15} aria-hidden />
          Thêm
        </Button>
      }
      className="min-w-0 w-full"
    >
      {statuses.length ? (
        // Đo theo bề rộng của chính Card: hẹp (điện thoại, Card chung hàng) thì 1 cột, từ @xl (nội dung ≥ 576px) 2 cột.
        <ul className="grid grid-cols-1 gap-2 @xl:grid-cols-2">
          {statuses.map(({ template, recorded, due }) => {
            // Như hộp Ghi: nhãn theo Cài đặt bây giờ (emoji/màu đổi sau khi tạo mẫu) — đúng nhãn sẽ ghi ra khoản chi.
            const tag = resolveRecurringTag(template.tag, tags)
            return (
              <li
                key={template.id}
                data-testid="recurring-row"
                className="flex items-center gap-3 rounded-[var(--ob-radius-md)] bg-[var(--ob-color-surface-sunken)] px-3 py-[10px]"
              >
                <span
                  className="flex size-10 flex-none items-center justify-center rounded-full text-[21px] leading-none"
                  style={{ background: tag?.tint ?? "var(--ob-color-surface)" }}
                >
                  {tag?.emoji ?? UNTAGGED_EMOJI}
                </span>
                {/* Như dòng khoản chi: tên và trạng thái chung 1 hàng tự xuống dòng — hàng hẹp thì nút "Ghi" xuống
                    dưới tên, căn phải, không đè lên tên hay đẩy nút Sửa/Xoá ra khỏi hàng. */}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                  <div className="min-w-0 flex-[1_1_8rem]">
                    <div className="text-sm font-bold wrap-anywhere">{template.name}</div>
                    <div className="mt-0.5 text-[12.5px] text-[var(--ob-color-text-subtle)]">
                      <span className="[font-family:var(--ob-font-num)]">{formatMoney(template.amount, hidden)}</span>
                      {template.dueDay ? ` · hạn ngày ${template.dueDay}` : null}
                    </div>
                  </div>
                  <div className="ml-auto flex flex-none items-center gap-2">
                    {recorded ? (
                      <span className="flex items-center gap-1 text-[13px] font-semibold text-[var(--ob-color-income)]">
                        <Check size={15} aria-hidden />
                        {`Đã ghi ${formatShortDayKey(recorded.dayKey)}`}
                      </span>
                    ) : (
                      <>
                        {due ? (
                          <span className="text-[12.5px] font-semibold text-[var(--ob-color-expense)]">Đến hạn</span>
                        ) : null}
                        <Button
                          variant="primary"
                          size="sm"
                          type="button"
                          aria-label={`Ghi ${template.name}`}
                          onClick={() => setRecording(template)}
                        >
                          Ghi
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex flex-none items-center">
                  <ActionTooltip label="Sửa">
                    <button
                      type="button"
                      aria-label={`Sửa khoản định kỳ ${template.name}`}
                      onClick={() => setEditor({ template })}
                      className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-action)]"
                    >
                      <Pencil size={17} />
                    </button>
                  </ActionTooltip>
                  <ActionTooltip label="Xoá">
                    <button
                      type="button"
                      aria-label={`Xoá khoản định kỳ ${template.name}`}
                      onClick={() => setDeletingSnapshot(template)}
                      className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)]"
                    >
                      <Trash2 size={17} />
                    </button>
                  </ActionTooltip>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-[13.5px] text-[var(--ob-color-text-subtle)]">
          Chưa có khoản định kỳ nào. Thêm tiền nhà, internet, các gói đăng ký… để mỗi tháng chỉ cần bấm Ghi.
        </p>
      )}

      {editor ? (
        <RecurringExpenseModal
          key={editor.template?.id ?? "new"}
          template={editor.template}
          tags={tags}
          onOpenChange={(open) => !open && setEditor(null)}
          onSave={(input) => (editor.template ? onUpdate(editor.template, input) : onAdd(input))}
        />
      ) : null}
      {recording ? (
        <RecordRecurringModal
          key={recording.id}
          template={recording}
          tags={tags}
          onOpenChange={(open) => !open && setRecording(null)}
          onRecord={onRecord}
        />
      ) : null}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeletingSnapshot(null)}
        title="Xoá khoản định kỳ?"
        description={
          deleting ? (
            <>
              Xoá mẫu &quot;<strong>{deleting.name}</strong>&quot; khỏi danh sách định kỳ. Các khoản chi đã ghi từ mẫu
              này vẫn giữ nguyên.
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

export { RecurringExpensesCard }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/components/recurring-expenses-card.test.tsx src/features/budget/__tests__/components/recurring-expense-modal.test.tsx src/features/budget/__tests__/components/record-recurring-modal.test.tsx`
Expected: PASS (11 + 8 + 6 test).

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/recurring-expenses-card.tsx src/features/budget/__tests__/components/recurring-expenses-card.test.tsx
git commit -m "feat: add the recurring expenses card"
```

---

### Task 8: Ghép thẻ vào trang Chi tiêu

**Files:**
- Modify: `src/features/budget/components/budget-view.tsx`
- Test: `src/features/budget/__tests__/components/budget-view.test.tsx`

Thẻ đặt giữa grid thứ 2 ("Ghi khoản chi" + "Chi theo nhãn (tháng này)") và `<ExpenseListCard`. Trạng thái tính mỗi lần vẽ từ `recurring` + `expenses` của tháng này, `today = dayKey()`; khoản chi ghi từ mẫu lấy `dayKey()` lúc BẤM (như `addExpense` của ô "Ghi khoản chi"). KHÔNG đụng khối `<ExpenseListCard … />`, dòng `const monthExpenses = …` (Plan 9 sửa 2 chỗ đó) hay đoạn `<p>` dòng tóm tắt dưới tiêu đề (Plan 7 đã đổi).

- [ ] **Step 1: Viết test thất bại**

`src/features/budget/__tests__/components/budget-view.test.tsx` — thêm vào cuối file (sau describe `"BudgetView — thu nhập ngoài lương"` của Plan 7; `stubChartMeasurement`, `formatMoney`, `DEFAULT_BUDGET_STATE`, `getStoredBudget`, `setStoredBudget`, `within`, `waitFor` đã có sẵn ở đầu file). Test không kiểm dòng tóm tắt dưới tiêu đề (Plan 7 đã đổi câu đó):

```tsx
describe("BudgetView — khoản chi định kỳ", () => {
  const TAG_RENT = { label: "Tiền trọ", emoji: "🏠", tint: "#FFF0B8" }
  const RENT = { id: 1, name: "Tiền nhà", amount: 3_000_000, tag: TAG_RENT, dueDay: 5 }
  const INTERNET = { id: 2, name: "Internet", amount: 250_000, tag: null, dueDay: 20 }

  beforeEach(() => {
    window.localStorage.clear()
    stubChartMeasurement()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    // Hôm nay 15/09/2026: Tiền nhà (hạn ngày 5) đã tới hạn, Internet (hạn ngày 20) thì chưa.
    vi.setSystemTime(new Date(2026, 8, 15))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function recurringCard(): HTMLElement {
    return screen.getByText("Khoản chi định kỳ").closest("section") as HTMLElement
  }

  it("puts the recurring expenses card between the entry form and this month's expenses", async () => {
    render(<BudgetView />)

    const recurring = await screen.findByText("Khoản chi định kỳ")
    const entry = screen.getByRole("button", { name: "Ghi khoản chi" })
    const list = screen.getByText("Khoản chi tháng này")
    expect(entry.compareDocumentPosition(recurring) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(recurring.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("records a due template into this month's expenses today, and shows it as recorded", async () => {
    setStoredBudget({ ...DEFAULT_BUDGET_STATE, recurring: [RENT, INTERNET] })

    render(<BudgetView />)
    const card = await waitFor(() => recurringCard())
    await within(card).findByText("Đến hạn")

    fireEvent.click(within(card).getByRole("button", { name: "Ghi Tiền nhà" }))
    const dialog = screen.getByRole("dialog")
    fireEvent.change(within(dialog).getByLabelText("Số tiền", { exact: false }), { target: { value: "3100000" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Ghi khoản chi" }))

    await waitFor(() => expect(within(recurringCard()).getByText("Đã ghi 15/09")).toBeInTheDocument())
    expect(within(recurringCard()).queryByText("Đến hạn")).not.toBeInTheDocument()
    expect(getStoredBudget().expenses).toEqual([
      { id: 1, dayKey: "2026-09-15", amount: 3_100_000, note: "Tiền nhà", tag: TAG_RENT, recurringId: 1 },
    ])
    const listCard = screen.getByText("Khoản chi tháng này").closest("section") as HTMLElement
    expect(within(listCard).getByText("Tiền nhà")).toBeInTheDocument()
    expect(within(listCard).getAllByText(formatMoney(3_100_000)).length).toBeGreaterThan(0)
  })

  it("turns a template back to not recorded once its expense is deleted", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      recurring: [RENT],
      expenses: [{ id: 1, dayKey: "2026-09-03", amount: 3_000_000, note: "Tiền nhà", tag: TAG_RENT, recurringId: 1 }],
    })

    render(<BudgetView />)
    await waitFor(() => expect(within(recurringCard()).getByText("Đã ghi 03/09")).toBeInTheDocument())

    fireEvent.click(screen.getByRole("button", { name: "Xoá khoản chi Tiền trọ" }))
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xoá" }))

    await waitFor(() =>
      expect(within(recurringCard()).getByRole("button", { name: "Ghi Tiền nhà" })).toBeInTheDocument()
    )
    expect(within(recurringCard()).getByText("Đến hạn")).toBeInTheDocument()
  })

  it("adds a template from the card", async () => {
    render(<BudgetView />)
    const card = await waitFor(() => recurringCard())

    fireEvent.click(within(card).getByRole("button", { name: "Thêm" }))
    const dialog = screen.getByRole("dialog")
    fireEvent.change(within(dialog).getByLabelText("Tên", { exact: false }), { target: { value: "Netflix" } })
    fireEvent.change(within(dialog).getByLabelText("Số tiền", { exact: false }), { target: { value: "260000" } })
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }))

    await waitFor(() => expect(within(recurringCard()).getByText("Netflix")).toBeInTheDocument())
    expect(getStoredBudget().recurring).toEqual([{ id: 1, name: "Netflix", amount: 260_000, tag: null }])
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/budget-view.test.tsx`
Expected: FAIL — 4 test mới: `Unable to find an element with the text: Khoản chi định kỳ`. Test cũ vẫn xanh.

- [ ] **Step 3: Sửa code**

`src/features/budget/components/budget-view.tsx` — import (neo dòng đầu câu import; Plan 7 thêm `otherIncomeForMonth` ở giữa câu này):

```tsx
import {
  breakdownByTag,
```
→
```tsx
import {
  breakdownByTag,
  recurringStatusForMonth,
```

```tsx
import { SettleMonthModal } from "./settle-month-modal"
```
→
```tsx
import { SettleMonthModal } from "./settle-month-modal"
import { RecurringExpensesCard } from "./recurring-expenses-card"
```

Destructure (văn bản Plan 7):

```tsx
    incomes,
    hydrated,
```
→
```tsx
    incomes,
    recurring,
    hydrated,
```

```tsx
    removeIncome,
  } = useBudget()
```
→
```tsx
    removeIncome,
    addRecurring,
    updateRecurring,
    removeRecurring,
    recordRecurring,
  } = useBudget()
```

Trạng thái mẫu, ngay sau `currentMonth` (nếu Plan 7 đã có sẵn `const today = dayKey()` trong `BudgetView` thì bỏ dòng `const today = dayKey()` dưới đây và dùng biến đó — 2 khai báo trùng tên là lỗi TS):

```tsx
  const currentMonth = monthKey()
```
→
```tsx
  const currentMonth = monthKey()
  // Thẻ "Khoản chi định kỳ": mẫu nào đã ghi tháng này (tính lại từ khoản chi mang recurringId), mẫu nào đã tới hạn.
  const today = dayKey()
  const recurringStatuses = recurringStatusForMonth(recurring, expenses, currentMonth, today)
```

Thẻ, giữa `</div>` đóng grid thứ 2 và `<ExpenseListCard`:

```tsx
        </div>

        <ExpenseListCard
```
→
```tsx
        </div>

        <RecurringExpensesCard
          statuses={recurringStatuses}
          tags={settings.tags}
          onAdd={addRecurring}
          onUpdate={updateRecurring}
          onRemove={removeRecurring}
          // Như ô "Ghi khoản chi": khoản chi ghi từ mẫu luôn vào hôm nay — lấy ngày lúc bấm, không lúc vẽ trang.
          onRecord={(template, input) => recordRecurring(template, { ...input, dayKey: dayKey() })}
        />

        <ExpenseListCard
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget src/lib/__tests__/budget`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/budget-view.tsx src/features/budget/__tests__/components/budget-view.test.tsx
git commit -m "feat: show recurring expenses on the budget page"
```

---

### Task 9: README — hàng `/budget`

**Files:**
- Modify: `README.md` (dùng công cụ sửa file; KHÔNG chạy prettier trên README.md)

- [ ] **Step 1: Sửa** — trong hàng `/budget` của bảng route, chèn ngay sau cụm `kèm tag tuỳ biến (cấu hình ở Cài đặt)` (trước `, xem biểu đồ`). Hàng này dài, Plan 7 đã sửa phần đầu (`… và các khoản thu khác (…), ghi từng khoản chi`); chỉ neo đúng cụm dưới đây:

```md
kèm tag tuỳ biến (cấu hình ở Cài đặt), xem biểu đồ theo tag
```
→
```md
kèm tag tuỳ biến (cấu hình ở Cài đặt), lưu các khoản chi định kỳ (tiền nhà, internet, gói đăng ký…) thành mẫu ở thẻ "Khoản chi định kỳ" (mỗi tháng bấm "Ghi" ở mẫu — số tiền điền sẵn, sửa được — là thành 1 khoản chi hôm nay; mẫu đã ghi tháng này hiện "Đã ghi dd/mm", qua ngày hạn mà chưa ghi hiện "Đến hạn"; mỗi mẫu chỉ ghi được 1 lần mỗi tháng; xoá khoản chi đã ghi thì mẫu về "chưa ghi"; xoá mẫu không xoá các khoản chi đã ghi từ nó; mẫu không gắn thẻ tín dụng), xem biểu đồ theo tag
```

- [ ] **Step 2: Kiểm** — `git diff README.md`: đúng 1 dòng đổi (hàng `/budget`), không đổi kết thúc dòng (CRLF) của các dòng khác.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: describe recurring expenses on the budget page"
```

---

### Task 10: Checkpoint

- [ ] **Step 1:** `npx tsc --noEmit` — Expected: không lỗi.
- [ ] **Step 2:** `npm run lint` — Expected: sạch.
- [ ] **Step 3:** `npm run format:check` — Expected: sạch (nếu không: `npx prettier --write <file>` rồi commit `chore: format` riêng).
- [ ] **Step 4:** `npm run test` — Expected: toàn bộ suite PASS; so với số Plan 7 báo (203 file / 2.726 test) thêm đúng 4 file và 58 test → 207 file / 2.784 test (Task 1: 5, Task 2: 11, Task 3: 8, Task 4: 5, Task 5: 8, Task 6: 6, Task 7: 11, Task 8: 4). Lệch thì đối chiếu từng task trước khi báo.
- [ ] **Step 5:** `git diff developer --stat` — rà: chỉ các file ở `## Cấu trúc file`; không có `expense-list-card.tsx`, `src/lib/download-file.ts`, `use-data-management.ts` (thuộc Plan 9), không có file của trang Tổng quan hay `/api/sync`.
- [ ] **Step 6:** Báo lại chủ repo: danh sách commit, kết quả 4 lệnh trên, các quyết định đã áp dụng (Q1-A … Q5-A hoặc lựa chọn khác nếu chủ repo đã chọn), đoạn "cũ" nào phải dừng vì không khớp (nếu có), và mời làm "Kiểm tra tay". Không merge trước khi chủ repo duyệt.

### Kiểm tra tay

Chạy `npm run dev`, mở `http://localhost:3000`. Dưới đây "hôm nay" là ngày D của tháng; chọn hạn theo D.

1. **Sao lưu trước:** Cài đặt → Xuất file JSON. Giữ file để khôi phục ở bước cuối.
2. **Vị trí và thêm mẫu:** `/budget` → thẻ "Khoản chi định kỳ" nằm ngay dưới hàng "Ghi khoản chi" / "Chi theo nhãn (tháng này)", trên "Khoản chi tháng này"; chưa có mẫu thì hiện câu mời thêm. Bấm "Thêm": hộp KHÔNG có chip "Quẹt thẻ" / "Trả nợ thẻ". Thêm "Tiền nhà" 3.000.000 ₫, nhãn "Tiền trọ", hạn = D (hoặc nhỏ hơn D); "Internet" 250.000 ₫, không nhãn, hạn = D + 1 (bỏ qua nếu D là ngày cuối tháng); "Netflix" 260.000 ₫, không hạn. Kỳ vọng: mỗi lần toast "Đã thêm khoản định kỳ", hộp đóng; thứ tự Tiền nhà → Internet → Netflix; chỉ Tiền nhà có chữ đỏ "Đến hạn"; cả 3 có nút "Ghi".
3. **Ô hạn:** mở "Thêm", gõ chữ vào ô hạn — không vào; gõ 32 hoặc 0 — nút Lưu khoá, ô báo "Chọn 1 ngày từ 1 đến 31, hoặc để trống". Huỷ.
4. **Ghi có sửa số tiền:** bấm "Ghi" ở Tiền nhà. Kỳ vọng hộp `Ghi "Tiền nhà"`, dòng "🏠 Tiền trọ · ghi vào hôm nay", ô Số tiền 3.000.000. Sửa thành 3.100.000, bấm "Ghi khoản chi". Kỳ vọng: toast `Đã ghi "Tiền nhà"`; dòng mẫu hiện "✓ Đã ghi <D/tháng>", mất nút Ghi và chữ "Đến hạn"; "Khoản chi tháng này" có khoản 3.100.000 ₫ ghi chú "Tiền nhà" vào hôm nay; số "đã chi" tăng 3.100.000; mở "Sửa" mẫu Tiền nhà thấy vẫn 3.000.000.
5. **Xoá khoản chi đã ghi:** xoá khoản "Tiền nhà" vừa ghi ở "Khoản chi tháng này". Kỳ vọng: mẫu Tiền nhà về nút "Ghi" + "Đến hạn". Ghi lại 1 lần cho các bước sau. Sửa số tiền khoản chi đó ở "Khoản chi tháng này": mẫu vẫn "Đã ghi".
6. **Ghi trùng từ 2 tab:** tab A và tab B cùng mở `/budget`. Tab A bấm "Ghi" ở Internet (hộp mở, chưa bấm). Tab B ghi Internet. Tab A bấm "Ghi khoản chi". Kỳ vọng: toast `"Internet" đã ghi tháng này.`, hộp vẫn mở; Huỷ → dòng Internet ở tab A hiện "Đã ghi"; "Khoản chi tháng này" chỉ có 1 khoản Internet.
7. **Sửa / xoá mẫu (kể cả 2 tab):** "Sửa" Netflix, đổi số tiền, Lưu → toast "Đã cập nhật khoản định kỳ". Tab A mở "Sửa" Netflix; tab B sửa Netflix số khác; tab A bấm Lưu → toast "Khoản định kỳ này vừa thay đổi ở nơi khác. Mở lại để xem bản mới nhất.", hộp vẫn mở. Tab A bấm thùng rác Netflix (hộp xác nhận mở); tab B xoá Netflix → hộp xác nhận ở tab A tự đóng.
8. **Nhãn đổi ở Cài đặt:** Cài đặt → đổi emoji (hoặc màu) của nhãn "Tiền trọ". Quay lại `/budget`: dòng mẫu Tiền nhà hiện emoji mới; xoá khoản Tiền nhà đã ghi rồi "Ghi" lại → hộp và khoản chi mới mang emoji mới. Tắt nhãn "Tiền trọ" ở Cài đặt: mẫu vẫn hiện và ghi với nhãn cũ (bản chụp của mẫu).
9. **Xoá mẫu, id dùng lại:** xoá mẫu Internet (đã ghi tháng này) → hộp xác nhận nói "Các khoản chi đã ghi từ mẫu này vẫn giữ nguyên."; bấm Xoá → toast "Đã xoá khoản định kỳ", khoản Internet vẫn ở "Khoản chi tháng này". Thêm ngay 1 mẫu mới (vd. "Gym"): mẫu mới hiện nút "Ghi", KHÔNG bị coi là "Đã ghi".
10. **Bộ nhớ đầy:** DevTools → Console:
    ```js
    window.__setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === "budget-data") throw new DOMException("Giả lập bộ nhớ đầy", "QuotaExceededError")
      return window.__setItem.call(this, key, value)
    }
    ```
    Thử thêm 1 mẫu, ghi 1 mẫu, xoá 1 mẫu. Kỳ vọng: lần lượt toast "Không thể thêm khoản định kỳ. Vui lòng thử lại." / "Không thể ghi khoản chi. Vui lòng thử lại." / "Không thể xoá khoản định kỳ. Vui lòng thử lại.", hộp vẫn mở, danh sách không đổi. Khôi phục: `Storage.prototype.setItem = window.__setItem`.
11. **Ẩn số tiền:** bật ẩn số tiền → mọi số trên thẻ thành dấu chấm; mở "Ghi" / "Sửa": ô Số tiền bị che khi không focus.
12. **Bề rộng:** màn hẹp (điện thoại) → 1 cột, tên dài tự xuống dòng, nút "Ghi" không đè tên, nút Sửa/Xoá không bị đẩy ra ngoài; màn rộng → 2 cột.
13. **Xoá toàn bộ:** Cài đặt → "Xoá toàn bộ dữ liệu" (chỉ mở hộp, KHÔNG bấm xoá) → danh sách "Sẽ xoá" có "N khoản chi định kỳ". Huỷ.
14. **Xuất / nhập:** Cài đặt → Xuất file JSON → mở file thấy `budget.recurring` và `recurringId` trên khoản chi đã ghi. Rồi khôi phục: Cài đặt → Nhập từ file → chọn file ở bước 1 → Thay dữ liệu. Kỳ vọng: không còn mẫu nào (bản sao cũ chưa có `recurring` vẫn nạp được), khoản chi, lương, khoản thu về đúng như trước khi kiểm tra.
