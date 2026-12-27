# Lọc, tìm kiếm khoản chi và xuất CSV (Chi tiêu) Implementation Plan

> **Cho agent thực thi:** làm lần lượt từng task theo thứ tự, mỗi step là 1 checkbox (`- [ ]`); có skill superpowers:subagent-driven-development hay superpowers:executing-plans thì dùng.

**Nhánh:** `feat/budget-expense-filter-csv` (Plan 9 — cuối chuỗi nâng cấp Chi tiêu; viết như thể Plan 7 `feat/budget-other-income` và Plan 8 `feat/budget-recurring-expenses` đã merge)

**Goal:** Thẻ "Khoản chi tháng này" ở `/budget` có thanh lọc: tìm khoản chi theo ghi chú/nhãn/thẻ không cần gõ dấu, chọn mốc thời gian (Tháng này, Tháng trước, 3 tháng gần nhất, Năm nay, Tất cả), lọc theo 1 hay nhiều nhãn, và "Xuất CSV" đúng các khoản đang khớp để mở bằng Excel/Google Sheets. Để mặc định thì thẻ y như hiện nay.

**Architecture:** Không đổi dữ liệu lưu: `budget-data` giữ nguyên schema, không bump `EXPORT_VERSION`, không thêm key localStorage. Bộ lọc là `useState` bên trong `ExpenseListCard`, không lưu đi đâu (mở lại trang là về "Tháng này"). Logic lọc thuần nằm ở `src/features/budget/expense-filter.ts`, dựng CSV thuần ở `src/features/budget/expense-csv.ts` (chỉ feature budget dùng nên không lên `src/lib/`). Tải file dùng chung với file sao lưu JSON ở Cài đặt qua helper mới `src/lib/download-file.ts` (`downloadBlob`); `exportData` của `useDataManagement` chuyển sang gọi helper này ở 1 task `refactor:` riêng. `ExpenseListCard` nhận MỌI khoản chi + `currentMonth` rồi tự lọc; `BudgetView` bỏ `monthExpenses`.

**Tech Stack:** Next.js 16.3 (App Router), React 19.2, TypeScript strict, Base UI (DropdownMenu, Popover đã có ở `src/components/ui/`), lucide-react, sonner, Vitest + React Testing Library (jsdom).

**Spec:** Không có spec riêng. Thiết kế chốt trong buổi lên kế hoạch nâng cấp Chi tiêu ngày 2026-12-27, ghi ở `## Quyết định cần duyệt` (Q1–Q6).

---

## Global Constraints

- Tách nhánh `feat/budget-expense-filter-csv` từ `developer` **sau khi Plan 8 (`feat/budget-recurring-expenses`) đã merge** (Plan 7 `feat/budget-other-income` merge trước Plan 8). Không commit thẳng lên `developer`/`main`. Không push trừ khi chủ repo yêu cầu.
- Mỗi task đúng 1 commit (`feat:` / `refactor:` / `docs:` theo CLAUDE.md §5), kèm dòng attribution mà phiên thực thi yêu cầu. Trước mỗi commit: tự đọc lại `git diff`, chạy `npx prettier --write <các file vừa sửa trong src/>` (Husky pre-commit chạy lint + kiểm định dạng và sẽ chặn commit nếu sai). KHÔNG chạy prettier trên `README.md`/`CLAUDE.md`.
- Không thêm dependency. Không chạy `next dev` trong lúc thực thi (nó ghi lại khối trong `AGENTS.md`). "Kiểm tra tay" là việc của chủ repo.
- CLAUDE.md §3: plan này không đọc/ghi localStorage mới và không đụng hook dữ liệu nào (`use-budget.ts` giữ nguyên). Bộ lọc chỉ là state giao diện.
- CLAUDE.md §3 (feature-sliced): `expense-filter.ts` và `expense-csv.ts` chỉ `expense-list-card.tsx` dùng nên nằm ở `src/features/budget/`, không export qua barrel `index.ts`. `downloadBlob` dùng ở 2 feature (budget, settings) nên nằm ở `src/lib/download-file.ts`, test ở `src/lib/__tests__/download-file.test.ts`.
- CLAUDE.md §4: bố cục bên trong Card dùng container query (`@xl:`), không dùng `sm:`/`md:` bên trong Card; props có `interface` riêng; không `any`. Mọi số tiền HIỂN THỊ đi qua `formatMoney(x, hidden)`. File CSV thì luôn ghi số thật (Q5, như file JSON sao lưu).
- Test nằm trong `__tests__/` mirror cây thư mục. `vi.mock("sonner", …)` như các test bên cạnh. jsdom không có `URL.createObjectURL`: test của thẻ mock cả `@/lib/download-file`, test của helper tự gắn bản giả. Đọc lại Blob CSV bằng `FileReader.readAsArrayBuffer` + `new TextDecoder("utf-8", { ignoreBOM: true })` (`readAsText` tự bỏ BOM nên không kiểm được BOM).
- Chạy từng file test bằng `npx vitest run <path>`. `npx tsc --noEmit` chạy ở Task 5 (prop bắt buộc mới `currentMonth`) và ở Checkpoint. Toàn bộ suite, `npm run lint`, `npm run format:check` chỉ chạy ở task Checkpoint.
- Task xanh là commit ngay rồi làm tiếp task sau, không dừng giữa plan. Việc cần chủ repo bấm tay gom vào "Kiểm tra tay"; chỉ merge sau khi chủ repo kiểm tra và duyệt.
- **Mọi chỗ sửa được neo bằng đoạn code hiện có trích nguyên văn, không bao giờ theo số dòng.** Plan 7 và 8 merge trước nên đọc lại cả file trước mỗi task; đoạn trích nào không còn khớp nguyên văn thì dừng task đó và báo lại, không đoán.
- File trong working tree là CRLF (Windows `core.autocrlf`). Lệnh `sed` duy nhất của plan (Task 5) neo cuối dòng bằng `\r?$`; lệnh `sed`/`grep` nào tự thêm mà neo cuối dòng cũng phải dùng `\r?$`.
- Đường cơ sở trên `developer` trước Plan 7 (`5628545`): `npx tsc --noEmit` sạch, lint sạch, format sạch, 202 file test / 2.684 test xanh. Plan 7 thêm 1 file / 42 test, Plan 8 thêm phần của nó (xem Checkpoint của Plan 8). Plan này thêm 3 file test và 62 test.

## Quyết định cần duyệt

### Q1 — Chọn khoảng thời gian

- **A. 5 mốc cố định trong 1 menu:** Tháng này (mặc định), Tháng trước, 3 tháng gần nhất (gồm cả tháng này), Năm nay (cả năm dương lịch của tháng đang chạy), Tất cả. Bấm 1 lần là xong. Tiêu đề thẻ đổi theo mốc ("Khoản chi tháng trước", "Khoản chi 3 tháng gần nhất", "Khoản chi năm nay", "Tất cả khoản chi"), tên file CSV cũng theo mốc. Không xem được 1 tháng bất kỳ ở xa (vd. tháng 3 năm ngoái); muốn vậy thì chọn "Tất cả" rồi tìm, hoặc xuất CSV rồi lọc trong Excel.
- **B. Ô "Từ ngày" – "Đến ngày" tự gõ** (`dd/mm/yyyy`, đọc bằng `parseDayInput`, hiện bằng `formatDayInput`). Chọn được khoảng bất kỳ, nhưng lần nào xem tháng trước cũng phải gõ 2 ngày; trên điện thoại 2 ô ngày chiếm thêm 1 hàng; ngày gõ sai phải có trạng thái lỗi.
- **C. Cả hai:** menu A thêm mục cuối "Tự chọn…" mở 2 ô ngày như B.
- **Khuyên dùng: A** — phủ các câu hay hỏi ("tháng trước tiêu gì", "cả năm nay bao nhiêu"), 1 lần bấm, không có trạng thái lỗi. Nâng lên C sau vẫn được: mốc mới chỉ là 1 giá trị thêm vào `ExpenseRange`.
- Nếu chọn B: `ExpenseFilter.range` thay bằng `from: string; to: string` (dayKey, mặc định ngày 1 và ngày cuối tháng đang chạy); `inRange(dayKey, from, to)` so chuỗi; Task 1 bỏ `EXPENSE_RANGES`/`rangeLabel`/`rangeTitle`, `isDefaultFilter` so với tháng đang chạy; Task 2 đặt tên file `chi-tieu-<from>-den-<to>.csv`; Task 5 thay menu bằng 2 `Field` (placeholder `dd/mm/yyyy`; ngày sai thì viền đỏ và giữ bộ lọc cũ), tiêu đề thẻ "Khoản chi <từ> – <đến>"; test Task 1/2/5 viết lại theo. Nếu chọn C: giữ nguyên plan, thêm 1 task ngay sau Task 5: mốc `"custom"` + `from`/`to` trong `ExpenseFilter`, mục "Tự chọn…" cuối menu mở 2 ô ngày như B, tên file `chi-tieu-<from>-den-<to>.csv`.

### Q2 — Khoản chi của tháng đã qua có sửa/xoá được không

- **A. Chỉ xem.** Khoản chi ngoài tháng đang chạy không có nút Sửa/Xoá. Khi danh sách đang hiện có khoản của tháng đã qua thì có 1 dòng nhỏ: "Khoản chi của các tháng đã qua chỉ để xem, không sửa hay xoá được." Giữ đúng quy tắc hiện có của trang: khoản chi luôn ghi vào hôm nay, tháng đã qua chỉ còn đổi được qua tất toán. Sửa 1 khoản cũ sẽ làm lệch số đã tất toán của tháng đó và đổi nợ thẻ của 1 lần quẹt đã cũ.
- **B. Sửa/xoá được ở mọi tháng.** Mọi dòng đều có Sửa/Xoá. Sửa 1 khoản của tháng đã tất toán làm tháng đó lệch lại; tháng đó hiện lại ở danh sách tháng cũ còn lệch (`unsettledPastMonths`) để tất toán thêm.
- **Khuyên dùng: A** — bộ lọc là để xem và xuất. B mở ra 1 đường sửa sổ cũ mà trang đang cố ý chặn.
- Nếu chọn B: trước khi làm, đọc `updateExpense`/`removeExpense` trong `src/lib/budget/use-budget.ts` và `EditExpenseModal`; thấy chỗ nào giả định khoản chi thuộc tháng đang chạy thì dừng và báo lại. Task 7 bỏ `editable` (khối Sửa/Xoá giữ nguyên như cũ) và bỏ dòng ghi chú `listsPastMonths`; 2 test đầu của describe "tháng đã qua" thay bằng 1 test: khoản tháng 8 có nút "Sửa khoản chi Không gắn thẻ", bấm thì gọi `onEdit` với đúng khoản đó; hộp xác nhận xoá (đang ghi `formatDayKey(deleting.dayKey)`) đổi sang `formatDayKeyWithYear` khi khác năm. Kiểm tra tay bước 4 đổi theo.

### Q3 — Dấu ngăn cột của file CSV

- **A. Dấu phẩy + BOM UTF-8 (RFC 4180).** Google Sheets (Tệp → Nhập), Numbers, LibreOffice và Excel trên máy đặt định dạng vùng English mở đúng 7 cột, đúng tiếng Việt. Excel trên Windows đặt định dạng vùng Việt Nam (dấu ngăn danh sách là `;`) mà bấm đúp file thì cả dòng dồn vào cột A. Vẫn mở đúng được qua Data → From Text/CSV → Delimiter: Comma.
- **B. Dấu chấm phẩy.** Excel Windows vùng Việt Nam bấm đúp là ra đúng cột. Google Sheets nhập thì phải chọn (hoặc tự nhận) "Dấu chấm phẩy"; Excel vùng English bấm đúp thì dồn 1 cột.
- **Cách tự kiểm:** "Kiểm tra tay" bước 10 — bấm đúp file CSV trên chính máy Windows hay dùng. Ra đủ 7 cột thì giữ A; dồn hết vào cột A thì chọn B.
- **Khuyên dùng: A** — định dạng chuẩn, mở đúng ở mọi nơi trừ đúng 1 trường hợp (bấm đúp ở Excel vùng Việt Nam), mà trường hợp đó vẫn có đường nhập đúng. Đổi sau khi merge cũng chỉ là 1 hằng số.
- Nếu chọn B: Task 2 đổi `const CSV_DELIMITER = ","` thành `const CSV_DELIMITER = ";"` (sửa comment trên hằng cho khớp) và test `"uses a comma between columns"` thành `it("uses a semicolon between columns", () => { expect(CSV_DELIMITER).toBe(";") })`. Mọi test khác dựng kỳ vọng bằng `CSV_DELIMITER` nên không đổi. Task 9 README: "dấu phẩy" → "dấu chấm phẩy".

### Q4 — Tìm không cần gõ dấu

- **A. Không phân biệt hoa/thường, không cần dấu:** "ca phe" ra "Cà phê", "di cho" ra "Đi chợ" (NFD bỏ dấu, `đ` → `d`). Tìm trong ghi chú, tên nhãn (kể cả "Không gắn thẻ") và dòng thẻ ("Thẻ Visa", "Thẻ đã xoá"), tức đúng chữ hiện trên dòng khoản chi. Gõ nhiều chữ thì khoản chi phải có đủ mọi chữ, thứ tự nào cũng được. Đổi lại: gõ có dấu "phở" cũng ra "phố", không lọc chính xác theo dấu được.
- **B. Đúng chữ, chỉ bỏ phân biệt hoa/thường.** Phải gõ đủ dấu như lúc ghi; điện thoại không bật bộ gõ tiếng Việt thì không tìm được chữ có dấu.
- **Khuyên dùng: A** — ghi chú ngắn, trùng chữ khác dấu hiếm khi làm sai kết quả, còn gõ không dấu thì nhanh hơn hẳn.
- Nếu chọn B: Task 1 `normalizeSearch` chỉ còn `text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim()`; test `"drops Vietnamese marks, đ and letter case"` đổi kỳ vọng thành giữ dấu; các chuỗi tìm không dấu trong test Task 1/6/7/8 ("ca phe", "MUA SAM", "bach kim", "khong gan", "da sua", "ca phe visa", "pho", "the", "tien nha") đổi thành có dấu ("cà phê", "MUA SẮM", "bạch kim", "không gắn", "đá sữa", "cà phê visa", "phở", "thẻ", "tiền nhà"). Task 9 README bỏ "(không cần gõ dấu)".

### Q5 — "Xuất CSV" xuất những gì

- **A. Đúng các khoản đang khớp bộ lọc,** kể cả các ngày chưa vẽ vì "Xem thêm". Muốn cả năm thì chọn "Năm nay", muốn tất cả thì "Tất cả". Tên file theo mốc (`chi-tieu-2026-12.csv`, `chi-tieu-nam-2026.csv`, `chi-tieu-tat-ca-2026-12-27.csv`…), thêm `-loc` khi đang lọc theo nhãn/chữ. Toast "Đã xuất N khoản chi". Nút khoá khi không có khoản nào khớp.
- **B. Luôn xuất mọi khoản chi,** bỏ qua bộ lọc, tên file `chi-tieu-tat-ca-<ngày>.csv`. Muốn riêng 1 tháng thì phải lọc lại trong Excel.
- **Khuyên dùng: A** — thấy gì xuất nấy, toast nói rõ số khoản.
- Nếu chọn B: Task 8 `exportCsv` dùng `expenses` thay `matched`, tên file `expenseCsvFileName({ ...DEFAULT_EXPENSE_FILTER, range: "all" }, currentMonth, dayKey())`, toast `Đã xuất ${expenses.length} khoản chi`, nút khoá khi `expenses.length === 0`; test Task 8: "downloads this month's expenses…" kỳ vọng `buildExpenseCsv([...EXPENSES, AUGUST])` và tên `chi-tieu-tat-ca-${dayKey()}.csv`, "exports only what the search kept…" đổi thành xuất đủ cả 3 khoản, "locks Xuất CSV while nothing matches" đổi thành nút vẫn bật. `expenseCsvFileName` ở Task 2 giữ nguyên.

### Q6 — Chip nhãn: hộp bật ra hay hàng luôn hiện

- **A. Nút "Nhãn" mở 1 hộp (Popover) chứa các chip.** Nút ghi "Nhãn (2)" khi đang chọn 2 nhãn. Hộp không tự đóng khi bấm chip nên chọn được nhiều nhãn liền. Thanh lọc gọn, 1–2 hàng dù có bao nhiêu nhãn; phải bấm 1 lần mới thấy chip.
- **B. Hàng chip luôn hiện dưới ô tìm.** Thấy ngay nhãn nào đang chọn, nhưng tháng có hơn chục nhãn thì hàng chip 2–3 dòng đẩy danh sách xuống (nhất là trên điện thoại), và chữ trên chip trùng với chữ ở dòng khoản chi.
- **Khuyên dùng: A** — thẻ khoản chi là thẻ hay dùng nhất của trang, giữ nó gọn.
- Nếu chọn B: Task 6 bỏ `Popover`, vẽ `<div role="group" aria-label="Lọc theo nhãn">` luôn hiện ngay dưới hàng ô tìm/nút (khi `tagChips.length > 0`); helper test `openTagFilter` chỉ còn `return screen.getByRole("group", { name: "Lọc theo nhãn" })` (không bấm nút); kiểm "Nhãn (1)"/"Nhãn (2)" đổi thành đếm chip `aria-pressed="true"`; 3 assertion cũ của `expense-list-card.test.tsx` dùng `screen.getByText(...)` sẽ gặp 2 chỗ trùng chữ khi thẻ có khoản chi, phải khoanh vào dòng khoản chi bằng `within(screen.getAllByTestId("expense-row")[i])`: `screen.getByText("Mua sắm")` và `screen.getByText("Không gắn thẻ")` (test đầu tiên của file) và `screen.getByText("Quẹt thẻ")` (test có `const label = screen.getByText("Quẹt thẻ")`).

## Phạm vi

| Hạng mục | Mô tả (file) | Task |
| --- | --- | --- |
| Lọc thuần | Mốc thời gian, nhãn, chữ không dấu, danh sách chip nhãn (`src/features/budget/expense-filter.ts`, mới) | Task 1 (Q1-A, Q4-A) |
| CSV thuần | Nội dung file (BOM, CRLF, ô chặn công thức, số tiền trần), tên file theo mốc (`src/features/budget/expense-csv.ts`, mới) | Task 2 (Q3-A) |
| Tải file dùng chung | `downloadBlob(name, blob)` (`src/lib/download-file.ts`, mới) | Task 3 |
| Sao lưu JSON qua helper | `exportData` (`src/features/settings/hooks/use-data-management.ts`), hành vi không đổi | Task 4 |
| Mốc thời gian | Menu mốc, tiêu đề theo mốc, dòng "N khoản · đã chi X", "Xoá lọc", ẩn "Chốt sổ"/"Vàng/bạc" khi lọc (`expense-list-card.tsx`); `BudgetView` truyền mọi khoản chi + `currentMonth` (`budget-view.tsx`) | Task 5 (Q1-A) |
| Tìm + nhãn | Ô tìm, hộp "Nhãn" chọn nhiều nhãn, lọc theo chữ/nhãn thì mở sẵn mọi ngày | Task 6 (Q4-A, Q6-A) |
| Tháng đã qua, năm, danh sách dài | Không Sửa/Xoá ngoài tháng đang chạy, ngày khác năm kèm năm, vẽ 31 ngày mỗi lần + "Xem thêm" | Task 7 (Q2-A) |
| Xuất CSV | Nút "Xuất CSV", toast, tên file theo bộ lọc | Task 8 (Q3-A, Q5-A) |
| README | Hàng `/budget`, bảng `src/lib/` | Task 9 |
| Không làm | Khoản thu ngoài lương (Plan 7) và mẫu chi định kỳ (Plan 8) không vào bộ lọc hay CSV. Khoản chi do mẫu định kỳ tạo ra vẫn là khoản chi thường nên vẫn có trong danh sách và CSV, nhưng không có cột riêng cho `recurringId`. Không lọc theo khoảng số tiền, không lưu bộ lọc, không xuất `.xlsx`. Khối "Chốt sổ"/"Vàng/bạc tháng này" không vào CSV. "Đã chi" ở đầu trang, thẻ Tất toán và các biểu đồ không theo bộ lọc | — |

## Thay đổi ảnh hưởng tới các phần sau

- `ExpenseListCard` có prop BẮT BUỘC mới `currentMonth: string` (YYYY-MM), và `expenses` giờ là MỌI khoản chi (thẻ tự lọc theo mốc), không còn là khoản chi tháng này. Nơi render thẻ (hiện chỉ `budget-view.tsx`) truyền `expenses={expenses}` + `currentMonth={currentMonth}`; test dựng thẻ phải truyền `currentMonth`.
- `budget-view.tsx` bỏ `const monthExpenses = …`. Comment trên `const monthSettlements` và comment trên `const monthMetalMoves` đổi văn bản (văn bản mới trích nguyên ở Task 5 Step 3 (h)); plan sau neo vào thì dùng văn bản mới.
- Tiêu đề Card là `rangeTitle(filter.range)`, mặc định vẫn "Khoản chi tháng này", nên test nào tìm thẻ bằng `getByText("Khoản chi tháng này").closest("section")` vẫn chạy. Thẻ có thêm các phần tử có tên: searchbox "Tìm khoản chi", nút "Khoảng thời gian: <mốc>", "Nhãn"/"Nhãn (n)", "Xuất CSV" (chỉ khi đã có ít nhất 1 khoản chi), "Xoá lọc" và `data-testid="expense-filter-result"` (chỉ khi đang lọc). Test sau tìm nút toàn trang bằng regex `/Xoá/` cần biết "Xoá lọc" có thể xuất hiện.
- `ExpenseListCard` gọi `toast` (sonner) và `downloadBlob` (`@/lib/download-file`). Test của thẻ mock cả hai.
- Module mới: `src/features/budget/expense-filter.ts` (`DEFAULT_EXPENSE_FILTER`, `EXPENSE_RANGES`, `filterExpenses`, `filtersByContent`, `inRange`, `isDefaultFilter`, `normalizeSearch`, `rangeLabel`, `rangeTitle`, `tagOptions`, các type `ExpenseFilter`, `ExpenseRange`, `TagOption`), `src/features/budget/expense-csv.ts` (`buildExpenseCsv`, `CSV_DELIMITER`, `expenseCsvFileName`). Plan sau thêm trường vào `Expense` mà muốn có trong CSV thì thêm cột ở `CSV_HEADER` + `expenseRow` (và test).
- `src/lib/download-file.ts` (`downloadBlob(name, blob)`): mọi chỗ tải file mới đi qua helper này. `useDataManagement().exportData` đã dùng nó (tên file, nội dung, toast không đổi).
- Không đổi: `budget-data`, `EXPORT_VERSION`, `parseImportPayload`, `isSnapshotEmpty`, `use-budget.ts`, `budget-calculations.ts`.
- README: hàng `/budget` thêm 1 câu ở cuối hàng (sau `không cộng vào số đã chi hay tất toán)`); bảng `src/lib/` thêm hàng `download-file.ts` ngay trước hàng `format.ts`.

## Cấu trúc file

```
src/features/budget/
├── expense-filter.ts              # Task 1 (mới)
├── expense-csv.ts                 # Task 2 (mới)
└── components/
    ├── expense-list-card.tsx      # Task 5, 6, 7, 8
    └── budget-view.tsx            # Task 5
src/lib/
└── download-file.ts               # Task 3 (mới)
src/features/settings/hooks/
└── use-data-management.ts         # Task 4
README.md                          # Task 9
Test:
src/features/budget/__tests__/expense-filter.test.ts                  # Task 1 (mới)
src/features/budget/__tests__/expense-csv.test.ts                     # Task 2 (mới)
src/lib/__tests__/download-file.test.ts                               # Task 3 (mới)
src/features/settings/__tests__/hooks/use-data-management.test.ts     # Task 4
src/features/budget/__tests__/components/expense-list-card.test.tsx   # Task 5, 6, 7, 8
src/features/budget/__tests__/components/budget-view.test.tsx         # Task 5
```

---

### Task 1: Logic lọc khoản chi theo mốc, nhãn và chữ không dấu

**Files:**
- Create: `src/features/budget/expense-filter.ts`
- Test: `src/features/budget/__tests__/expense-filter.test.ts` (mới)

**Interfaces:**
```ts
type ExpenseRange = "this-month" | "last-month" | "3-months" | "this-year" | "all"
interface ExpenseFilter { range: ExpenseRange; tags: string[]; query: string }
interface TagOption { label: string; emoji: string }
const DEFAULT_EXPENSE_FILTER: ExpenseFilter // { range: "this-month", tags: [], query: "" }
const EXPENSE_RANGES: ExpenseRange[]
function rangeLabel(range: ExpenseRange): string
function rangeTitle(range: ExpenseRange): string
function inRange(dayKey: string, range: ExpenseRange, currentMonth: string): boolean
function normalizeSearch(text: string): string
function filtersByContent(filter: ExpenseFilter): boolean
function isDefaultFilter(filter: ExpenseFilter): boolean
function filterExpenses(expenses: Expense[], filter: ExpenseFilter, currentMonth: string): Expense[]
function tagOptions(expenses: Expense[], range: ExpenseRange, currentMonth: string, selected: string[]): TagOption[]
```

- [ ] **Step 1: Viết test thất bại**

Tạo `src/features/budget/__tests__/expense-filter.test.ts`:

```ts
import { describe, it, expect } from "vitest"

import { UNTAGGED_EMOJI, UNTAGGED_LABEL } from "@/lib/budget/budget-calculations"
import type { Expense } from "@/lib/budget/types"
import {
  DEFAULT_EXPENSE_FILTER,
  EXPENSE_RANGES,
  filterExpenses,
  filtersByContent,
  inRange,
  isDefaultFilter,
  normalizeSearch,
  rangeLabel,
  rangeTitle,
  tagOptions,
  type ExpenseFilter,
} from "../expense-filter"

// Tháng đang chạy của mọi test (trừ khi ghi khác).
const CURRENT = "2026-12"
const FOOD = { label: "Ăn uống", emoji: "🍔", tint: "#F0ECFE" }
const SHOPPING = { label: "Mua sắm", emoji: "🛍️", tint: "#E7F6EF" }
const SWIPE_TAG = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }

function filter(overrides: Partial<ExpenseFilter> = {}): ExpenseFilter {
  return { ...DEFAULT_EXPENSE_FILTER, ...overrides }
}

describe("inRange", () => {
  it("keeps only the running month for Tháng này", () => {
    expect(inRange("2026-12-01", "this-month", CURRENT)).toBe(true)
    expect(inRange("2026-12-31", "this-month", CURRENT)).toBe(true)
    expect(inRange("2026-11-30", "this-month", CURRENT)).toBe(false)
    expect(inRange("2025-12-15", "this-month", CURRENT)).toBe(false)
  })

  it("keeps only the month before for Tháng trước, across a new year too", () => {
    expect(inRange("2026-11-30", "last-month", CURRENT)).toBe(true)
    expect(inRange("2026-12-01", "last-month", CURRENT)).toBe(false)
    expect(inRange("2026-10-31", "last-month", CURRENT)).toBe(false)
    expect(inRange("2025-12-31", "last-month", "2026-01")).toBe(true)
  })

  it("counts this month and the 2 before it as 3 tháng gần nhất", () => {
    expect(inRange("2026-10-01", "3-months", CURRENT)).toBe(true)
    expect(inRange("2026-12-27", "3-months", CURRENT)).toBe(true)
    expect(inRange("2026-09-30", "3-months", CURRENT)).toBe(false)
    expect(inRange("2025-11-15", "3-months", "2026-01")).toBe(true)
    expect(inRange("2025-10-31", "3-months", "2026-01")).toBe(false)
    // Ngày sau tháng đang chạy (đồng hồ máy từng chạy sai lúc ghi) không phải "gần nhất".
    expect(inRange("2027-01-02", "3-months", CURRENT)).toBe(false)
  })

  it("keeps the whole calendar year of the running month for Năm nay", () => {
    expect(inRange("2026-01-01", "this-year", CURRENT)).toBe(true)
    expect(inRange("2026-12-31", "this-year", "2026-03")).toBe(true)
    expect(inRange("2025-12-31", "this-year", CURRENT)).toBe(false)
  })

  it("keeps everything for Tất cả, even a day key that is not a date", () => {
    expect(inRange("2019-05-05", "all", CURRENT)).toBe(true)
    expect(inRange("garbage", "all", CURRENT)).toBe(true)
  })
})

describe("normalizeSearch", () => {
  it("drops Vietnamese marks, đ and letter case", () => {
    expect(normalizeSearch("Cà PHÊ sữa đá")).toBe("ca phe sua da")
    expect(normalizeSearch("Đi chợ Tết")).toBe("di cho tet")
    expect(normalizeSearch("Ăn trưa ở Ẩm thực Huế")).toBe("an trua o am thuc hue")
  })

  it("reads the composed and the decomposed spelling of a word alike", () => {
    expect(normalizeSearch("phở".normalize("NFC"))).toBe(normalizeSearch("phở".normalize("NFD")))
  })

  it("trims and collapses spaces", () => {
    expect(normalizeSearch("  tiền   nhà \t")).toBe("tien nha")
    expect(normalizeSearch("   ")).toBe("")
  })
})

describe("filterExpenses", () => {
  const LUNCH: Expense = { id: 5, dayKey: "2026-12-20", amount: 50_000, tag: FOOD, note: "Cà phê sữa đá" }
  const SHOES: Expense = { id: 4, dayKey: "2026-12-02", amount: 900_000, tag: SHOPPING }
  const RENT: Expense = { id: 3, dayKey: "2026-11-05", amount: 3_000_000, tag: null, note: "Tiền nhà" }
  const SWIPE: Expense = {
    id: 2,
    dayKey: "2026-10-10",
    amount: 400_000,
    tag: SWIPE_TAG,
    card: { kind: "swipe", cardName: "Visa Bạch Kim" },
  }
  const ORPHAN: Expense = {
    id: 1,
    dayKey: "2025-06-01",
    amount: 70_000,
    tag: FOOD,
    card: { kind: "swipe", cardName: null },
  }
  const ALL = [LUNCH, SHOES, RENT, SWIPE, ORPHAN]
  const EVERYTHING = filter({ range: "all" })

  it("shows only this month by default, keeping the order it is given", () => {
    expect(filterExpenses(ALL, DEFAULT_EXPENSE_FILTER, CURRENT)).toEqual([LUNCH, SHOES])
    expect(filterExpenses([SHOES, LUNCH], DEFAULT_EXPENSE_FILTER, CURRENT)).toEqual([SHOES, LUNCH])
  })

  it("narrows by time range", () => {
    expect(filterExpenses(ALL, filter({ range: "last-month" }), CURRENT)).toEqual([RENT])
    expect(filterExpenses(ALL, filter({ range: "3-months" }), CURRENT)).toEqual([LUNCH, SHOES, RENT, SWIPE])
    expect(filterExpenses(ALL, filter({ range: "this-year" }), CURRENT)).toEqual([LUNCH, SHOES, RENT, SWIPE])
    expect(filterExpenses(ALL, EVERYTHING, CURRENT)).toEqual(ALL)
  })

  it("keeps the expenses carrying any picked tag, untagged ones under Không gắn thẻ", () => {
    expect(filterExpenses(ALL, { ...EVERYTHING, tags: ["Ăn uống"] }, CURRENT)).toEqual([LUNCH, ORPHAN])
    expect(filterExpenses(ALL, { ...EVERYTHING, tags: ["Mua sắm", UNTAGGED_LABEL] }, CURRENT)).toEqual([SHOES, RENT])
  })

  it("finds the typed words in the note, the tag and the card line, ignoring marks and case", () => {
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "ca phe" }, CURRENT)).toEqual([LUNCH])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "MUA SAM" }, CURRENT)).toEqual([SHOES])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "bach kim" }, CURRENT)).toEqual([SWIPE])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "thẻ đã xoá" }, CURRENT)).toEqual([ORPHAN])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "khong gan" }, CURRENT)).toEqual([RENT])
  })

  it("needs every typed word, in any order", () => {
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "da sua" }, CURRENT)).toEqual([LUNCH])
    expect(filterExpenses(ALL, { ...EVERYTHING, query: "ca phe visa" }, CURRENT)).toEqual([])
  })

  it("combines the range, the tags and the words", () => {
    expect(filterExpenses(ALL, filter({ tags: ["Ăn uống"] }), CURRENT)).toEqual([LUNCH])
    expect(filterExpenses(ALL, { range: "all", tags: ["Ăn uống"], query: "the" }, CURRENT)).toEqual([ORPHAN])
    expect(filterExpenses(ALL, { range: "last-month", tags: ["Ăn uống"], query: "" }, CURRENT)).toEqual([])
  })

  it("ignores a query made only of spaces", () => {
    expect(filterExpenses(ALL, filter({ query: "   " }), CURRENT)).toEqual([LUNCH, SHOES])
  })
})

describe("isDefaultFilter / filtersByContent", () => {
  it("treats only Tháng này with no tag and no words as the default", () => {
    expect(isDefaultFilter(DEFAULT_EXPENSE_FILTER)).toBe(true)
    expect(isDefaultFilter(filter({ query: "  " }))).toBe(true)
    expect(isDefaultFilter(filter({ range: "last-month" }))).toBe(false)
    expect(isDefaultFilter(filter({ tags: ["Ăn uống"] }))).toBe(false)
    expect(isDefaultFilter(filter({ query: "phở" }))).toBe(false)
  })

  it("tells when the list is narrowed by tag or words, not only by time", () => {
    expect(filtersByContent(filter({ range: "all" }))).toBe(false)
    expect(filtersByContent(filter({ query: " " }))).toBe(false)
    expect(filtersByContent(filter({ tags: [UNTAGGED_LABEL] }))).toBe(true)
    expect(filtersByContent(filter({ query: "phở" }))).toBe(true)
  })
})

describe("EXPENSE_RANGES", () => {
  it("lists the ranges in menu order, each with its label and card title", () => {
    expect(EXPENSE_RANGES.map((range) => [rangeLabel(range), rangeTitle(range)])).toEqual([
      ["Tháng này", "Khoản chi tháng này"],
      ["Tháng trước", "Khoản chi tháng trước"],
      ["3 tháng gần nhất", "Khoản chi 3 tháng gần nhất"],
      ["Năm nay", "Khoản chi năm nay"],
      ["Tất cả", "Tất cả khoản chi"],
    ])
  })
})

describe("tagOptions", () => {
  it("offers each tag found in the range once, by name, with Không gắn thẻ last", () => {
    const expenses: Expense[] = [
      { id: 5, dayKey: "2026-12-03", amount: 1, tag: SHOPPING },
      { id: 4, dayKey: "2026-12-02", amount: 1, tag: null },
      { id: 3, dayKey: "2026-12-01", amount: 1, tag: FOOD },
      { id: 2, dayKey: "2026-12-01", amount: 1, tag: SHOPPING },
      { id: 1, dayKey: "2026-11-30", amount: 1, tag: SWIPE_TAG },
    ]

    expect(tagOptions(expenses, "this-month", CURRENT, [])).toEqual([
      { label: "Ăn uống", emoji: "🍔" },
      { label: "Mua sắm", emoji: "🛍️" },
      { label: UNTAGGED_LABEL, emoji: UNTAGGED_EMOJI },
    ])
  })

  it("keeps a picked tag the range does not have, so it can still be unpicked", () => {
    const expenses: Expense[] = [
      { id: 2, dayKey: "2026-12-01", amount: 1, tag: FOOD },
      { id: 1, dayKey: "2026-10-01", amount: 1, tag: SHOPPING },
    ]

    expect(tagOptions(expenses, "this-month", CURRENT, ["Mua sắm", "Đồ cũ"])).toEqual([
      { label: "Ăn uống", emoji: "🍔" },
      { label: "Đồ cũ", emoji: UNTAGGED_EMOJI },
      { label: "Mua sắm", emoji: "🛍️" },
    ])
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/expense-filter.test.ts`
Expected: FAIL — `Failed to resolve import "../expense-filter"` (file chưa có).

- [ ] **Step 3: Sửa code**

Tạo `src/features/budget/expense-filter.ts`:

```ts
import { UNTAGGED_EMOJI, UNTAGGED_LABEL } from "@/lib/budget/budget-calculations"
import { monthKeyFromDayKey, shiftMonth } from "@/lib/date"
import type { Expense } from "@/lib/budget/types"

// Mốc thời gian của thẻ "Khoản chi" — luôn tính theo tháng đang chạy, không lưu qua lần mở trang.
type ExpenseRange = "this-month" | "last-month" | "3-months" | "this-year" | "all"

interface ExpenseFilter {
  range: ExpenseRange
  // Nhãn đang chọn, theo tên (khoản không gắn nhãn: UNTAGGED_LABEL). Rỗng = mọi nhãn; nhiều nhãn = khớp 1 trong số đó.
  tags: string[]
  // Chữ người dùng gõ ở ô tìm, giữ nguyên như gõ — so khớp qua normalizeSearch.
  query: string
}

interface TagOption {
  label: string
  emoji: string
}

const DEFAULT_EXPENSE_FILTER: ExpenseFilter = { range: "this-month", tags: [], query: "" }

// Thứ tự trong menu chọn mốc.
const EXPENSE_RANGES: ExpenseRange[] = ["this-month", "last-month", "3-months", "this-year", "all"]

const RANGE_TEXT: Record<ExpenseRange, { label: string; title: string }> = {
  "this-month": { label: "Tháng này", title: "Khoản chi tháng này" },
  "last-month": { label: "Tháng trước", title: "Khoản chi tháng trước" },
  "3-months": { label: "3 tháng gần nhất", title: "Khoản chi 3 tháng gần nhất" },
  "this-year": { label: "Năm nay", title: "Khoản chi năm nay" },
  all: { label: "Tất cả", title: "Tất cả khoản chi" },
}

// Chữ trên nút chọn mốc và trong menu.
function rangeLabel(range: ExpenseRange): string {
  return RANGE_TEXT[range].label
}

// Tiêu đề thẻ ở mốc đó — mốc mặc định giữ đúng tiêu đề cũ "Khoản chi tháng này".
function rangeTitle(range: ExpenseRange): string {
  return RANGE_TEXT[range].title
}

// Khoản chi ngày `dayKey` có thuộc mốc `range` không, tính theo tháng đang chạy `currentMonth`. So chuỗi YYYY-MM
// (đệm số 0) như mọi chỗ khác. "3 tháng gần nhất" gồm cả tháng này; "Năm nay" là cả năm dương lịch của tháng này.
function inRange(dayKey: string, range: ExpenseRange, currentMonth: string): boolean {
  const month = monthKeyFromDayKey(dayKey)
  switch (range) {
    case "this-month":
      return month === currentMonth
    case "last-month":
      return month === shiftMonth(currentMonth, -1)
    case "3-months":
      return month >= shiftMonth(currentMonth, -2) && month <= currentMonth
    case "this-year":
      return month.slice(0, 4) === currentMonth.slice(0, 4)
    case "all":
      return true
  }
}

// Gõ "ca phe" vẫn ra "Cà phê": NFD tách dấu thành ký tự kết hợp (U+0300–U+036F) rồi bỏ đi; "đ" là 1 chữ riêng,
// không tách dấu được, nên đổi tay. Không phân biệt hoa/thường, khoảng trắng thừa gộp làm 1.
function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim()
}

// Đang thu hẹp theo nhãn hay chữ tìm (không chỉ theo thời gian) — khi đó mở sẵn mọi ngày, và tên file CSV có "-loc".
function filtersByContent(filter: ExpenseFilter): boolean {
  return filter.tags.length > 0 || normalizeSearch(filter.query) !== ""
}

// Ô tìm chỉ có khoảng trắng vẫn là mặc định — thẻ không đổi sang chế độ lọc chỉ vì 1 dấu cách.
function isDefaultFilter(filter: ExpenseFilter): boolean {
  return filter.range === DEFAULT_EXPENSE_FILTER.range && !filtersByContent(filter)
}

// Tìm trên đúng chữ hiện ở dòng khoản chi đó: ghi chú, tên nhãn (kể cả "Không gắn thẻ") và dòng thẻ ("Thẻ Visa",
// "Thẻ đã xoá").
function searchText(e: Expense): string {
  const card = e.card ? (e.card.cardName === null ? "Thẻ đã xoá" : `Thẻ ${e.card.cardName}`) : ""
  return normalizeSearch([e.note ?? "", e.tag?.label ?? UNTAGGED_LABEL, card].join(" "))
}

// Mọi chữ gõ vào đều phải có mặt (thứ tự nào cũng được). Giữ nguyên thứ tự đầu vào — nhóm theo ngày là việc của
// groupExpensesByDay.
function filterExpenses(expenses: Expense[], filter: ExpenseFilter, currentMonth: string): Expense[] {
  const words = normalizeSearch(filter.query).split(" ").filter(Boolean)
  return expenses.filter((e) => {
    if (!inRange(e.dayKey, filter.range, currentMonth)) return false
    if (filter.tags.length > 0 && !filter.tags.includes(e.tag?.label ?? UNTAGGED_LABEL)) return false
    if (words.length === 0) return true
    const text = searchText(e)
    return words.every((word) => text.includes(word))
  })
}

// Các nhãn để bật/tắt: mọi nhãn có khoản chi trong mốc thời gian (kể cả "Không gắn thẻ"), cộng các nhãn đang chọn mà
// mốc không có — vẫn phải hiện để bỏ chọn được. Xếp theo tên kiểu tiếng Việt, "Không gắn thẻ" cuối cùng. Emoji lấy
// từ khoản chi đầu tiên mang nhãn đó (kể cả ngoài mốc); không thấy khoản nào thì dùng emoji của "Không gắn thẻ".
function tagOptions(expenses: Expense[], range: ExpenseRange, currentMonth: string, selected: string[]): TagOption[] {
  const emojis = new Map<string, string>()
  const labels = new Set(selected)
  for (const e of expenses) {
    const label = e.tag?.label ?? UNTAGGED_LABEL
    if (!emojis.has(label)) emojis.set(label, e.tag?.emoji ?? UNTAGGED_EMOJI)
    if (inRange(e.dayKey, range, currentMonth)) labels.add(label)
  }
  return [...labels]
    .sort((a, b) => (a === UNTAGGED_LABEL ? 1 : b === UNTAGGED_LABEL ? -1 : a.localeCompare(b, "vi")))
    .map((label) => ({ label, emoji: emojis.get(label) ?? UNTAGGED_EMOJI }))
}

export {
  DEFAULT_EXPENSE_FILTER,
  EXPENSE_RANGES,
  filterExpenses,
  filtersByContent,
  inRange,
  isDefaultFilter,
  normalizeSearch,
  rangeLabel,
  rangeTitle,
  tagOptions,
  type ExpenseFilter,
  type ExpenseRange,
  type TagOption,
}
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/expense-filter.test.ts`
Expected: PASS — 20 test.

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/expense-filter.ts src/features/budget/__tests__/expense-filter.test.ts
git commit -m "feat: add expense filter by range, tag and accent-free search"
```

---

### Task 2: Dựng file CSV khoản chi

**Files:**
- Create: `src/features/budget/expense-csv.ts`
- Test: `src/features/budget/__tests__/expense-csv.test.ts` (mới)

**Interfaces:**
```ts
const CSV_DELIMITER: string // "," (Q3-A)
function buildExpenseCsv(expenses: Expense[]): string // "\uFEFF" + header + rows, mỗi dòng kết thúc "\r\n"
function expenseCsvFileName(filter: ExpenseFilter, currentMonth: string, today: string): string
```

Cột: `Ngày` (dd/mm/yyyy) · `Nhãn` · `Ghi chú` · `Số tiền` (số nguyên trần) · `Tính vào chi tiêu` (`countedAmount`, khoản quẹt thẻ = 0) · `Thẻ` (tên thẻ / "Thẻ đã xoá" / rỗng) · `Loại thẻ` ("Quẹt thẻ" / "Trả nợ thẻ" / rỗng). Xếp ngày cũ trước, cùng ngày thì id nhỏ trước.

- [ ] **Step 1: Viết test thất bại**

Tạo `src/features/budget/__tests__/expense-csv.test.ts`:

```ts
import { describe, it, expect } from "vitest"

import type { Expense } from "@/lib/budget/types"
import { buildExpenseCsv, CSV_DELIMITER, expenseCsvFileName } from "../expense-csv"
import { DEFAULT_EXPENSE_FILTER, type ExpenseRange } from "../expense-filter"

const FOOD = { label: "Ăn uống", emoji: "🍔", tint: "#F0ECFE" }
const SWIPE_TAG = { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" }
const PAY_TAG = { label: "Trả nợ thẻ", emoji: "🏦", tint: "#FFE0C7" }
// Kỳ vọng dựng bằng chính CSV_DELIMITER: đổi dấu ngăn cột (Q3) chỉ phải sửa test "uses a comma…".
const D = CSV_DELIMITER

// 1 dòng CSV từ các ô đã mã hoá sẵn.
function row(...cells: string[]): string {
  return cells.join(D)
}

const HEADER = row("Ngày", "Nhãn", "Ghi chú", "Số tiền", "Tính vào chi tiêu", "Thẻ", "Loại thẻ")

// Bỏ BOM ở đầu và tách theo CRLF. Dòng nào cũng kết thúc bằng CRLF nên phần tử cuối luôn là "".
function lines(csv: string): string[] {
  return csv.slice(1).split("\r\n")
}

function untagged(id: number, note: string): Expense {
  return { id, dayKey: "2026-12-01", amount: 1, tag: null, note }
}

describe("buildExpenseCsv", () => {
  it("uses a comma between columns", () => {
    expect(CSV_DELIMITER).toBe(",")
  })

  it("starts with a UTF-8 BOM and the header, ending every line with CRLF", () => {
    expect(buildExpenseCsv([])).toBe(`\uFEFF${HEADER}\r\n`)
  })

  it("writes day, tag, note, amount, counted amount, card and card kind for each expense", () => {
    const expenses: Expense[] = [
      { id: 1, dayKey: "2026-12-05", amount: 3_000_000, tag: null, note: "Tiền nhà" },
      { id: 2, dayKey: "2026-12-05", amount: 400_000, tag: SWIPE_TAG, card: { kind: "swipe", cardName: "Visa" } },
      { id: 3, dayKey: "2026-12-06", amount: 200_000, tag: PAY_TAG, card: { kind: "payment", cardName: null } },
      { id: 4, dayKey: "2026-12-07", amount: 45_000, tag: FOOD },
    ]

    expect(lines(buildExpenseCsv(expenses))).toEqual([
      HEADER,
      row("05/12/2026", "Không gắn thẻ", "Tiền nhà", "3000000", "3000000", "", ""),
      row("05/12/2026", "Quẹt thẻ", "", "400000", "0", "Visa", "Quẹt thẻ"),
      row("06/12/2026", "Trả nợ thẻ", "", "200000", "200000", "Thẻ đã xoá", "Trả nợ thẻ"),
      row("07/12/2026", "Ăn uống", "", "45000", "45000", "", ""),
      "",
    ])
  })

  it("lists the oldest day first, then the lower id, whatever order it is given", () => {
    const expenses: Expense[] = [
      { id: 9, dayKey: "2026-12-02", amount: 1, tag: null, note: "c" },
      { id: 3, dayKey: "2026-12-02", amount: 1, tag: null, note: "b" },
      { id: 7, dayKey: "2025-01-31", amount: 1, tag: null, note: "a" },
    ]

    const notes = lines(buildExpenseCsv(expenses))
      .slice(1, -1)
      .map((line) => line.split(D)[2])
    expect(notes).toEqual(["a", "b", "c"])
  })

  it("writes a big amount as a bare whole number, with no thousands separator", () => {
    const csv = buildExpenseCsv([{ id: 1, dayKey: "2026-12-01", amount: 999_999_999_999, tag: null }])

    expect(lines(csv)[1]).toBe(row("01/12/2026", "Không gắn thẻ", "", "999999999999", "999999999999", "", ""))
  })

  it("quotes a cell holding the delimiter, a quote or a line break, doubling its quotes", () => {
    const expenses: Expense[] = [
      untagged(1, `Bún${D} phở "ngon"`),
      { id: 2, dayKey: "2026-12-02", amount: 1, tag: { ...FOOD, label: `Ăn${D} uống` }, note: "dòng 1\ndòng 2" },
    ]

    expect(lines(buildExpenseCsv(expenses)).slice(1, -1)).toEqual([
      row("01/12/2026", "Không gắn thẻ", `"Bún${D} phở ""ngon"""`, "1", "1", "", ""),
      row("02/12/2026", `"Ăn${D} uống"`, '"dòng 1\ndòng 2"', "1", "1", "", ""),
    ])
    expect(buildExpenseCsv([untagged(1, "a\r\nb")])).toContain(`${D}"a\r\nb"${D}`)
  })

  it("keeps a cell that would start a spreadsheet formula as plain text", () => {
    const expenses = ["=1+1", "+84 912", "-5", "@SUM(A1)", "\tTab"].map((note, i) => untagged(i + 1, note))
    const card: Expense = {
      id: 6,
      dayKey: "2026-12-01",
      amount: 1,
      tag: { ...FOOD, label: "=HYPERLINK(1)" },
      card: { kind: "swipe", cardName: "@Visa" },
    }

    expect(lines(buildExpenseCsv([...expenses, card])).slice(1, -1)).toEqual([
      row("01/12/2026", "Không gắn thẻ", "'=1+1", "1", "1", "", ""),
      row("01/12/2026", "Không gắn thẻ", "'+84 912", "1", "1", "", ""),
      row("01/12/2026", "Không gắn thẻ", "'-5", "1", "1", "", ""),
      row("01/12/2026", "Không gắn thẻ", "'@SUM(A1)", "1", "1", "", ""),
      row("01/12/2026", "Không gắn thẻ", "'\tTab", "1", "1", "", ""),
      row("01/12/2026", "'=HYPERLINK(1)", "", "1", "0", "'@Visa", "Quẹt thẻ"),
    ])
    expect(buildExpenseCsv([untagged(1, "\rCR")])).toContain(`${D}"'\rCR"${D}`)
  })

  it("writes a day key that is not a real date as it is stored", () => {
    const csv = buildExpenseCsv([{ id: 1, dayKey: "2026-9-5", amount: 1, tag: null }])

    expect(lines(csv)[1]).toBe(row("2026-9-5", "Không gắn thẻ", "", "1", "1", "", ""))
  })
})

describe("expenseCsvFileName", () => {
  function name(range: ExpenseRange, currentMonth = "2026-12", today = "2026-12-27") {
    return expenseCsvFileName({ ...DEFAULT_EXPENSE_FILTER, range }, currentMonth, today)
  }

  it("names the file after the range, in plain ASCII", () => {
    expect(name("this-month")).toBe("chi-tieu-2026-12.csv")
    expect(name("last-month")).toBe("chi-tieu-2026-11.csv")
    expect(name("3-months")).toBe("chi-tieu-2026-10-den-2026-12.csv")
    expect(name("this-year")).toBe("chi-tieu-nam-2026.csv")
    expect(name("all")).toBe("chi-tieu-tat-ca-2026-12-27.csv")
  })

  it("counts last month and the 3 months back across a new year", () => {
    expect(name("last-month", "2026-01", "2026-01-03")).toBe("chi-tieu-2025-12.csv")
    expect(name("3-months", "2026-01", "2026-01-03")).toBe("chi-tieu-2025-11-den-2026-01.csv")
  })

  it("marks a file narrowed by tag or words", () => {
    const today = "2026-12-27"
    expect(expenseCsvFileName({ range: "this-month", tags: ["Ăn uống"], query: "" }, "2026-12", today)).toBe(
      "chi-tieu-2026-12-loc.csv"
    )
    expect(expenseCsvFileName({ range: "all", tags: [], query: "phở" }, "2026-12", today)).toBe(
      "chi-tieu-tat-ca-2026-12-27-loc.csv"
    )
    expect(expenseCsvFileName({ range: "all", tags: [], query: "  " }, "2026-12", today)).toBe(
      "chi-tieu-tat-ca-2026-12-27.csv"
    )
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/expense-csv.test.ts`
Expected: FAIL — `Failed to resolve import "../expense-csv"` (file chưa có).

- [ ] **Step 3: Sửa code**

Tạo `src/features/budget/expense-csv.ts`:

```ts
import { countedAmount, UNTAGGED_LABEL } from "@/lib/budget/budget-calculations"
import { formatDayInput, isDayKey, shiftMonth } from "@/lib/date"
import type { Expense } from "@/lib/budget/types"
import { filtersByContent, type ExpenseFilter, type ExpenseRange } from "./expense-filter"

// Dấu ngăn cột. Dấu phẩy theo RFC 4180: Google Sheets, Numbers và Excel đặt định dạng vùng English mở đúng cột. Excel
// trên Windows đặt định dạng vùng Việt Nam lấy ";" làm dấu ngăn danh sách nên bấm đúp file thì dồn hết vào 1 cột — gặp
// vậy thì đổi hằng này thành ";" (Q3 của plan 2026-12-27-budget-3), mọi chỗ khác tự theo.
const CSV_DELIMITER = ","

const CSV_HEADER = ["Ngày", "Nhãn", "Ghi chú", "Số tiền", "Tính vào chi tiêu", "Thẻ", "Loại thẻ"]

// Ô chữ bắt đầu bằng = + - @ (hay tab, CR) bị Excel/Sheets đọc thành công thức: ghi chú "=HYPERLINK(…)" sẽ chạy khi
// mở file. Thêm "'" đứng đầu để ô luôn là chữ.
const FORMULA_START = /^[=+\-@\t\r]/

// 1 ô chữ: chặn công thức trước, rồi bọc "…" (nhân đôi dấu " bên trong) khi ô có dấu ngăn cột, dấu " hay xuống dòng.
function textCell(value: string): string {
  const text = FORMULA_START.test(value) ? `'${value}` : value
  return text.includes(CSV_DELIMITER) || /["\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function cardKind(e: Expense): string {
  if (e.card?.kind === "swipe") return "Quẹt thẻ"
  if (e.card?.kind === "payment") return "Trả nợ thẻ"
  return ""
}

// Số tiền là số nguyên trần (không dấu chấm nghìn, không "₫") để bảng tính cộng được. "Tính vào chi tiêu" là
// countedAmount — khoản quẹt thẻ ghi 0, đúng như tổng ngày và "đã chi" trên trang.
function expenseRow(e: Expense): string {
  return [
    // dayKey sai dạng (chỉ có từ file sửa tay) ghi nguyên văn thay vì thành "undefined/undefined/…".
    textCell(isDayKey(e.dayKey) ? formatDayInput(e.dayKey) : e.dayKey),
    textCell(e.tag?.label ?? UNTAGGED_LABEL),
    textCell(e.note ?? ""),
    String(e.amount),
    String(countedAmount(e)),
    textCell(e.card ? (e.card.cardName ?? "Thẻ đã xoá") : ""),
    cardKind(e),
  ].join(CSV_DELIMITER)
}

// Nội dung file CSV của các khoản chi: BOM UTF-8 ở đầu (thiếu nó Excel đọc tiếng Việt thành ký tự lạ), mỗi dòng kết
// thúc bằng CRLF như RFC 4180. Ngày cũ trước, cùng ngày thì id nhỏ (ghi trước) trước — đúng thứ tự đọc sổ.
function buildExpenseCsv(expenses: Expense[]): string {
  const sorted = [...expenses].sort((a, b) => (a.dayKey < b.dayKey ? -1 : a.dayKey > b.dayKey ? 1 : a.id - b.id))
  const lines = [CSV_HEADER.map(textCell).join(CSV_DELIMITER), ...sorted.map(expenseRow)]
  return `\uFEFF${lines.join("\r\n")}\r\n`
}

function rangeFilePart(range: ExpenseRange, currentMonth: string, today: string): string {
  switch (range) {
    case "this-month":
      return currentMonth
    case "last-month":
      return shiftMonth(currentMonth, -1)
    case "3-months":
      return `${shiftMonth(currentMonth, -2)}-den-${currentMonth}`
    case "this-year":
      return `nam-${currentMonth.slice(0, 4)}`
    case "all":
      return `tat-ca-${today}`
  }
}

// Tên file chỉ ASCII (không dấu) để mọi trình duyệt/hệ điều hành giữ nguyên: chi-tieu-2026-12.csv,
// chi-tieu-nam-2026.csv, chi-tieu-tat-ca-2026-12-27.csv (mốc "Tất cả" ghi ngày xuất). Đang lọc theo nhãn/chữ thì thêm
// "-loc" để không nhầm với file đủ cả mốc.
function expenseCsvFileName(filter: ExpenseFilter, currentMonth: string, today: string): string {
  const narrowed = filtersByContent(filter) ? "-loc" : ""
  return `chi-tieu-${rangeFilePart(filter.range, currentMonth, today)}${narrowed}.csv`
}

export { buildExpenseCsv, CSV_DELIMITER, expenseCsvFileName }
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/expense-csv.test.ts`
Expected: PASS — 11 test.

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/expense-csv.ts src/features/budget/__tests__/expense-csv.test.ts
git commit -m "feat: build a UTF-8 CSV of expenses with formula-safe cells"
```

---

### Task 3: Helper tải file dùng chung `downloadBlob`

**Files:**
- Create: `src/lib/download-file.ts`
- Test: `src/lib/__tests__/download-file.test.ts` (mới)

**Interfaces:**
```ts
function downloadBlob(name: string, blob: Blob): void
```

Cùng cách đang làm ở `exportData` (Cài đặt): link tạm trỏ tới object URL, bấm hộ, thu hồi URL sau 1 giây.

- [ ] **Step 1: Viết test thất bại**

Tạo `src/lib/__tests__/download-file.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"

import { downloadBlob } from "@/lib/download-file"

describe("downloadBlob", () => {
  // jsdom không có URL.createObjectURL/revokeObjectURL — gắn bản giả mỗi test, trả lại như cũ sau đó.
  const originalCreate = URL.createObjectURL
  const originalRevoke = URL.revokeObjectURL

  beforeEach(() => {
    vi.useFakeTimers()
    URL.createObjectURL = vi.fn(() => "blob:mock")
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    URL.createObjectURL = originalCreate
    URL.revokeObjectURL = originalRevoke
  })

  it("clicks a temporary link to the blob, named after the file", () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    const blob = new Blob(["a,b"], { type: "text/csv;charset=utf-8" })

    downloadBlob("chi-tieu-2026-12.csv", blob)

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
    expect(click).toHaveBeenCalledTimes(1)
    const link = click.mock.contexts[0] as HTMLAnchorElement
    expect(link.getAttribute("href")).toBe("blob:mock")
    expect(link.download).toBe("chi-tieu-2026-12.csv")
  })

  it("frees the blob URL only a second later, once the browser has started the download", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})

    downloadBlob("a.json", new Blob(["{}"], { type: "application/json" }))

    vi.advanceTimersByTime(999)
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock")
  })
})
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/lib/__tests__/download-file.test.ts`
Expected: FAIL — `Failed to resolve import "@/lib/download-file"` (file chưa có).

- [ ] **Step 3: Sửa code**

Tạo `src/lib/download-file.ts`:

```ts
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
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/lib/__tests__/download-file.test.ts`
Expected: PASS — 2 test.

- [ ] **Step 5: Commit**

```bash
git add src/lib/download-file.ts src/lib/__tests__/download-file.test.ts
git commit -m "feat: add a shared downloadBlob helper"
```

---

### Task 4: File sao lưu JSON tải qua `downloadBlob`

**Files:**
- Modify: `src/features/settings/hooks/use-data-management.ts`
- Test: `src/features/settings/__tests__/hooks/use-data-management.test.ts`

**Interfaces:** không đổi (`exportData()` vẫn tải `orange-banana-<ngày>.json`, đặt `exported`, đánh dấu đã sao lưu).

- [ ] **Step 1: Viết test thất bại**

`src/features/settings/__tests__/hooks/use-data-management.test.ts`:

(a) Ngay sau khối mock image-cache:

```ts
vi.mock("@/lib/life-plan/image-cache", () => ({
  clearImageCache: vi.fn(() => Promise.resolve()),
  deleteCachedImage: vi.fn(),
  getCachedImage: vi.fn(),
  putCachedImage: vi.fn(),
}))
```
→
```ts
vi.mock("@/lib/life-plan/image-cache", () => ({
  clearImageCache: vi.fn(() => Promise.resolve()),
  deleteCachedImage: vi.fn(),
  getCachedImage: vi.fn(),
  putCachedImage: vi.fn(),
}))

// Bọc hàm thật: các test đọc file xuất qua URL.createObjectURL (giả ở beforeEach) vẫn chạy như cũ.
vi.mock("@/lib/download-file", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/download-file")>()
  return { downloadBlob: vi.fn(actual.downloadBlob) }
})
```

(b) Import:

```ts
import { clearImageCache } from "@/lib/life-plan/image-cache"
```
→
```ts
import { clearImageCache } from "@/lib/life-plan/image-cache"
import { downloadBlob } from "@/lib/download-file"
```

(c) Thêm test ngay sau test `"exportData builds a snapshot of every feature's storage and reports the file info"`, tức sau:

```ts
    expect(result.current.exported?.size).toMatch(/KB$/)
    expect(result.current.imported).toBeNull()
  })
```
→
```ts
    expect(result.current.exported?.size).toMatch(/KB$/)
    expect(result.current.imported).toBeNull()
  })

  it("exportData downloads the JSON file through the shared downloadBlob helper", () => {
    vi.mocked(downloadBlob).mockClear()
    const { result } = renderDataManagement()

    act(() => {
      result.current.exportData()
    })

    expect(downloadBlob).toHaveBeenCalledTimes(1)
    const [name, blob] = vi.mocked(downloadBlob).mock.calls[0]
    expect(name).toBe(result.current.exported?.file)
    expect(blob.type).toBe("application/json")
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/settings/__tests__/hooks/use-data-management.test.ts`
Expected: FAIL — đúng 1 test đỏ, test mới: `expected "downloadBlob" to be called 1 times, but got 0 times` (`exportData` còn tự tạo link). Mọi test cũ xanh.

- [ ] **Step 3: Sửa code**

`src/features/settings/hooks/use-data-management.ts`:

(a) Import:

```ts
import { clearSyncSecret } from "@/lib/sync-secret-storage"
```
→
```ts
import { clearSyncSecret } from "@/lib/sync-secret-storage"
import { downloadBlob } from "@/lib/download-file"
```

(b) Trong `exportData`:

```ts
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const name = exportFileName(payload.exportedAt)
    const link = document.createElement("a")
    link.href = url
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
```
→
```ts
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
    const name = exportFileName(payload.exportedAt)
    downloadBlob(name, blob)
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/settings/__tests__/hooks/use-data-management.test.ts src/features/settings/__tests__/components/settings-view.test.tsx`
Expected: PASS — cả 2 file xanh (test cũ của `exportData` vẫn đi qua hàm thật nhờ mock bọc).

- [ ] **Step 5: Commit**

```bash
git add src/features/settings/hooks/use-data-management.ts src/features/settings/__tests__/hooks/use-data-management.test.ts
git commit -m "refactor: download the JSON backup through the shared downloadBlob helper"
```

---

### Task 5: Chọn mốc thời gian trong thẻ khoản chi

**Files:**
- Modify: `src/features/budget/components/expense-list-card.tsx`
- Modify: `src/features/budget/components/budget-view.tsx`
- Test: `src/features/budget/__tests__/components/expense-list-card.test.tsx`, `src/features/budget/__tests__/components/budget-view.test.tsx`

**Interfaces:**
```ts
interface ExpenseListCardProps {
  expenses: Expense[]      // MỌI khoản chi
  currentMonth: string     // mới, bắt buộc
  settlements?: SettlementListItem[]
  metalMoves?: MetalMonthItem[]
  onRemove: (expense: Expense) => void
  onEdit: (expense: Expense) => void
}
```

Hành vi: menu "Khoảng thời gian" (5 mốc); tiêu đề Card = `rangeTitle`; khi bộ lọc khác mặc định: dòng `N khoản · đã chi X` (`data-testid="expense-filter-result"`, X = tổng `countedAmount`, che khi ẩn số tiền), nút "Xoá lọc", ẩn khối "Chốt sổ"/"Vàng/bạc tháng này", câu rỗng "Không có khoản chi nào khớp bộ lọc.". Thanh lọc ẩn khi chưa có khoản chi nào (và không đang lọc).

- [ ] **Step 1: Viết test thất bại**

(a) Mọi chỗ dựng `<ExpenseListCard` trong `src/features/budget/__tests__/components/expense-list-card.test.tsx` thêm `currentMonth="2026-09"` (fixture của file là tháng 9/2026). Đếm trước, sửa, đếm lại:

```bash
F=src/features/budget/__tests__/components/expense-list-card.test.tsx
grep -c "<ExpenseListCard" $F
sed -i -E 's/<ExpenseListCard( |\r?$)/<ExpenseListCard currentMonth="2026-09"\1/' $F
grep -c '<ExpenseListCard currentMonth="2026-09"' $F
grep -n "<ExpenseListCard" $F | grep -v 'currentMonth="2026-09"'
npx prettier --write $F
```

Expected: 2 số `grep -c` bằng nhau (lúc viết plan là 50: 43 chỗ `<ExpenseListCard ` + 7 chỗ `<ExpenseListCard` cuối dòng); lệnh `grep … | grep -v` không in gì. Prettier ngắt lại các dòng JSX vượt 120 ký tự. `sed` của Git Bash có thể ghi lại file thành LF — vô hại (`git diff` vẫn chỉ hiện dòng đổi thật vì repo lưu LF).

(b) Helper mở menu, thêm ngay sau hàm `expandAllDays`:

```ts
function expandAllDays() {
  for (const header of screen.getAllByTestId("expense-day-header")) {
    if (header.getAttribute("aria-expanded") === "false") fireEvent.click(header)
  }
}
```
→
```ts
function expandAllDays() {
  for (const header of screen.getAllByTestId("expense-day-header")) {
    if (header.getAttribute("aria-expanded") === "false") fireEvent.click(header)
  }
}

// Mở menu "Khoảng thời gian" ở đầu thẻ rồi chọn 1 mốc.
async function pickRange(label: string) {
  fireEvent.click(screen.getByRole("button", { name: /^Khoảng thời gian/ }))
  fireEvent.click(await screen.findByRole("menuitemradio", { name: label }))
}
```

(c) Thêm describe mới vào cuối `describe("ExpenseListCard", …)`, cách describe trước 1 dòng trống — ngay trước dòng `})` cuối cùng của file:

```tsx
  describe("mốc thời gian", () => {
    const AUGUST: Expense = { id: 3, dayKey: "2026-08-20", amount: 120_000, tag: null, note: "Sửa xe" }
    const AUGUST_SWIPE: Expense = {
      id: 4,
      dayKey: "2026-08-20",
      amount: 500_000,
      tag: { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" },
      card: { kind: "swipe", cardName: "Visa" },
    }
    const JULY: Expense = { id: 5, dayKey: "2026-07-05", amount: 80_000, tag: null, note: "Cắt tóc" }
    const ALL = [...EXPENSES, AUGUST, AUGUST_SWIPE, JULY]

    it("shows only this month's expenses by default, under the same title and with no filter result", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.getByText("Khoản chi tháng này")).toBeInTheDocument()
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(2)
      expect(screen.queryByText("Sửa xe")).not.toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Khoảng thời gian: Tháng này" })).toBeInTheDocument()
      expect(screen.queryByTestId("expense-filter-result")).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Xoá lọc" })).not.toBeInTheDocument()
    })

    it("offers the 5 ranges in order, Tháng này picked", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)

      fireEvent.click(screen.getByRole("button", { name: "Khoảng thời gian: Tháng này" }))

      expect(await screen.findByRole("group", { name: "Khoảng thời gian" })).toBeInTheDocument()
      const items = screen.getAllByRole("menuitemradio")
      expect(items.map((item) => item.textContent)).toEqual([
        "Tháng này",
        "Tháng trước",
        "3 tháng gần nhất",
        "Năm nay",
        "Tất cả",
      ])
      expect(items[0]).toHaveAttribute("aria-checked", "true")
    })

    it("lists last month's expenses after picking Tháng trước, with their count and amount spent", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)

      await pickRange("Tháng trước")

      expect(screen.getByText("Khoản chi tháng trước")).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Khoảng thời gian: Tháng trước" })).toBeInTheDocument()
      const headers = screen.getAllByTestId("expense-day-header")
      expect(headers).toHaveLength(1)
      expect(headers[0]).toHaveTextContent("20/08")
      expect(screen.getByText("Sửa xe")).toBeInTheDocument()
      // Khoản quẹt thẻ vẫn là 1 khoản nhưng tính 0 vào "đã chi", như tổng ngày.
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(`2 khoản · đã chi ${formatMoney(120_000)}`)
    })

    it("adds up every month of 3 tháng gần nhất and titles the card after the range", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)

      await pickRange("3 tháng gần nhất")

      expect(screen.getByText("Khoản chi 3 tháng gần nhất")).toBeInTheDocument()
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(4)
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(
        `5 khoản · đã chi ${formatMoney(3_250_000)}`
      )
    })

    it("hides the Chốt sổ and Vàng/bạc blocks while filtering, and Xoá lọc brings the card back as it was", async () => {
      const gift: MetalMonthItem = {
        kind: "gift",
        id: 1,
        purchaseId: 1,
        date: "15/09/2026",
        dayKey: "2026-09-15",
        qty: 1,
        store: "SJC",
        buy: 900_000,
        naming: GOLD_NAMING,
      }
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={ALL}
          settlements={[closing()]}
          metalMoves={[gift]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      await pickRange("Tất cả")

      expect(screen.getByText("Tất cả khoản chi")).toBeInTheDocument()
      expect(screen.queryByTestId("closing-block")).not.toBeInTheDocument()
      expect(screen.queryByTestId("metal-month-block")).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole("button", { name: "Xoá lọc" }))

      expect(screen.getByText("Khoản chi tháng này")).toBeInTheDocument()
      expect(screen.getByTestId("closing-block")).toBeInTheDocument()
      expect(screen.getByTestId("metal-month-block")).toBeInTheDocument()
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(2)
      expect(screen.queryByTestId("expense-filter-result")).not.toBeInTheDocument()
    })

    it("says nothing matches instead of the this-month sentence when the range is empty", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

      await pickRange("Tháng trước")

      expect(screen.getByText("Không có khoản chi nào khớp bộ lọc.")).toBeInTheDocument()
      expect(screen.queryByText(/Chưa có khoản chi nào/)).not.toBeInTheDocument()
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(`0 khoản · đã chi ${formatMoney(0)}`)
    })

    it("still offers the ranges when only older months have expenses", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={[AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.getByText("Chưa có khoản chi nào trong tháng này.")).toHaveClass("mt-3")
      expect(screen.getByRole("button", { name: "Khoảng thời gian: Tháng này" })).toBeInTheDocument()
    })

    it("has no filter bar before any expense is recorded", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={[]} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.queryByRole("button", { name: /^Khoảng thời gian/ })).not.toBeInTheDocument()
    })

    it("masks the amount spent in the filter result while money is hidden", async () => {
      window.localStorage.setItem("hide-money", "1")
      render(
        <MoneyVisibilityProvider>
          <ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />
        </MoneyVisibilityProvider>
      )

      await pickRange("Tất cả")

      const result = screen.getByTestId("expense-filter-result")
      await waitFor(() => expect(result).toHaveTextContent(`5 khoản · đã chi ${formatMoney(0, true)}`))
      expect(result.textContent).not.toMatch(/\d{1,3}(\.\d{3})+/)
    })
  })
```

(d) `src/features/budget/__tests__/components/budget-view.test.tsx` — thêm test ngay sau test `"edits an existing expense's amount from the list"`, tức sau:

```tsx
    expect(screen.queryByText("Sửa khoản chi")).not.toBeInTheDocument()
  })
```
→
```tsx
    expect(screen.queryByText("Sửa khoản chi")).not.toBeInTheDocument()
  })

  it("shows last month's expenses in the expense card once Tháng trước is picked", async () => {
    setStoredBudget({
      ...DEFAULT_BUDGET_STATE,
      expenses: [
        { id: 2, dayKey: "2026-09-03", amount: 50_000, tag: null, note: "Ăn sáng" },
        { id: 1, dayKey: "2026-08-20", amount: 120_000, tag: null, note: "Sửa xe" },
      ],
    })

    render(<BudgetView />)
    await screen.findByText("Ăn sáng")
    expect(screen.queryByText("Sửa xe")).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Khoảng thời gian: Tháng này" }))
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Tháng trước" }))

    const listCard = screen.getByText("Khoản chi tháng trước").closest("section") as HTMLElement
    expect(within(listCard).getByText("Sửa xe")).toBeInTheDocument()
    expect(within(listCard).queryByText("Ăn sáng")).not.toBeInTheDocument()
    expect(within(listCard).getByTestId("expense-filter-result")).toHaveTextContent(
      `1 khoản · đã chi ${formatMoney(120_000)}`
    )
  })
```

(Test này cố ý không kiểm dòng "Lương/Thu nhập … · đã chi …" dưới tiêu đề trang — Plan 7 đổi dòng đó.)

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/expense-list-card.test.tsx src/features/budget/__tests__/components/budget-view.test.tsx`
Expected: FAIL — 8 test mới của describe "mốc thời gian" đỏ (không có nút "Khoảng thời gian: …", thẻ chưa lọc theo tháng nên hiện cả "Sửa xe"); test mới của BudgetView đỏ. "has no filter bar before any expense is recorded" xanh sẵn (chốt chặn, phải còn xanh sau khi sửa). Mọi test cũ vẫn xanh (prop `currentMonth` thừa bị bỏ qua lúc chạy).

- [ ] **Step 3: Sửa code**

`src/features/budget/components/expense-list-card.tsx`:

(a) Import icon và nút/menu:

```tsx
import { ChevronDown, Pencil, Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Card } from "@/components/ui/card"
```
→
```tsx
import { CalendarRange, ChevronDown, Pencil, Trash2 } from "lucide-react"

import { AlertDialog } from "@/components/ui/alert-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
```

(b) Import `countedAmount`:

```tsx
import {
  groupExpensesByDay,
```
→
```tsx
import {
  countedAmount,
  groupExpensesByDay,
```

(c) Import bộ lọc:

```tsx
import type { Expense } from "@/lib/budget/types"
import { ClosingBlock } from "./closing-block"
```
→
```tsx
import type { Expense } from "@/lib/budget/types"
import {
  DEFAULT_EXPENSE_FILTER,
  EXPENSE_RANGES,
  filterExpenses,
  isDefaultFilter,
  rangeLabel,
  rangeTitle,
  type ExpenseFilter,
  type ExpenseRange,
} from "../expense-filter"
import { ClosingBlock } from "./closing-block"
```

(d) Props:

```tsx
interface ExpenseListCardProps {
  expenses: Expense[]
```
→
```tsx
// Nút mở menu chọn mốc thời gian (và các nút lọc khác trên thanh lọc): viền như nút outline, cỡ nhỏ.
const FILTER_BUTTON = buttonVariants({ variant: "outline", size: "sm" })

interface ExpenseListCardProps {
  // MỌI khoản chi, không chỉ tháng này — thẻ tự lọc theo mốc thời gian (mặc định "Tháng này").
  expenses: Expense[]
  // Tháng đang chạy (YYYY-MM): các mốc thời gian tính theo tháng này.
  currentMonth: string
```

(e) Đầu hàm:

```tsx
function ExpenseListCard({ expenses, settlements = [], metalMoves = [], onRemove, onEdit }: ExpenseListCardProps) {
  const { hidden } = useMoneyVisibility()
  const days = groupExpensesByDay(expenses)
```
→
```tsx
function ExpenseListCard({
  expenses,
  currentMonth,
  settlements = [],
  metalMoves = [],
  onRemove,
  onEdit,
}: ExpenseListCardProps) {
  const { hidden } = useMoneyVisibility()
  // Bộ lọc chỉ sống trong thẻ: mở lại trang là về "Tháng này", không lưu đi đâu.
  const [filter, setFilter] = useState<ExpenseFilter>(DEFAULT_EXPENSE_FILTER)
  const filtered = !isDefaultFilter(filter)
  const matched = filterExpenses(expenses, filter, currentMonth)
  const days = groupExpensesByDay(matched)
  // Cùng cách tính với tổng ngày: khoản quẹt thẻ là 1 khoản nhưng tính 0 vào "đã chi".
  const matchedSpent = matched.reduce((sum, e) => sum + countedAmount(e), 0)
  // Chưa từng ghi khoản chi nào thì thanh lọc không có gì để lọc — thẻ y như trước. Vẫn hiện khi đang lọc để còn
  // "Xoá lọc" nếu khoản cuối cùng vừa bị xoá ở tab khác.
  const showFilterBar = expenses.length > 0 || filtered
```

(f) Tiêu đề, thanh lọc, dòng kết quả, ẩn 2 khối khi lọc:

```tsx
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({})

  return (
    <Card label="Khoản chi tháng này" className="min-w-0 w-full">
      <div>
        <ClosingBlock settlements={settlements} />
        <MetalMonthBlock items={metalMoves} />
```
→
```tsx
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({})

  // Đổi bộ lọc là ra 1 danh sách khác: bỏ các ngày đã tự đóng/mở của danh sách cũ, về lại mặc định.
  function changeFilter(next: ExpenseFilter) {
    setFilter(next)
    setOpenDays({})
  }

  return (
    <Card label={rangeTitle(filter.range)} className="min-w-0 w-full">
      {showFilterBar ? (
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={`Khoảng thời gian: ${rangeLabel(filter.range)}`} className={FILTER_BUTTON}>
              <CalendarRange size={15} aria-hidden />
              {rangeLabel(filter.range)}
              <ChevronDown size={15} aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuRadioGroup
                value={filter.range}
                onValueChange={(range: ExpenseRange) => changeFilter({ ...filter, range })}
              >
                <DropdownMenuLabel>Khoảng thời gian</DropdownMenuLabel>
                {EXPENSE_RANGES.map((range) => (
                  <DropdownMenuRadioItem key={range} value={range} closeOnClick>
                    {rangeLabel(range)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
      {filtered ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p data-testid="expense-filter-result" className="text-[13px] text-[var(--ob-color-text-muted)]">
            {`${matched.length} khoản · đã chi ${formatMoney(matchedSpent, hidden)}`}
          </p>
          <Button variant="secondary" size="sm" type="button" onClick={() => changeFilter(DEFAULT_EXPENSE_FILTER)}>
            Xoá lọc
          </Button>
        </div>
      ) : null}
      <div>
        {/* "Chốt sổ" và "Vàng/bạc tháng này" thuộc riêng tháng này, không phải khoản chi: đang lọc thì ẩn để danh
            sách chỉ còn đúng các khoản khớp bộ lọc. */}
        {filtered ? null : (
          <>
            <ClosingBlock settlements={settlements} />
            <MetalMonthBlock items={metalMoves} />
          </>
        )}
```

(g) Câu khi danh sách rỗng:

```tsx
        {!expenses.length ? (
          <p
            className={cn(
              "text-[13.5px] text-[var(--ob-color-text-subtle)]",
              (settlements.length > 0 || metalMoves.length > 0) && "mt-3"
            )}
          >
            Chưa có khoản chi nào trong tháng này.
          </p>
        ) : null}
```
→
```tsx
        {!matched.length ? (
          <p
            className={cn(
              "text-[13.5px] text-[var(--ob-color-text-subtle)]",
              (showFilterBar || settlements.length > 0 || metalMoves.length > 0) && "mt-3"
            )}
          >
            {filtered ? "Không có khoản chi nào khớp bộ lọc." : "Chưa có khoản chi nào trong tháng này."}
          </p>
        ) : null}
```

(Dòng `const deleting = … expenses.some(…)` giữ nguyên: hộp xác nhận xoá so với MỌI khoản chi.)

(h) `src/features/budget/components/budget-view.tsx` — trước khi sửa, chạy `grep -n "monthExpenses" src/features/budget/components/budget-view.tsx`. Expected: đúng 4 dòng — khai báo `const monthExpenses = …`, dòng comment ngay dưới nó, comment trên `monthMetalMoves`, và `expenses={monthExpenses}`. Có thêm dòng nào (Plan 7/8 dùng `monthExpenses` chỗ khác) thì dừng và báo lại.

Bỏ `monthExpenses` (neo vào chính dòng đó và 4 dòng comment bên dưới, không neo vào các dòng phía trên mà Plan 7 đã thêm):

```tsx
  const monthExpenses = expenses.filter((e) => monthKeyFromDayKey(e.dayKey) === currentMonth)
  // Khối "Chốt sổ" chỉ để xem lại: tính riêng, KHÔNG gộp vào monthExpenses. monthExpenses chỉ đi vào danh sách
  // khoản chi, nên gộp vào thì lần tất toán thành 1 dòng chi trong nhóm ngày, bị cộng vào tổng ngày và "· N khoản"
  // ("đã chi" và các biểu đồ đọc thẳng `expenses` nên không đổi). Lọc theo ngày BẤM chứ không theo tháng được
  // tất toán — xem settlementsMadeInMonth.
```
→
```tsx
  // Khối "Chốt sổ" chỉ để xem lại: tính riêng, KHÔNG gộp vào `expenses` của danh sách khoản chi — gộp vào thì lần
  // tất toán thành 1 dòng chi trong nhóm ngày, bị cộng vào tổng ngày và "· N khoản", bị lọc/tìm và xuất CSV như 1
  // khoản chi. Lọc theo ngày BẤM chứ không theo tháng được tất toán — xem settlementsMadeInMonth.
```

Comment của vàng/bạc:

```tsx
  // mua đã tính lúc mua, tiền bán đã vào sổ tiết kiệm, nên không vào monthExpenses, "đã chi" hay số còn phải
  // tất toán.
```
→
```tsx
  // mua đã tính lúc mua, tiền bán đã vào sổ tiết kiệm, nên không vào danh sách khoản chi, "đã chi" hay số còn
  // phải tất toán.
```

Truyền mọi khoản chi + tháng đang chạy (Plan 8 có thể đã chèn thẻ khoản chi định kỳ ngay trên `<ExpenseListCard` — không sao, chỉ neo vào 2 dòng này):

```tsx
        <ExpenseListCard
          expenses={monthExpenses}
```
→
```tsx
        <ExpenseListCard
          expenses={expenses}
          currentMonth={currentMonth}
```

`monthKeyFromDayKey` vẫn còn được dùng trong file (`spendingMonths`, và `monthIncomes` của Plan 7) nên giữ nguyên dòng import.

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/components/expense-list-card.test.tsx src/features/budget/__tests__/components/budget-view.test.tsx`
Expected: PASS — cả 2 file xanh.

Run: `grep -n "monthExpenses" src/features/budget/components/budget-view.tsx; npx tsc --noEmit`
Expected: `grep` không in gì; `tsc` không lỗi (mọi chỗ dựng `ExpenseListCard`, kể cả trong test, đã có `currentMonth`).

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/expense-list-card.tsx src/features/budget/components/budget-view.tsx src/features/budget/__tests__/components/expense-list-card.test.tsx src/features/budget/__tests__/components/budget-view.test.tsx
git commit -m "feat: pick a time range in the expense list"
```

---

### Task 6: Ô tìm khoản chi và lọc theo nhãn

**Files:**
- Modify: `src/features/budget/components/expense-list-card.tsx`
- Test: `src/features/budget/__tests__/components/expense-list-card.test.tsx`

**Interfaces:** không đổi props. Thêm: searchbox "Tìm khoản chi" (placeholder "Tìm theo ghi chú, nhãn, thẻ"), nút "Nhãn"/"Nhãn (n)" mở Popover chứa nhóm chip `role="group"` `aria-label="Lọc theo nhãn"` (mỗi chip là `button` `aria-pressed`). Đang lọc theo chữ/nhãn thì mọi ngày mở sẵn. Thẻ hẹp: ô tìm 1 hàng, các nút 1 hàng bên dưới; thẻ rộng từ 576px (`@xl:`): chung 1 hàng.

- [ ] **Step 1: Viết test thất bại**

`src/features/budget/__tests__/components/expense-list-card.test.tsx`:

(a) Helper, thêm ngay sau `pickRange` (Task 5):

```ts
  fireEvent.click(await screen.findByRole("menuitemradio", { name: label }))
}
```
→
```ts
  fireEvent.click(await screen.findByRole("menuitemradio", { name: label }))
}

function search(text: string) {
  fireEvent.change(screen.getByRole("searchbox", { name: "Tìm khoản chi" }), { target: { value: text } })
}

// Mở hộp "Nhãn" ở đầu thẻ, trả về nhóm chip nhãn bên trong.
async function openTagFilter(): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: /^Nhãn/ }))
  return screen.findByRole("group", { name: "Lọc theo nhãn" })
}
```

(b) Thêm describe mới vào cuối `describe("ExpenseListCard", …)`, cách describe trước 1 dòng trống — ngay trước dòng `})` cuối cùng của file:

```tsx
  describe("tìm và lọc theo nhãn", () => {
    const FOOD = { label: "Ăn uống", emoji: "🍔", tint: "#F0ECFE" }
    const LUNCH: Expense = { id: 3, dayKey: "2026-09-03", amount: 45_000, tag: FOOD, note: "Cà phê sữa đá" }
    const SWIPE: Expense = {
      id: 4,
      dayKey: "2026-09-03",
      amount: 500_000,
      tag: { label: "Quẹt thẻ", emoji: "🧾", tint: "#F0ECFE" },
      card: { kind: "swipe", cardName: "Visa Bạch Kim" },
    }
    const DINNER: Expense = { id: 5, dayKey: "2026-08-15", amount: 120_000, tag: FOOD, note: "Phở bò" }
    const ALL = [LUNCH, SWIPE, ...EXPENSES, DINNER]

    function renderAll() {
      render(<ExpenseListCard currentMonth="2026-09" expenses={ALL} onRemove={vi.fn()} onEdit={vi.fn()} />)
    }

    it("finds an expense by its note, tag or card, without Vietnamese marks or case", () => {
      renderAll()

      search("ca phe")
      expect(screen.getAllByTestId("expense-row")).toHaveLength(1)
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Cà phê sữa đá")
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(`1 khoản · đã chi ${formatMoney(45_000)}`)
      // Chỉ lọc theo chữ thì vẫn là tháng này.
      expect(screen.getByText("Khoản chi tháng này")).toBeInTheDocument()

      search("bach kim")
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Thẻ Visa Bạch Kim")

      search("MUA SAM")
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Mua sắm")
    })

    it("searches inside the picked range only", async () => {
      renderAll()

      search("pho")
      expect(screen.getByText("Không có khoản chi nào khớp bộ lọc.")).toBeInTheDocument()

      await pickRange("Tất cả")
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Phở bò")
      expect(screen.getByRole("searchbox", { name: "Tìm khoản chi" })).toHaveValue("pho")
    })

    it("opens every matching day while searching, and only the latest again once the search is cleared", () => {
      renderAll()

      // "the" khớp "Quẹt thẻ" (03/09) và "Không gắn thẻ" (01/09).
      search("the")
      let headers = screen.getAllByTestId("expense-day-header")
      expect(headers.map((h) => h.getAttribute("aria-expanded"))).toEqual(["true", "true"])
      fireEvent.click(headers[1])
      expect(headers[1]).toHaveAttribute("aria-expanded", "false")

      search("")
      headers = screen.getAllByTestId("expense-day-header")
      expect(headers.map((h) => h.getAttribute("aria-expanded"))).toEqual(["true", "false", "false"])
      expect(screen.queryByTestId("expense-filter-result")).not.toBeInTheDocument()
    })

    it("offers a chip per tag of the range, by name with Không gắn thẻ last, none picked", async () => {
      renderAll()

      const group = await openTagFilter()

      const chips = within(group).getAllByRole("button")
      expect(chips.map((chip) => chip.textContent)).toEqual([
        "🍔Ăn uống",
        "🛍️Mua sắm",
        "🧾Quẹt thẻ",
        `${UNTAGGED_EMOJI}${UNTAGGED_LABEL}`,
      ])
      chips.forEach((chip) => expect(chip).toHaveAttribute("aria-pressed", "false"))
    })

    it("keeps only the expenses of the picked tags and counts them on the Nhãn button", async () => {
      renderAll()
      const group = await openTagFilter()

      fireEvent.click(within(group).getByRole("button", { name: "Ăn uống" }))
      expect(within(group).getByRole("button", { name: "Ăn uống" })).toHaveAttribute("aria-pressed", "true")
      expect(screen.getAllByTestId("expense-row")).toHaveLength(1)
      expect(screen.getByRole("button", { name: "Nhãn (1)" })).toBeInTheDocument()

      fireEvent.click(within(group).getByRole("button", { name: UNTAGGED_LABEL }))
      expect(screen.getAllByTestId("expense-row").map((row) => row.textContent)).toEqual([
        expect.stringContaining("Cà phê sữa đá"),
        expect.stringContaining("Tiền nhà"),
      ])
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(
        `2 khoản · đã chi ${formatMoney(3_045_000)}`
      )
      expect(screen.getByRole("button", { name: "Nhãn (2)" })).toBeInTheDocument()

      fireEvent.click(within(group).getByRole("button", { name: "Ăn uống" }))
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Tiền nhà")
    })

    it("keeps a picked tag on offer in a range without it, so it can still be unpicked", async () => {
      renderAll()
      fireEvent.click(within(await openTagFilter()).getByRole("button", { name: "Mua sắm" }))

      await pickRange("Tháng trước")
      expect(screen.getByText("Không có khoản chi nào khớp bộ lọc.")).toBeInTheDocument()

      const group = await openTagFilter()
      expect(
        within(group)
          .getAllByRole("button")
          .map((chip) => chip.textContent)
      ).toEqual(["🍔Ăn uống", "🛍️Mua sắm"])
      fireEvent.click(within(group).getByRole("button", { name: "Mua sắm" }))
      expect(screen.getByTestId("expense-row")).toHaveTextContent("Phở bò")
    })

    it("Xoá lọc empties the search box and unpicks every tag", async () => {
      renderAll()
      search("ca phe")
      fireEvent.click(within(await openTagFilter()).getByRole("button", { name: "Ăn uống" }))

      fireEvent.click(screen.getByRole("button", { name: "Xoá lọc" }))

      expect(screen.getByRole("searchbox", { name: "Tìm khoản chi" })).toHaveValue("")
      expect(screen.getByRole("button", { name: "Nhãn" })).toBeInTheDocument()
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(3)
    })
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/expense-list-card.test.tsx`
Expected: FAIL — đúng 7 test mới của describe "tìm và lọc theo nhãn" đỏ (không có searchbox "Tìm khoản chi", không có nút "Nhãn"); mọi test khác xanh.

- [ ] **Step 3: Sửa code**

`src/features/budget/components/expense-list-card.tsx`:

(a) Icon:

```tsx
import { CalendarRange, ChevronDown, Pencil, Trash2 } from "lucide-react"
```
→
```tsx
import { CalendarRange, ChevronDown, Pencil, Search, Tags, Trash2 } from "lucide-react"
```

(b) Ô nhập và hộp bật ra:

```tsx
} from "@/components/ui/dropdown-menu"
```
→
```tsx
} from "@/components/ui/dropdown-menu"
import { Field } from "@/components/ui/field"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
```

(c) Import bộ lọc:

```tsx
  filterExpenses,
  isDefaultFilter,
  rangeLabel,
  rangeTitle,
  type ExpenseFilter,
```
→
```tsx
  filterExpenses,
  filtersByContent,
  isDefaultFilter,
  rangeLabel,
  rangeTitle,
  tagOptions,
  type ExpenseFilter,
```

(d) Hằng kiểu nút/chip:

```tsx
// Nút mở menu chọn mốc thời gian (và các nút lọc khác trên thanh lọc): viền như nút outline, cỡ nhỏ.
const FILTER_BUTTON = buttonVariants({ variant: "outline", size: "sm" })
```
→
```tsx
// Nút mở menu chọn mốc thời gian và nút "Nhãn" trên thanh lọc: viền như nút outline, cỡ nhỏ.
const FILTER_BUTTON = buttonVariants({ variant: "outline", size: "sm" })

// Chip bật/tắt 1 nhãn trong hộp "Nhãn" — cùng dáng chip chọn nhãn ở form ghi khoản chi (TagPicker).
const TAG_CHIP =
  "inline-flex min-h-[var(--ob-hit-min)] items-center gap-[9px] rounded-[var(--ob-radius-pill)] border-[1.5px] px-[15px] py-[9px] text-[13px] font-semibold"
```

(e) Chip và cờ mở mọi ngày:

```tsx
  const showFilterBar = expenses.length > 0 || filtered
```
→
```tsx
  const showFilterBar = expenses.length > 0 || filtered
  const tagChips = tagOptions(expenses, filter.range, currentMonth, filter.tags)
  // Đang lọc theo chữ hay nhãn thì mở sẵn mọi ngày — khoản khớp nằm ngay trong ngày, không phải bấm mở từng ngày.
  // Chỉ đổi mốc thời gian thì như mặc định: chỉ ngày mới nhất mở, các ngày khác là 1 dòng tổng gọn.
  const openAllDays = filtersByContent(filter)
```

(f) Bật/tắt 1 nhãn:

```tsx
    setOpenDays({})
  }

  return (
```
→
```tsx
    setOpenDays({})
  }

  function toggleTag(label: string) {
    const tags = filter.tags.includes(label) ? filter.tags.filter((t) => t !== label) : [...filter.tags, label]
    changeFilter({ ...filter, tags })
  }

  return (
```

(g) Thay cả thanh lọc của Task 5:

```tsx
      {showFilterBar ? (
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={`Khoảng thời gian: ${rangeLabel(filter.range)}`} className={FILTER_BUTTON}>
              <CalendarRange size={15} aria-hidden />
              {rangeLabel(filter.range)}
              <ChevronDown size={15} aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuRadioGroup
                value={filter.range}
                onValueChange={(range: ExpenseRange) => changeFilter({ ...filter, range })}
              >
                <DropdownMenuLabel>Khoảng thời gian</DropdownMenuLabel>
                {EXPENSE_RANGES.map((range) => (
                  <DropdownMenuRadioItem key={range} value={range} closeOnClick>
                    {rangeLabel(range)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
```
→
```tsx
      {showFilterBar ? (
        // Thẻ hẹp (điện thoại): ô tìm 1 hàng, các nút lọc 1 hàng bên dưới; thẻ rộng từ 576px: chung 1 hàng.
        <div className="flex flex-col gap-2 @xl:flex-row @xl:items-center">
          <Field
            type="search"
            aria-label="Tìm khoản chi"
            placeholder="Tìm theo ghi chú, nhãn, thẻ"
            prefix={<Search size={16} aria-hidden />}
            value={filter.query}
            onChange={(e) => changeFilter({ ...filter, query: e.target.value })}
            className="min-w-0 @xl:flex-1"
          />
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`Khoảng thời gian: ${rangeLabel(filter.range)}`}
                className={FILTER_BUTTON}
              >
                <CalendarRange size={15} aria-hidden />
                {rangeLabel(filter.range)}
                <ChevronDown size={15} aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuRadioGroup
                  value={filter.range}
                  onValueChange={(range: ExpenseRange) => changeFilter({ ...filter, range })}
                >
                  <DropdownMenuLabel>Khoảng thời gian</DropdownMenuLabel>
                  {EXPENSE_RANGES.map((range) => (
                    <DropdownMenuRadioItem key={range} value={range} closeOnClick>
                      {rangeLabel(range)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {/* Chip nhãn nằm trong hộp bật ra thay vì 1 hàng luôn hiện: mỗi tháng có thể hơn chục nhãn, hàng chip
                sẽ đẩy danh sách xuống. Hộp không tự đóng khi bấm chip — chọn được nhiều nhãn liền. */}
            <Popover>
              <PopoverTrigger className={FILTER_BUTTON}>
                <Tags size={15} aria-hidden />
                {filter.tags.length > 0 ? `Nhãn (${filter.tags.length})` : "Nhãn"}
              </PopoverTrigger>
              <PopoverContent align="start">
                {tagChips.length > 0 ? (
                  <div role="group" aria-label="Lọc theo nhãn" className="flex flex-wrap gap-2">
                    {tagChips.map((chip) => {
                      const picked = filter.tags.includes(chip.label)
                      return (
                        <button
                          key={chip.label}
                          type="button"
                          aria-pressed={picked}
                          onClick={() => toggleTag(chip.label)}
                          className={cn(
                            TAG_CHIP,
                            picked
                              ? "border-[var(--ob-color-action)] bg-[var(--ob-color-action-soft)] text-[var(--ob-color-action-strong)]"
                              : "border-[var(--ob-color-border)] text-[var(--ob-color-text-muted)]"
                          )}
                        >
                          <span aria-hidden className="text-base leading-none">
                            {chip.emoji}
                          </span>
                          {chip.label}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <p className="text-[13px] text-[var(--ob-color-text-subtle)]">
                    Chưa có khoản chi nào trong khoảng thời gian này.
                  </p>
                )}
              </PopoverContent>
            </Popover>
          </div>
        </div>
      ) : null}
```

(h) Mở sẵn mọi ngày khi lọc theo nội dung:

```tsx
          const expanded = openDays[day.dayKey] ?? dayIdx === 0
```
→
```tsx
          const expanded = openDays[day.dayKey] ?? (openAllDays || dayIdx === 0)
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/components/expense-list-card.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/expense-list-card.tsx src/features/budget/__tests__/components/expense-list-card.test.tsx
git commit -m "feat: search expenses and filter them by tag"
```

---

### Task 7: Tháng đã qua chỉ xem, ngày khác năm kèm năm, "Xem thêm" cho danh sách dài (Q2-A)

**Files:**
- Modify: `src/features/budget/components/expense-list-card.tsx`
- Test: `src/features/budget/__tests__/components/expense-list-card.test.tsx`

**Interfaces:** không đổi props. Hằng `DAY_PAGE = 31` (số nhóm ngày vẽ mỗi lần). Khoản chi có `monthKeyFromDayKey(dayKey) !== currentMonth` không có nút Sửa/Xoá.

- [ ] **Step 1: Viết test thất bại**

`src/features/budget/__tests__/components/expense-list-card.test.tsx`:

(a) Import:

```ts
import { formatMoney } from "@/lib/format"
```
→
```ts
import { formatMoney } from "@/lib/format"
import { shiftDay } from "@/lib/date"
```

(b) Thêm describe mới vào cuối `describe("ExpenseListCard", …)`, cách describe trước 1 dòng trống — ngay trước dòng `})` cuối cùng của file:

```tsx
  describe("tháng đã qua", () => {
    const AUGUST: Expense = { id: 3, dayKey: "2026-08-20", amount: 120_000, tag: null, note: "Sửa xe" }
    const LAST_YEAR: Expense = { id: 4, dayKey: "2025-12-30", amount: 80_000, tag: null, note: "Quà Tết" }
    const READ_ONLY_NOTE = "Khoản chi của các tháng đã qua chỉ để xem, không sửa hay xoá được."

    it("offers no edit or delete on an expense outside this month, and says why", async () => {
      render(
        <ExpenseListCard currentMonth="2026-09" expenses={[...EXPENSES, AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />
      )

      await pickRange("3 tháng gần nhất")
      expandAllDays()

      const rows = screen.getAllByTestId("expense-row")
      expect(rows).toHaveLength(3)
      expect(within(rows[0]).getByRole("button", { name: "Sửa khoản chi Mua sắm" })).toBeInTheDocument()
      expect(within(rows[1]).getByRole("button", { name: "Xoá khoản chi Không gắn thẻ" })).toBeInTheDocument()
      expect(rows[2]).toHaveTextContent("Sửa xe")
      expect(within(rows[2]).queryAllByRole("button")).toHaveLength(0)
      expect(screen.getByText(READ_ONLY_NOTE)).toBeInTheDocument()
    })

    it("says nothing about read-only expenses while the list holds only this month", () => {
      render(
        <ExpenseListCard currentMonth="2026-09" expenses={[...EXPENSES, AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />
      )

      search("tien nha")

      expect(screen.getByTestId("expense-row")).toHaveTextContent("Tiền nhà")
      expect(screen.queryByText(READ_ONLY_NOTE)).not.toBeInTheDocument()
    })

    it("adds the year to a day from another year only", async () => {
      render(
        <ExpenseListCard
          currentMonth="2026-09"
          expenses={[...EXPENSES, LAST_YEAR]}
          onRemove={vi.fn()}
          onEdit={vi.fn()}
        />
      )

      await pickRange("Tất cả")

      const headers = screen.getAllByTestId("expense-day-header")
      expect(headers[0]).toHaveTextContent("02/09")
      expect(headers[0]).not.toHaveTextContent("02/09/2026")
      expect(headers[2]).toHaveTextContent("30/12/2025")
    })

    it("draws 31 days at a time, with Xem thêm for the rest, back to 31 when the filter changes", async () => {
      // 40 ngày liền nhau, mỗi ngày 1 khoản: 30/09 lùi về 22/08.
      const many: Expense[] = Array.from({ length: 40 }, (_, i) => ({
        id: i + 1,
        dayKey: shiftDay("2026-09-30", -i),
        amount: 1_000,
        tag: null,
      }))
      render(<ExpenseListCard currentMonth="2026-09" expenses={many} onRemove={vi.fn()} onEdit={vi.fn()} />)
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(30)
      expect(screen.queryByRole("button", { name: /^Xem thêm/ })).not.toBeInTheDocument()

      await pickRange("Tất cả")
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(31)
      // Dòng kết quả vẫn đếm mọi khoản khớp, không chỉ phần đang vẽ.
      expect(screen.getByTestId("expense-filter-result")).toHaveTextContent(`40 khoản · đã chi ${formatMoney(40_000)}`)

      fireEvent.click(screen.getByRole("button", { name: "Xem thêm 9 ngày" }))
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(40)
      expect(screen.queryByRole("button", { name: /^Xem thêm/ })).not.toBeInTheDocument()

      await pickRange("3 tháng gần nhất")
      expect(screen.getAllByTestId("expense-day-header")).toHaveLength(31)
    })
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/expense-list-card.test.tsx`
Expected: FAIL — 3 test mới đỏ: khoản tháng 8 vẫn có Sửa/Xoá và không có câu "chỉ để xem"; ngày 30/12/2025 ghi "30/12" không kèm năm; "Tất cả" vẽ đủ 40 ngày, không có "Xem thêm". "says nothing about read-only expenses…" xanh sẵn (chốt chặn). Mọi test khác xanh.

- [ ] **Step 3: Sửa code**

`src/features/budget/components/expense-list-card.tsx`:

(a) Import ngày:

```tsx
import { formatDayKey } from "@/lib/date"
```
→
```tsx
import { formatDayKey, formatDayKeyWithYear, monthKeyFromDayKey } from "@/lib/date"
```

(b) Hằng số trang:

```tsx
// Nút mở menu chọn mốc thời gian và nút "Nhãn" trên thanh lọc: viền như nút outline, cỡ nhỏ.
```
→
```tsx
// Số nhóm ngày vẽ mỗi lần: mốc "Tất cả" có thể là hàng nghìn khoản — vẽ dần qua nút "Xem thêm" thay vì vẽ hết 1 lần.
// 31 = 1 tháng đủ ngày, nên mốc mặc định "Tháng này" không bao giờ có nút này.
const DAY_PAGE = 31

// Nút mở menu chọn mốc thời gian và nút "Nhãn" trên thanh lọc: viền như nút outline, cỡ nhỏ.
```

(c) Comment prop:

```tsx
  // Tháng đang chạy (YYYY-MM): các mốc thời gian tính theo tháng này.
```
→
```tsx
  // Tháng đang chạy (YYYY-MM): các mốc thời gian tính theo tháng này; chỉ khoản của tháng này có nút Sửa/Xoá; ngày khác
  // năm của tháng này thì ghi kèm năm.
```

(d) Trang hiện tại, năm, cờ tháng đã qua:

```tsx
  const days = groupExpensesByDay(matched)
```
→
```tsx
  const days = groupExpensesByDay(matched)
  const [visibleDays, setVisibleDays] = useState(DAY_PAGE)
  const shownDays = days.slice(0, visibleDays)
  const currentYear = currentMonth.slice(0, 4)
  const listsPastMonths = matched.some((e) => monthKeyFromDayKey(e.dayKey) !== currentMonth)
```

(e) Đổi bộ lọc về trang đầu:

```tsx
  // Đổi bộ lọc là ra 1 danh sách khác: bỏ các ngày đã tự đóng/mở của danh sách cũ, về lại mặc định.
  function changeFilter(next: ExpenseFilter) {
    setFilter(next)
    setOpenDays({})
  }
```
→
```tsx
  // Đổi bộ lọc là ra 1 danh sách khác: về lại trang đầu, bỏ các ngày đã tự đóng/mở của danh sách cũ.
  function changeFilter(next: ExpenseFilter) {
    setFilter(next)
    setVisibleDays(DAY_PAGE)
    setOpenDays({})
  }
```

(f) Câu "chỉ để xem":

```tsx
      ) : null}
      <div>
        {/* "Chốt sổ" và "Vàng/bạc tháng này" thuộc riêng tháng này, không phải khoản chi: đang lọc thì ẩn để danh
```
→
```tsx
      ) : null}
      {/* Khoản chi luôn ghi vào hôm nay và tháng đã qua chỉ còn đổi được qua tất toán (xem unsettledPastMonths): sửa
          hay xoá 1 khoản cũ sẽ làm lệch tháng đã tất toán và đổi nợ thẻ của 1 lần quẹt đã cũ. */}
      {listsPastMonths ? (
        <p className="mt-1 text-[12.5px] text-[var(--ob-color-text-subtle)]">
          Khoản chi của các tháng đã qua chỉ để xem, không sửa hay xoá được.
        </p>
      ) : null}
      <div>
        {/* "Chốt sổ" và "Vàng/bạc tháng này" thuộc riêng tháng này, không phải khoản chi: đang lọc thì ẩn để danh
```

(g) Chỉ vẽ trang hiện tại, đánh dấu ngày sửa được:

```tsx
        {days.map((day, dayIdx) => {
          const tone = DAY_TONES[dayIdx % DAY_TONES.length]
          const expanded = openDays[day.dayKey] ?? (openAllDays || dayIdx === 0)
```
→
```tsx
        {shownDays.map((day, dayIdx) => {
          const tone = DAY_TONES[dayIdx % DAY_TONES.length]
          const expanded = openDays[day.dayKey] ?? (openAllDays || dayIdx === 0)
          const editable = monthKeyFromDayKey(day.dayKey) === currentMonth
```

(h) Ngày khác năm kèm năm:

```tsx
                  {formatDayKey(day.dayKey)}
```
→
```tsx
                  {/* Năm nay ghi gọn như cũ; ngày của năm khác (mốc "Tất cả") kèm năm cho khỏi lẫn. */}
                  {day.dayKey.slice(0, 4) === currentYear ? formatDayKey(day.dayKey) : formatDayKeyWithYear(day.dayKey)}
```

(i) Sửa/Xoá chỉ ở tháng đang chạy:

```tsx
                        <div className="flex flex-none items-center">
                          <ActionTooltip label="Sửa">
                            <button
                              type="button"
                              aria-label={`Sửa khoản chi ${e.tag?.label ?? UNTAGGED_LABEL}`}
                              onClick={() => onEdit(e)}
                              className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-action)]"
                            >
                              <Pencil size={17} />
                            </button>
                          </ActionTooltip>
                          <ActionTooltip label="Xoá">
                            <button
                              type="button"
                              aria-label={`Xoá khoản chi ${e.tag?.label ?? UNTAGGED_LABEL}`}
                              onClick={() => setDeletingSnapshot(e)}
                              className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)]"
                            >
                              <Trash2 size={17} />
                            </button>
                          </ActionTooltip>
                        </div>
```
→
```tsx
                        {editable ? (
                          <div className="flex flex-none items-center">
                            <ActionTooltip label="Sửa">
                              <button
                                type="button"
                                aria-label={`Sửa khoản chi ${e.tag?.label ?? UNTAGGED_LABEL}`}
                                onClick={() => onEdit(e)}
                                className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-action)]"
                              >
                                <Pencil size={17} />
                              </button>
                            </ActionTooltip>
                            <ActionTooltip label="Xoá">
                              <button
                                type="button"
                                aria-label={`Xoá khoản chi ${e.tag?.label ?? UNTAGGED_LABEL}`}
                                onClick={() => setDeletingSnapshot(e)}
                                className="flex size-9 flex-none items-center justify-center rounded-[var(--ob-radius-sm)] text-[var(--ob-color-text-subtle)] transition-colors duration-[var(--ob-dur-fast)] ease-[var(--ob-ease-out)] hover:text-[var(--ob-color-expense)]"
                              >
                                <Trash2 size={17} />
                              </button>
                            </ActionTooltip>
                          </div>
                        ) : null}
```

(j) Nút "Xem thêm":

```tsx
          )
        })}
        {!matched.length ? (
```
→
```tsx
          )
        })}
        {days.length > visibleDays ? (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className="mt-3"
            onClick={() => setVisibleDays((count) => count + DAY_PAGE)}
          >
            {`Xem thêm ${Math.min(DAY_PAGE, days.length - visibleDays)} ngày`}
          </Button>
        ) : null}
        {!matched.length ? (
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/components/expense-list-card.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/expense-list-card.tsx src/features/budget/__tests__/components/expense-list-card.test.tsx
git commit -m "feat: keep past-month expenses read-only and page long expense lists"
```

---

### Task 8: Nút "Xuất CSV" (Q3-A, Q5-A)

**Files:**
- Modify: `src/features/budget/components/expense-list-card.tsx`
- Test: `src/features/budget/__tests__/components/expense-list-card.test.tsx`

**Interfaces:** không đổi props. `exportCsv()` trong thẻ: `buildExpenseCsv(matched)` → Blob `text/csv;charset=utf-8` → `downloadBlob(expenseCsvFileName(filter, currentMonth, dayKey()), blob)` → `toast.success("Đã xuất N khoản chi")`; lỗi → `toast.error("Không xuất được file CSV. Vui lòng thử lại.")`. Nút ghost "Xuất CSV" cuối hàng nút lọc, khoá khi `matched.length === 0`.

- [ ] **Step 1: Viết test thất bại**

`src/features/budget/__tests__/components/expense-list-card.test.tsx`:

(a) Import ngày:

```ts
import { shiftDay } from "@/lib/date"
```
→
```ts
import { dayKey, shiftDay } from "@/lib/date"
```

(b) Import và mock, ngay sau dòng import type `Expense` (dòng này chỉ có 1 lần trong file):

```ts
import type { Expense } from "@/lib/budget/types"
```
→
```ts
import type { Expense } from "@/lib/budget/types"
import { toast } from "sonner"
import { downloadBlob } from "@/lib/download-file"
import { buildExpenseCsv } from "../../expense-csv"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// jsdom không tải file thật — test đọc lại tên file và Blob mà thẻ đưa cho downloadBlob.
vi.mock("@/lib/download-file", () => ({ downloadBlob: vi.fn() }))
```

(c) Thêm describe mới vào cuối `describe("ExpenseListCard", …)`, cách describe trước 1 dòng trống — ngay trước dòng `})` cuối cùng của file:

```tsx
  describe("xuất CSV", () => {
    const AUGUST: Expense = { id: 3, dayKey: "2026-08-20", amount: 120_000, tag: null, note: "Sửa xe" }

    beforeEach(() => {
      vi.mocked(downloadBlob).mockReset()
      vi.mocked(toast.success).mockClear()
      vi.mocked(toast.error).mockClear()
    })

    // Đọc nguyên byte của file rồi giải mã giữ cả BOM (FileReader.readAsText tự bỏ BOM khi đọc).
    function readCsv(blob: Blob): Promise<string> {
      return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onload = () =>
          resolve(new TextDecoder("utf-8", { ignoreBOM: true }).decode(reader.result as ArrayBuffer))
        reader.readAsArrayBuffer(blob)
      })
    }

    function exported(): { name: string; blob: Blob } {
      expect(downloadBlob).toHaveBeenCalledTimes(1)
      const [name, blob] = vi.mocked(downloadBlob).mock.calls[0]
      return { name, blob }
    }

    it("downloads this month's expenses by default as a UTF-8 CSV named after the month", async () => {
      render(
        <ExpenseListCard currentMonth="2026-09" expenses={[...EXPENSES, AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />
      )

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      const { name, blob } = exported()
      expect(name).toBe("chi-tieu-2026-09.csv")
      expect(blob.type).toBe("text/csv;charset=utf-8")
      expect(await readCsv(blob)).toBe(buildExpenseCsv(EXPENSES))
      expect(toast.success).toHaveBeenCalledWith("Đã xuất 2 khoản chi")
    })

    it("exports every expense matching the filter, not only the days drawn on screen", async () => {
      const many: Expense[] = Array.from({ length: 40 }, (_, i) => ({
        id: i + 1,
        dayKey: shiftDay("2026-09-30", -i),
        amount: 1_000,
        tag: null,
      }))
      render(<ExpenseListCard currentMonth="2026-09" expenses={many} onRemove={vi.fn()} onEdit={vi.fn()} />)
      await pickRange("Tất cả")

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      const { name, blob } = exported()
      expect(name).toBe(`chi-tieu-tat-ca-${dayKey()}.csv`)
      expect(await readCsv(blob)).toBe(buildExpenseCsv(many))
      expect(toast.success).toHaveBeenCalledWith("Đã xuất 40 khoản chi")
    })

    it("exports only what the search kept, under a -loc file name", async () => {
      render(
        <ExpenseListCard currentMonth="2026-09" expenses={[...EXPENSES, AUGUST]} onRemove={vi.fn()} onEdit={vi.fn()} />
      )
      search("tien nha")

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      const { name, blob } = exported()
      expect(name).toBe("chi-tieu-2026-09-loc.csv")
      expect(await readCsv(blob)).toBe(buildExpenseCsv([EXPENSES[1]]))
    })

    it("writes the real amounts even while money is hidden, like the JSON backup", async () => {
      window.localStorage.setItem("hide-money", "1")
      render(
        <MoneyVisibilityProvider>
          <ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />
        </MoneyVisibilityProvider>
      )
      await waitFor(() => expect(screen.queryByText("50.000 ₫")).not.toBeInTheDocument())

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      const csv = await readCsv(exported().blob)
      expect(csv).toBe(buildExpenseCsv(EXPENSES))
      expect(csv).toContain("3000000")
    })

    it("locks Xuất CSV while nothing matches", async () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

      await pickRange("Tháng trước")

      expect(screen.getByRole("button", { name: "Xuất CSV" })).toBeDisabled()
    })

    it("has no Xuất CSV before any expense is recorded", () => {
      render(<ExpenseListCard currentMonth="2026-09" expenses={[]} onRemove={vi.fn()} onEdit={vi.fn()} />)

      expect(screen.queryByRole("button", { name: "Xuất CSV" })).not.toBeInTheDocument()
    })

    it("reports a download that failed instead of claiming success", () => {
      vi.mocked(downloadBlob).mockImplementationOnce(() => {
        throw new Error("blocked")
      })
      render(<ExpenseListCard currentMonth="2026-09" expenses={EXPENSES} onRemove={vi.fn()} onEdit={vi.fn()} />)

      fireEvent.click(screen.getByRole("button", { name: "Xuất CSV" }))

      expect(toast.error).toHaveBeenCalledWith("Không xuất được file CSV. Vui lòng thử lại.")
      expect(toast.success).not.toHaveBeenCalled()
    })
  })
```

- [ ] **Step 2: Chạy test, xác nhận FAIL**

Run: `npx vitest run src/features/budget/__tests__/components/expense-list-card.test.tsx`
Expected: FAIL — 6 test mới đỏ (không có nút "Xuất CSV"); "has no Xuất CSV before any expense is recorded" xanh sẵn (chốt chặn). Mọi test khác xanh.

- [ ] **Step 3: Sửa code**

`src/features/budget/components/expense-list-card.tsx`:

(a) Icon và toast:

```tsx
import { CalendarRange, ChevronDown, Pencil, Search, Tags, Trash2 } from "lucide-react"
```
→
```tsx
import { CalendarRange, ChevronDown, Download, Pencil, Search, Tags, Trash2 } from "lucide-react"
import { toast } from "sonner"
```

(b) Helper tải file:

```tsx
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { formatMoney } from "@/lib/format"
```
→
```tsx
import { ActionTooltip } from "@/components/ob/action-tooltip"
import { downloadBlob } from "@/lib/download-file"
import { formatMoney } from "@/lib/format"
```

(c) `dayKey()` (ngày xuất, cho tên file mốc "Tất cả"):

```tsx
import { formatDayKey, formatDayKeyWithYear, monthKeyFromDayKey } from "@/lib/date"
```
→
```tsx
import { dayKey, formatDayKey, formatDayKeyWithYear, monthKeyFromDayKey } from "@/lib/date"
```

(d) Dựng CSV:

```tsx
import type { Expense } from "@/lib/budget/types"
```
→
```tsx
import type { Expense } from "@/lib/budget/types"
import { buildExpenseCsv, expenseCsvFileName } from "../expense-csv"
```

(e) Hàm xuất, ngay sau `toggleTag`:

```tsx
    changeFilter({ ...filter, tags })
  }

  return (
```
→
```tsx
    changeFilter({ ...filter, tags })
  }

  // Xuất đúng các khoản đang khớp bộ lọc — cả các ngày chưa vẽ vì "Xem thêm". Số tiền thật kể cả khi đang bật "Ẩn số
  // tiền", như file JSON sao lưu ở Cài đặt: file là để mở ở nơi khác, che số thì file vô dụng.
  function exportCsv() {
    try {
      const blob = new Blob([buildExpenseCsv(matched)], { type: "text/csv;charset=utf-8" })
      downloadBlob(expenseCsvFileName(filter, currentMonth, dayKey()), blob)
      toast.success(`Đã xuất ${matched.length} khoản chi`)
    } catch {
      toast.error("Không xuất được file CSV. Vui lòng thử lại.")
    }
  }

  return (
```

(f) Nút, cuối hàng nút lọc:

```tsx
            </Popover>
          </div>
        </div>
      ) : null}
```
→
```tsx
            </Popover>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              disabled={matched.length === 0}
              onClick={exportCsv}
              className="ml-auto"
            >
              <Download size={15} aria-hidden />
              Xuất CSV
            </Button>
          </div>
        </div>
      ) : null}
```

- [ ] **Step 4: Chạy lại test, xác nhận PASS**

Run: `npx vitest run src/features/budget/__tests__/components/expense-list-card.test.tsx src/features/budget/__tests__/expense-csv.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/budget/components/expense-list-card.tsx src/features/budget/__tests__/components/expense-list-card.test.tsx
git commit -m "feat: export the filtered expenses as CSV"
```

---

### Task 9: README — hàng `/budget` và bảng `src/lib/`

**Files:**
- Modify: `README.md`

Chỉ là tài liệu, không có test. Không chạy prettier trên `README.md`.

- [ ] **Step 1: Sửa README**

(a) Cuối hàng `/budget` của bảng route (Plan 7 đổi đầu hàng, Plan 8 chèn giữa hàng; đoạn cuối hàng này không plan nào đụng):

```
không cộng vào số đã chi hay tất toán) |
```
→
```
không cộng vào số đã chi hay tất toán); thẻ "Khoản chi tháng này" có thanh lọc: tìm theo ghi chú/nhãn/thẻ (không cần gõ dấu), chọn mốc thời gian (tháng này, tháng trước, 3 tháng gần nhất, năm nay, tất cả — khoản chi của tháng đã qua chỉ để xem, không sửa/xoá), lọc 1 hay nhiều nhãn, và "Xuất CSV" đúng các khoản đang khớp (UTF-8 có BOM, dấu phẩy, số tiền thật kể cả khi đang ẩn số tiền — mở bằng Excel/Google Sheets); bộ lọc không lưu, mở lại trang là về tháng này |
```

(b) Bảng `src/lib/`, thêm 1 hàng ngay trước hàng `format.ts` (dòng bắt đầu bằng `` | `format.ts` | ``):

```
| `download-file.ts` | `downloadBlob(name, blob)` — tải 1 Blob xuống máy qua link tạm (thu hồi object URL sau 1 giây), dùng chung cho file sao lưu JSON ở Cài đặt và file CSV khoản chi ở Chi tiêu |
```

- [ ] **Step 2: Kiểm tra**

Run: `grep -c "Xuất CSV" README.md; grep -c "download-file.ts" README.md; git diff --stat`
Expected: in `1` và `1`; `git diff --stat` chỉ có `README.md` (1 dòng đổi, 1 dòng thêm).

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: describe the expense filter and CSV export in the README"
```

---

### Task 10: Checkpoint

- [ ] **Step 1:** `npx tsc --noEmit` — Expected: không lỗi.
- [ ] **Step 2:** `npm run lint` — Expected: sạch.
- [ ] **Step 3:** `npm run format:check` — Expected: sạch (nếu không: `npx prettier --write <file>` rồi commit `chore: format` riêng).
- [ ] **Step 4:** `npm run test` — Expected: toàn bộ suite PASS; số file test / số test = số ở Checkpoint của Plan 8 + 3 file / + 62 test (Task 1 +20, Task 2 +11, Task 3 +2, Task 4 +1, Task 5 +10, Task 6 +7, Task 7 +4, Task 8 +7).
- [ ] **Step 5:** `git diff developer --stat` — rà: đúng 13 file ở `## Cấu trúc file` (6 file trong `src/` kể cả 3 file mới, `README.md`, 6 file test kể cả 3 file mới); không có `src/lib/budget/*`, `use-budget.ts`, `data-transfer.ts`, `income-card.tsx`, file nào của khoản chi định kỳ (Plan 8).
- [ ] **Step 6:** Báo lại chủ repo: danh sách commit, kết quả 4 lệnh trên, các quyết định đã áp dụng (Q1-A, Q2-A, Q3-A, Q4-A, Q5-A, Q6-A hoặc lựa chọn khác nếu chủ repo đã chọn), và mời làm "Kiểm tra tay" (nhất là bước 10 — quyết định Q3). Không merge trước khi chủ repo duyệt.

### Kiểm tra tay

Chạy `npm run dev`, mở `http://localhost:3000`. Các bước dưới cần dữ liệu có khoản chi ở ít nhất 2 tháng (tháng này và tháng trước), tốt nhất là dữ liệu thật đang dùng.

1. **Sao lưu trước (kiểm luôn Task 4):** Cài đặt → Xuất file JSON. Kỳ vọng: tải về `orange-banana-<ngày>.json` như trước, mở ra là JSON đầy đủ; thẻ sao lưu báo vừa xuất. Giữ file này để khôi phục ở bước cuối.
2. **Mặc định không đổi:** `/budget` → thẻ "Khoản chi tháng này" y như trước: khối "Chốt sổ"/"Vàng/bạc tháng này" (nếu tháng này có), chỉ ngày mới nhất mở, mọi dòng có Sửa/Xoá. Đầu thẻ có thêm thanh lọc: ô "Tìm theo ghi chú, nhãn, thẻ", nút "Tháng này", "Nhãn", "Xuất CSV". Không có dòng "N khoản · đã chi", không có "Xoá lọc".
3. **Mốc thời gian (Q1):** bấm "Tháng này" → menu 5 mốc, "Tháng này" đang chọn. Chọn "Tháng trước": tiêu đề "Khoản chi tháng trước"; dòng "N khoản · đã chi X" với X bằng tổng chi tháng trước ở thẻ tổng hợp tháng bên dưới (bấm icon lịch, chọn tháng trước); khối "Chốt sổ"/"Vàng/bạc" ẩn. Lần lượt "3 tháng gần nhất", "Năm nay", "Tất cả": tiêu đề đổi theo. "Đã chi" dưới tiêu đề trang, thẻ Tất toán và các biểu đồ không đổi khi đổi mốc. Bấm "Xoá lọc": về đúng như bước 2.
4. **Tháng đã qua chỉ xem (Q2):** chọn "3 tháng gần nhất", mở 1 ngày của tháng trước. Kỳ vọng: dòng khoản chi không có nút Sửa/Xoá; dưới dòng kết quả có câu "Khoản chi của các tháng đã qua chỉ để xem, không sửa hay xoá được."; ngày của tháng này vẫn có Sửa/Xoá và vẫn sửa/xoá được như trước.
5. **Tìm không dấu (Q4):** về "Tháng này", gõ ghi chú của 1 khoản mà không dấu, lẫn hoa/thường (vd. "CA phe" cho "Cà phê"). Kỳ vọng: còn đúng các khoản khớp, mọi ngày có khoản khớp đều mở sẵn. Gõ tên 1 thẻ (vd. "visa"): ra các khoản quẹt/trả thẻ đó. Gõ "khong gan": ra các khoản không gắn nhãn. Xoá hết chữ: về mặc định.
6. **Nhãn (Q6):** bấm "Nhãn" → hộp chip các nhãn có khoản chi trong mốc, "Không gắn thẻ" cuối. Bấm 2 chip: hộp không tự đóng, nút thành "Nhãn (2)", danh sách chỉ còn 2 nhãn đó. Đổi mốc sang 1 tháng không có nhãn đang chọn: mở lại "Nhãn", chip đó vẫn còn để bỏ chọn.
7. **Tất cả, Xem thêm, năm:** chọn "Tất cả". Có trên 31 ngày có khoản chi thì chỉ 31 ngày hiện, cuối danh sách có "Xem thêm N ngày"; bấm thì hiện thêm; đổi mốc thì về 31. Dòng kết quả đếm đủ mọi khoản. Ngày của năm trước ghi kèm năm (`dd/mm/yyyy`), ngày năm nay vẫn `dd/mm`.
8. **Màn hẹp:** DevTools → chế độ thiết bị, rộng 375px: ô tìm 1 hàng, nút "Tháng này"/"Nhãn"/"Xuất CSV" 1 hàng bên dưới ("Xuất CSV" sát phải), không tràn ngang; hộp "Nhãn" không tràn màn hình. Màn rộng: ô tìm và các nút chung 1 hàng.
9. **Xuất CSV (Q5):** ở "Tháng này" bấm "Xuất CSV". Kỳ vọng: toast "Đã xuất N khoản chi", tải về `chi-tieu-<yyyy-mm>.csv`. "Năm nay" → `chi-tieu-nam-<yyyy>.csv`; chọn thêm 1 nhãn → `chi-tieu-nam-<yyyy>-loc.csv` chỉ có khoản của nhãn đó. Mốc không có khoản nào → nút "Xuất CSV" khoá.
10. **Mở file (quyết định Q3):** trên máy Windows hay dùng, bấm đúp file CSV vừa tải. Kỳ vọng: Excel mở 7 cột Ngày | Nhãn | Ghi chú | Số tiền | Tính vào chi tiêu | Thẻ | Loại thẻ, tiếng Việt đúng dấu; cột Số tiền là số (gõ `=SUM(D:D)` ra đúng tổng); khoản quẹt thẻ có "Tính vào chi tiêu" = 0. **Nếu cả dòng dồn vào cột A:** báo lại để chọn Q3-B (dấu chấm phẩy). Google Sheets: Tệp → Nhập → Tải lên file → "Phát hiện tự động" → đủ 7 cột, đúng tiếng Việt.
11. **Ẩn số tiền:** bật "Ẩn số tiền", lọc "Tất cả", xuất CSV. Kỳ vọng: trên thẻ dòng kết quả hiện "•••"; trong file vẫn là số tiền thật.
12. **Ô có dạng công thức:** ghi 1 khoản chi ghi chú `=1+1`, xuất CSV, mở bằng Excel. Kỳ vọng: ô Ghi chú hiện chữ `'=1+1`, không tính ra `2`. Xoá khoản chi này sau đó.
13. **Khôi phục:** Cài đặt → Nhập từ file → chọn file ở bước 1 → Thay dữ liệu. Kiểm khoản chi, lương, số dư về đúng như trước khi kiểm tra.
