# Sửa lỗi mất/sai dữ liệu sau lần đọc toàn bộ source (2026-12-26) — mục lục

Lần đọc toàn bộ source ngày 2026-12-26 (6 agent đọc theo khu vực, mọi phát hiện quan trọng được đối chiếu lại trên code) cho thấy repo đang khoẻ — `tsc`, ESLint, Prettier sạch, **199 file / 2.579 test pass** — nhưng còn một nhóm lỗi làm **mất hoặc sai dữ liệu**, phần lớn nằm ở các tính năng thêm sau đợt review 2026-09-29 (tất toán, quẹt thẻ, tặng/bán vàng bạc, Plan, Bento, sao lưu). Nhóm lỗi này được chia vào 6 plan dưới đây, **thực thi đúng thứ tự**; mỗi plan một nhánh riêng, nhánh sau chỉ tách khi nhánh trước đã được chủ repo bấm thử ("Kiểm tra tay") và duyệt merge vào `developer`.

Các phát hiện khác của lần đọc này (ô nhập tiền nhảy con trỏ, dán văn bản mất xuống dòng, máy tính hiện "-0", modal sửa khoản chi lộ số tiền khi đang ẩn, accessibility, độ tương phản, breakpoint trong Card, code chết) **không** thuộc nhóm "sai dữ liệu" nên không nằm trong chuỗi này — xem mục "Ngoài phạm vi" ở cuối.

## Thứ tự thực thi

| # | Plan | Nhánh | Sửa gì | Task |
| --- | --- | --- | --- | --- |
| 1 | [Ngày xong của việc](2026-12-26-fix-1-work-done-dates.md) | `fix/work-done-dates` | Đổi thứ tự / xoá cột ghi đè ngày xong (`doneAt`) hoặc mở lại việc đã xong; bảng chỉ còn 1 cột thì mọi việc mới thành "đã xong"; lưu hộp "Sửa việc" kéo việc về cột cũ khi tab khác vừa chuyển nó; ngày hỏng trong `work-data` hiện "NaN/NaN" | 7 |
| 2 | [Ảnh dùng chung của Plan](2026-12-26-fix-2-life-plan-shared-photos.md) | `fix/life-plan-shared-photos` | Xoá 1 ghi chép (hoặc bỏ ảnh khi sửa) xoá luôn trên Cloudinary ảnh mà ghi chép khác còn dùng; "Ảnh đã dùng" đếm trùng; lưu form sửa gỡ ảnh nơi khác vừa thêm; Esc lúc ảnh đang thu nhỏ đóng form không hỏi | 6 |
| 3 | [Chặn lỗi ghi bộ nhớ](2026-12-26-fix-3-storage-write-guards.md) | `fix/storage-write-guards` | Tổng quan, Học tập, Pomodoro, màn đăng nhập sập khi localStorage đầy (state đã đổi mà chưa ghi); chọn quỹ / ẩn gợi ý lỗi im lặng; lịch sử tài sản lệch thứ tự ngày; app chưa có `error.tsx` / `global-error.tsx` | 10 |
| 4 | [Mini-game chấm lịch ôn](2026-12-26-fix-4-study-game-grading.md) | `fix/study-game-grading` | Đồng hồ Trắc nghiệm / Gõ từ chạy cả khi tab ẩn rồi chấm "Quên"; Ghép cặp luôn chấm "Nhớ"; game chấm cả từ mới (dùng hết 10 từ mới/ngày) và từ chưa tới hạn; Gõ từ chấm oan 12 mục có dấu câu | 10 |
| 5 | [Race đồng bộ đám mây](2026-12-26-fix-5-sync-races.md) | `fix/sync-races` | Lịch sử "Bản cũ" cất nhầm bản (mất 1 bản sao lưu); lần tải lên đầu tiên ghi đè máy khác; kết quả mạng về sau "Xoá toàn bộ dữ liệu"; "Hoàn tác" biến mất vì lịch sử tài sản tự ghi; máy chỉ có tiến độ học bị coi là "chưa có dữ liệu" | 7 |
| 6 | [Tài chính – Chi tiêu](2026-12-26-fix-6-finance-budget-integrity.md) *(tuỳ chọn)* | `fix/finance-budget-integrity` | Sửa/xoá khoản chi đã đổi ở tab khác (id bị dùng lại); "Đã lưu" lương khi lưu lỗi; quỹ nhận `NaN`/số âm; trả thẻ / rút quỹ quá số dư bị âm thầm kẹp về 0; đổi tên cửa hàng ghi đè giá; sửa quỹ đã xoá ở tab khác; lịch sử tất toán gán nhầm cho quỹ mới trùng tên | 9 |

Tổng 49 task, mỗi plan kết thúc bằng 1 task Checkpoint (`tsc`, lint, định dạng, toàn bộ test, "Kiểm tra tay"). Mỗi nhánh tách từ `developer` **sau khi** nhánh trước đã merge.

## Vì sao thứ tự này

- **1 → 2 trước tiên:** dữ liệu mất là **vĩnh viễn** và người dùng có thể gây ra bằng thao tác bình thường (bấm ↑/↓ trên cột "Hoàn thành"; xoá 1 ghi chép trùng sau "Nạp và giữ"). Ảnh trên Cloudinary và ngày hoàn thành không có bản nào để lấy lại.
- **3:** không làm mất dữ liệu nhưng làm **sập trang Tổng quan** (trang mở đầu tiên) ở mọi lần tải khi bộ nhớ đầy — đúng lúc người dùng cần vào Cài đặt để xuất dữ liệu. Phải đứng trước 4 vì cùng sửa `src/lib/study/use-study.ts` (3 chỉ đổi thứ tự ghi và chặn lỗi, 4 đổi luật chấm điểm).
- **4:** làm **sai lịch ôn SM-2** hằng ngày nếu có chơi mini-game; sai lệch tự phai dần sau vài lượt ôn nhưng có quyết định sản phẩm cần chủ repo duyệt.
- **5:** race đồng bộ đám mây hiếm (2 máy tải lên gần như cùng lúc, tải lên còn đang chạy mà bấm "Xoá toàn bộ"), nhưng hậu quả là mất 1 bản sao lưu.
- **6 (tuỳ chọn):** các lỗi sai dữ liệu Tài chính/Chi tiêu chỉ xảy ra khi mở 2 tab, khi bộ nhớ đầy hay khi nhập file sửa tay. Chủ repo có thể bỏ hoặc dời lại.

## Quyết định (plan đang làm theo phương án khuyên dùng)

Chủ repo muốn đổi quyết định nào thì báo trước khi tới plan đó — plan tương ứng ghi sẵn cách lùi về phương án khác.

| Plan | Quyết định | Plan làm theo |
| --- | --- | --- |
| 1 | Cột "đã xong" khi đổi thứ tự / xoá cột | **A** — cột cuối cố định ở cuối, bảng luôn ≥ 2 cột (nút bị khoá); bảng 1 cột đã lưu được thêm cột "Bắt đầu" phía trước. *Khác plan work-bento 2026-11-03, plan đó từng cố ý cho bảng 1 cột.* |
| 1 | Ngày hỏng trong `work-data` | **A** — giữ việc, chỉ bỏ ngày hỏng (hạn → "không hạn"; ngày xong → đã xong nhưng không rõ ngày) |
| 2 | Ảnh nhiều ghi chép cùng dùng | **A** — lúc xoá chỉ xoá ảnh không ghi chép nào **trên máy này** còn dùng (máy khác chưa đồng bộ vẫn có thể mất ảnh — giới hạn sẵn có) |
| 2 | Sửa ghi chép khi nơi khác đổi ảnh của nó | **A** — gộp ảnh 3 chiều; gộp quá 10 ảnh thì từ chối lưu. Chữ vẫn "lần lưu sau thắng" |
| 3 | Ghi tự động không thành | **A** — dữ liệu phụ tự tính lại được (điểm tài sản hôm nay, lịch ôn tự tạo lúc mở Học tập, đồng hồ Pomodoro, bộ đếm khoá đăng nhập) bỏ qua im lặng; thao tác học tập người dùng vừa làm (tick, đã học, chấm từ, kỷ lục) thì toast, 1 `id` cố định nên không dồn toast |
| 3 | Lịch sử tài sản lệch thứ tự | **B** — ghi đúng chỗ theo ngày **và** sắp xếp lại khi đọc |
| 3 | Lần ghi do bấm đang lỗi im lặng | **A** — chỉ sửa 2 chỗ đã nêu tên (chọn quỹ mục tiêu mua xe, ẩn gợi ý) |
| 4 | Ghép cặp có chấm lịch ôn không | **A** — không, chỉ để luyện (điểm, kỷ lục, streak vẫn ghi) |
| 4 | Mini-game chấm những từ nào | **A** — chỉ từ đã học và tới hạn hôm nay. *Đổi lại: chỉ chơi game thì từ mới không bao giờ vào lịch, phải học qua thẻ ôn.* Trả lời sai từ chưa tới hạn: **bỏ qua** |
| 4 | Gõ từ với mục có dấu câu | **A** — loại 12 mục chứa `(`, `/`, `+` khỏi Gõ từ (còn 389/422 mục); vẫn có ở các trò khác |
| 5 | Lấy ETag / nội dung bản hiện tại ở `/api/sync` | **B** — `get` kẹp giữa 2 lần `head`, lệch thì 409 trước khi đụng lịch sử (chỉ dựa vào hành vi có ghi trong doc của `@vercel/blob` 2.8.0) |
| 5 | Lần tải lên đầu tiên | **A** — chặn ghi đè (`allowOverwrite: false`, lỗi thì 409) |
| 5 | Kết quả mạng về sau "Xoá toàn bộ" | **A** — bỏ kết quả về muộn, không khoá nút |
| 5 | "Hoàn tác" và key app tự ghi | **A** — `net-worth-history` đổi không làm mất nút Hoàn tác, nhưng Hoàn tác vẫn trả key đó về trước lần nạp |
| 5 | Thế nào là "máy có dữ liệu" | **B** — tính cả lần ôn, kỷ lục và streak mini-game (không tính tick nhiệm vụ) |
| 6 | Sửa/xoá khoản chi đã đổi ở tab khác | **A** — so nội dung lúc mở với bản đang lưu, lệch thì từ chối (không đổi schema) |
| 6 | Lịch sử tất toán của quỹ đã xoá | **A** — cờ `Settlement.fundRemoved`, gắn khi 1 tên quỹ "quay lại" |
| 6 | Số tiền lớn hơn số dư / dư nợ | **A** — từ chối, không kẹp |
| 6 | Tên cửa hàng trùng / `dayKey` hỏng trong file nhập | **A** — không làm (chỉ file sửa tay mới gặp; sửa có thể làm mất dữ liệu thật) |

## File nhiều plan cùng sửa

| File | Plan | Cách tránh chồng |
| --- | --- | --- |
| `src/lib/study/use-study.ts` (+ `use-study.test.ts`, `study-view.test.tsx`) | 3 → 4 | Plan 3 đổi `persist` (ghi trước), thêm `save`, bọc `seedReviews`; Plan 4 chỉ **thêm** `gradeFromGame`, neo vào đoạn Plan 3 để nguyên |
| `src/lib/life-plan/use-life-plan.ts` | 1 → 2 | Plan 1 chỉ đổi 2 dòng import (`isDayKey` từ `@/lib/date`); Plan 2 sửa thân `updateNote`, không trích 2 dòng đó |
| `src/lib/date.ts` | 1 (6) | Plan 1 dời `isDayKey` vào đây; Plan 6 chỉ dùng tới nếu chọn Q5-B |
| `README.md` | 1, 2, 3, 4, 5, 6 | Mỗi plan sửa hàng riêng: 1 `/work` + `date.ts`; 2 `/life-plan`; 3 cây thư mục + bảng component; 4 `/study` + mục mini-game; 5 `/settings` + `/overview`; 6 `/budget`. README vốn chưa sạch `prettier --check` trên `developer` — không định dạng lại cả file |
| `CLAUDE.md` | 3 | Plan 3 thêm quy tắc (5) "ghi trước, đổi state sau" và (6) "ghi tự động không văng lỗi ra React" vào §3; Plan 6 đọc lại §3 trước khi làm |
| `net-worth-history` | 3, 5 | Plan 3 sắp xếp khi đọc (`parseNetWorthHistory`); Plan 5 bỏ key này khỏi danh sách theo dõi của "Hoàn tác" — khác file, không xung đột |
| `src/lib/data-transfer.ts` (`isSnapshotEmpty`) | 5 (1, 6) | Chỉ Plan 5 sửa. Plan 1 đổi `parseWorkState` mà file này gọi; Plan 6 thêm `Settlement.fundRemoved` — cả 2 không cần sửa `isSnapshotEmpty` |
| Key `car-goal-fund-name` | 3, 6 | Plan 3 sửa `selectFund` (`use-car-goal-fund.ts`); Plan 6 đổi thứ tự ghi trong `updateSavingsFund` (`use-finance.ts`) — khác file |

Plan sau luôn neo đoạn code theo **nội dung sau khi plan trước đã merge** (trích nguyên văn đoạn cần thay, không theo số dòng). Trước khi sửa 1 file, đọc lại toàn bộ file đó.

## Dữ liệu đã hỏng không khôi phục được

Các plan chặn lỗi từ nay về sau; dữ liệu đã hỏng trước đó **không tự trở lại**:

- **Ngày hoàn thành (`doneAt`)** của việc đã bị ghi lại thành ngày đổi chỗ/xoá cột — báo cáo tuần cũ, biểu đồ tuần và "Hôm qua" của standup tính theo ngày sai đó.
- **Ảnh Plan** đã bị xoá khỏi Cloudinary do xoá 1 ghi chép trùng — ghi chép còn lại hiện "không tải được" và chỉ có thể gỡ ảnh hỏng đi.
- **Lịch ôn SM-2** đã bị mini-game chấm lệch — tự cân bằng lại qua các lượt ôn sau, không cần sửa tay.
- **Bản cũ trên đám mây** đã bị ghi đè trong lịch sử (nếu từng xảy ra race) — không lấy lại được.

## Lưu ý khi thực thi

- Mỗi task commit ngay khi test xanh và đã tự review `git diff` — không dừng giữa plan. Mọi thứ cần bấm thử gom vào "Kiểm tra tay" ở task checkpoint cuối của từng nhánh; thấy sai thì sửa tiếp trên chính nhánh đó.
- Không merge vào `developer` khi chủ repo chưa duyệt; không `git push` khi chủ repo chưa yêu cầu.
- **Plan 5:** `npm run dev` nạp `.env.local` — file này chứa `SYNC_SECRET` và Blob token **thật**, bấm "Tải lên" khi bấm thử sẽ ghi đè bản trên đám mây thật. Bấm thử bằng cửa sổ ẩn danh chưa nhập khoá đồng bộ, bằng xuất/nhập file, hoặc trỏ tạm sang 1 Blob store riêng — plan 5 ghi rõ cách.
- **Plan 2:** cùng lý do — `.env.local` mang khoá Cloudinary thật; ảnh tải lên từ máy dev nằm trong thư mục `life-plan/development` của tài khoản thật. Bấm thử xong thì xoá ghi chép thử để dọn ảnh.
- **Plan 3:** bấm thử "bộ nhớ đầy" bằng cách tự lấp localStorage trong DevTools — nhớ chạy đoạn dọn dẹp ghi trong plan, nếu không app sẽ tiếp tục báo đầy.
- Bản thân các file plan này nằm trên nhánh `docs/data-integrity-plans` (tách từ `developer` @ `7e299c7`).
- **Cách thực thi đã chọn (2026-12-27): nhánh xếp chồng.** Chủ repo yêu cầu làm cả 6 plan một lượt, nên thay vì chờ từng nhánh merge vào `developer`, mỗi nhánh tách từ nhánh của plan trước: `docs/data-integrity-plans` → `fix/work-done-dates` → `fix/life-plan-shared-photos` → `fix/storage-write-guards` → `fix/study-game-grading` → `fix/sync-races` → `fix/finance-budget-integrity`. Code mỗi plan thấy vẫn đúng là "code sau khi các plan trước đã merge". Chủ repo bấm thử "Kiểm tra tay" rồi merge vào `developer` **theo đúng thứ tự trên** (mỗi nhánh fast-forward lên nhánh trước); thấy sai ở 1 nhánh thì sửa trên nhánh đó rồi rebase các nhánh sau.

## Ngoài phạm vi

Các phát hiện còn lại của lần đọc 2026-12-26 — gom vào 1 chuỗi plan riêng khi chủ repo muốn:

- **Lỗi dùng hằng ngày:** ô nhập tiền (`Field`) nhảy con trỏ về cuối khi sửa giữa số; dán văn bản thuần vào Nhật ký mất xuống dòng; máy tính hiện "-0" và mất chính xác khi tính tiếp sau "="; modal sửa khoản chi lộ số tiền khi đang bật "ẩn số tiền"; ẩn 1 gợi ý nhãn ẩn luôn mọi gợi ý nhãn khác trong tháng; bảng "Bản cũ" tự mở lại sau khi đóng.
- **Accessibility:** chip chọn thiếu `aria-pressed`, lãi/lỗ chỉ phân biệt bằng icon, focus trap của `Modal` thoát được bằng Shift+Tab, khoá cuộn có thể kẹt khi modal lồng nhau đóng cùng lúc, thanh tiến độ không có tên, kết quả đồng bộ/lưu nhật ký không được đọc cho trình đọc màn hình, nút primary chữ trắng trên cam ≈ 3,2:1.
- **Quy ước:** breakpoint màn hình trong Card (CLAUDE.md §4) ở `metal-tab.tsx`, `metal-stores-card.tsx`, `review-due-card.tsx`, `goals-summary-section.tsx`, `overall-progress-card.tsx`; props kiểu inline; code chết (`groupTasks` phần lớn, `monthLabel`, `Checkbox`/`Label`, các schema export không dùng); `content/README.md` đã cũ.
- **Bảo mật (nhỏ):** so `SYNC_SECRET` bằng `!==` và không giới hạn số lần thử; API ảnh tin MIME do client khai (nhận cả SVG), không gửi `nosniff`; `tint` của mood không được kiểm (bản sao lưu sửa tay có thể nạp ảnh từ xa qua CSS).
