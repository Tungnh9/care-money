# Nâng cấp trang Chi tiêu (2026-12-27) — mục lục

Sau khi 6 plan sửa lỗi dữ liệu (chuỗi `2026-12-26-*`) đã merge vào `developer` (`5628545`), chủ repo chọn 3 hướng nâng cấp cho trang Chi tiêu (`/budget`): **thu nhập ngoài lương**, **khoản chi định kỳ**, **lọc / tìm kiếm khoản chi + xuất CSV**. Hướng "ngân sách theo nhãn" chủ repo không chọn. Các đề xuất cho trang Tài chính chưa được quyết định nên không có plan.

Ba plan dưới đây **thực thi đúng thứ tự**. Mỗi plan một nhánh riêng; nhánh sau chỉ tách khi nhánh trước đã được chủ repo kiểm tra tay và duyệt merge vào `developer`.

## Thứ tự thực thi

| # | Plan | Nhánh | Làm gì | Task |
| --- | --- | --- | --- | --- |
| 7 | [Thu nhập ngoài lương](2026-12-27-budget-1-other-income.md) | `feat/budget-other-income` | Thẻ "Thu nhập khác tháng này" (5 nguồn: Thưởng, Làm thêm, Lãi/cổ tức, Được cho/tặng, Khác, kèm ghi chú), ngay dưới thẻ Lương. "Bạn đang dư/thiếu", số tiền tất toán, dòng tóm tắt dưới tiêu đề và thẻ "Chi tiêu tháng này" ở Tổng quan tính trên lương + thu khác | 8 |
| 8 | [Khoản chi định kỳ](2026-12-27-budget-2-recurring-expenses.md) | `feat/budget-recurring-expenses` | Thẻ "Khoản chi định kỳ": lưu mẫu (tên, số tiền, nhãn, hạn trong tháng). Mỗi tháng bấm "Ghi" → hộp xác nhận, số tiền điền sẵn và sửa được → thành 1 khoản chi hôm nay. Mỗi mẫu hiện "Đã ghi dd/mm" hoặc "Đến hạn". Mỗi mẫu chỉ ghi được 1 lần mỗi tháng, kể cả khi mở 2 tab | 10 |
| 9 | [Lọc, tìm kiếm + xuất CSV](2026-12-27-budget-3-expense-filter-csv.md) | `feat/budget-expense-filter-csv` | Thẻ khoản chi có thêm: mốc thời gian (Tháng này / Tháng trước / 3 tháng / Năm nay / Tất cả), lọc nhiều nhãn, ô tìm không cần gõ dấu. Khoản của tháng đã qua chỉ xem. Nút "Xuất CSV" đúng các khoản đang khớp. Tách hàm tải file dùng chung `src/lib/download-file.ts` | 10 |

Tổng cộng 28 task; mỗi plan kết thúc bằng 1 task Checkpoint (`tsc`, lint, định dạng, toàn bộ test) và mục "Kiểm tra tay". Số test kỳ vọng:

| Thời điểm | File test | Test |
| --- | --- | --- |
| `developer` hiện tại | 202 | 2.684 |
| Sau Plan 7 | 203 | 2.726 |
| Sau Plan 8 | 207 | 2.784 |
| Sau Plan 9 | 210 | 2.846 |

Mỗi plan đã được agent viết nó chạy thử trọn vẹn trên 1 bản sao repo, đi đúng thứ tự TDD: test đỏ ở bước "xác nhận FAIL", xanh sau khi sửa, Checkpoint sạch. Cách chạy thử khác nhau theo plan:

- **Plan 7:** chạy trên `developer` thật.
- **Plan 8:** chạy trên 1 bản mô phỏng Plan 7, dựng theo đúng văn bản của file Plan 7.
- **Plan 9:** chạy trên `developer` thật, vì Plan 9 chỉ neo vào những dòng mà Plan 7 và Plan 8 không đụng.

Chưa ai chạy cả 3 plan nối tiếp nhau trên cùng 1 bản. Lần thực thi thật là lần kiểm đó. Đoạn "cũ" nào không khớp nguyên văn thì plan bắt dừng và báo lại, không đoán.

## Vì sao thứ tự này

- **7 trước:** plan này đổi con số cốt lõi của trang (`remainingToSettle` tính cả thu khác) và thêm trường bắt buộc đầu tiên vào `BudgetState`. Plan 8 viết dựa trên văn bản mà Plan 7 để lại.
- **8 sau 7:** cùng sửa `BudgetState`, `useBudget`, `isSnapshotEmpty`, hộp "Xoá toàn bộ" ở Cài đặt. Plan 8 chèn ngay sau phần Plan 7 thêm.
- **9 cuối:** không đổi dữ liệu (`budget-data` giữ nguyên), chỉ đổi thẻ khoản chi. Khoản chi ghi từ mẫu định kỳ (Plan 8) có ghi chú là tên mẫu, nên tìm theo ghi chú sẽ thấy.

## Quyết định (plan đang làm theo phương án khuyên dùng)

Chủ repo muốn đổi quyết định nào thì báo trước khi tới plan đó. Plan tương ứng đã ghi sẵn cách đổi sang phương án khác.

| Plan | Quyết định | Plan làm theo |
| --- | --- | --- |
| 7 | Lưu khoản thu ở đâu | **A** — danh sách riêng `incomes` trong `budget-data`; lương giữ nguyên; dữ liệu và bản sao cũ đọc ra danh sách rỗng |
| 7 | Nguồn thu | **A** — 5 nguồn cố định + ghi chú tự do; nguồn lạ đọc thành "Khác" |
| 7 | Tháng chỉ có thu khác, chưa nhập lương | **A** — vẫn phải nhập lương (kể cả 0 đ) mới tất toán được |
| 7 | Sửa khoản thu | **A** — chỉ ghi và xoá |
| 7 | Ngày của khoản thu | **A** — luôn ghi vào hôm nay, như khoản chi |
| 8 | Cách ghi | **A** — bấm "Ghi" → hộp xác nhận, số tiền sửa được. Không tự ghi nền: tự ghi sẽ đua với đồng bộ đám mây vốn thay nguyên cả bản, dễ ghi trùng hoặc mất |
| 8 | Mẫu gắn thẻ tín dụng | **A** — không; hộp mẫu ẩn "Quẹt thẻ"/"Trả nợ thẻ" |
| 8 | Nhắc ở Tổng quan | **A** — không (thẻ trên `/budget` đã hiện "Đến hạn") |
| 8 | Biết mẫu "đã ghi tháng này" | **A** — khoản chi mang `recurringId`, trạng thái tính lại từ khoản chi |
| 8 | Xoá mẫu | **A** — giữ khoản chi đã ghi, gỡ `recurringId` trong cùng 1 lần ghi |
| 9 | Khoảng thời gian | **A** — 5 mốc cố định trong menu |
| 9 | Khoản chi tháng đã qua | **A** — chỉ xem (đúng quy tắc hiện có: tháng đã qua chỉ còn đổi qua tất toán) |
| 9 | Dấu ngăn cột CSV | **A** — dấu phẩy + BOM UTF-8. **Chờ chủ repo xác nhận:** Excel trên Windows để định dạng vùng Việt Nam bấm đúp sẽ dồn 1 cột → khi đó chọn B (dấu chấm phẩy, chỉ đổi hằng `CSV_DELIMITER`) |
| 9 | Tìm kiếm | **A** — không cần gõ dấu, không phân biệt hoa/thường |
| 9 | Xuất gì | **A** — đúng các khoản đang khớp bộ lọc |
| 9 | Chip nhãn | **A** — nằm trong hộp bật ra từ nút "Nhãn" |

## File nhiều plan cùng sửa

| File | Plan | Cách tránh chồng |
| --- | --- | --- |
| `src/lib/budget/types.ts` | 7 → 8 | 7 thêm `IncomeSource`/`Income` sau `MonthlySalary`; 8 thêm `RecurringExpense` sau `Income` và `Expense.recurringId?` |
| `src/lib/budget/budget-storage.ts` | 7 → 8 | 7 thêm `incomes` (trường bắt buộc) + `incomeSchema`; 8 thêm `recurring` sau `incomes`, `recurringExpenseSchema` sau `incomeSchema`, `recurringId` trong `expenseSchema` |
| `src/lib/budget/budget-calculations.ts` | 7 → 8 | 7 đổi chữ ký `remainingToSettle`/`unsettledPastMonths` (thêm `incomes` ngay trước tham số tháng) và import kiểu; 8 thêm `recurringId` vào `sameExpense` và các hàm trạng thái mẫu |
| `src/lib/budget/use-budget.ts` | 7 → 8 | 7 thêm `addIncome`/`removeIncome` sau `confirmSettlement`, tách `import type` thành nhiều dòng; 8 thêm 4 hàm mẫu sau `removeIncome` |
| `src/lib/data-transfer.ts` (`isSnapshotEmpty`) | 7 → 8 | Mỗi plan thêm 1 dòng: `budget.incomes.length === 0 &&`, rồi `budget.recurring.length === 0 &&` |
| `src/features/settings/components/settings-view.tsx` | 7 → 8 | "Xoá toàn bộ dữ liệu" đếm thêm khoản thu (7) rồi mẫu định kỳ (8), để máy chỉ có những thứ này không báo nhầm "Không còn gì để xoá." |
| `src/features/budget/components/budget-view.tsx` | 7 → 8 → 9 | 7: dòng tóm tắt, cột thẻ Lương + `IncomeCard`, destructure `useBudget()`. 8: thêm vào destructure, chèn `RecurringExpensesCard` ngay trước `<ExpenseListCard`. 9: chỉ đổi dòng `const monthExpenses` (bỏ), 2 comment, và 2 dòng đầu của khối `<ExpenseListCard` |
| Test `budget-view.test.tsx`, `use-budget.test.ts`, `budget-calculations.test.ts`, `budget-storage.test.ts` | 7, 8, 9 | 7 thêm `[]` vào mọi lời gọi `remainingToSettle`/`unsettledPastMonths` trong test; test mới thêm vào cuối file hoặc chèn quanh test có sẵn mà plan trước không đụng |
| `README.md` hàng `/budget` | 7, 8, 9 | 3 chỗ chèn khác nhau: 7 ở cụm "nhập lương hàng tháng", 8 sau "kèm tag tuỳ biến (cấu hình ở Cài đặt)", 9 ở cuối hàng (+ hàng `download-file.ts` trong bảng `src/lib/`). Không định dạng lại cả file |

Mỗi plan đã ghi danh sách "Thay đổi ảnh hưởng tới các phần sau". Plan 8 có thêm bảng "Đoạn "cũ" lấy từ văn bản Plan 7". Trước khi sửa 1 file, đọc lại toàn bộ file đó.

## Lưu ý khi thực thi

- Mỗi task commit ngay khi test xanh và đã tự review `git diff`, không dừng giữa plan. Mọi thứ cần bấm thử gom vào "Kiểm tra tay" ở cuối từng plan.
- Không merge vào `developer` khi chủ repo chưa duyệt; không `git push` khi chủ repo chưa yêu cầu.
- **Kiểm tra tay dùng dữ liệu thật của trình duyệt.** Ứng dụng lưu mọi thứ trong localStorage của trình duyệt đang mở `npm run dev`. Bấm thử ghi khoản thu, mẫu định kỳ hay khoản chi sẽ nằm lại trong dữ liệu đó. Lần bấm "Tải lên" sau đó ở trình duyệt này sẽ đưa chúng lên bản đám mây thật (app không còn tự sao lưu — đã bỏ từ 2026-10-12). Có 2 cách an toàn:
  - bấm thử trong cửa sổ ẩn danh chưa nhập khoá đồng bộ;
  - hoặc xuất 1 file sao lưu trước, thử xong thì nạp lại.
- Agent thực thi không chạy `next dev` (lệnh này ghi lại khối trong `AGENTS.md`).
- Bản thân các file plan này nằm trên nhánh `docs/budget-upgrade-plans` (tách từ `developer` @ `5628545`).

## Ngoài phạm vi

- **Ngân sách theo nhãn** (hạn mức tháng cho từng nhãn): chủ repo không chọn.
- **Trang Tài chính:** lịch sử giao dịch quỹ tiết kiệm, đầu tư có lịch sử giá trị và lãi/lỗ theo thời gian, hạn trả thẻ dạng số + nhắc trước hạn, lịch sử giá vàng/bạc. Chưa quyết định.
- **Tham chiếu theo id thay vì theo tên** (quỹ, thẻ, cửa hàng, nhãn): việc lớn, cần chuyển đổi dữ liệu; để sau.
- **Lỗi dùng hằng ngày còn mở** (từ lần đọc 2026-12-26):
  - ô nhập tiền nhảy con trỏ về cuối;
  - modal sửa khoản chi lộ số tiền khi đang ẩn;
  - ẩn 1 gợi ý nhãn thì ẩn luôn mọi gợi ý nhãn khác trong tháng;
  - máy tính hiện "-0";
  - dán văn bản vào Nhật ký mất xuống dòng.

  Xem mục "Ngoài phạm vi" của [mục lục chuỗi sửa lỗi dữ liệu](2026-12-26-data-integrity-fixes-index.md).
